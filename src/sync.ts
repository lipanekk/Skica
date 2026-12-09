import { del, get, keys, set } from "idb-keyval";
import { useSyncExternalStore } from "react";

/**
 * Synchronizace mezi zařízeními přes Google Drive (skrytá složka appDataFolder).
 * Každý klíč z IndexedDB (projekty, seznam stránek, každá stránka, bloky …) je jeden soubor na Drive.
 * Bez knihoven: přihlášení přes Google Identity Services (skript se načte až při použití) a Drive REST přes fetch.
 */

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const META_KEY = "skica-sync-meta";
const SIGNED_IN_FLAG = "skica-google-signed-in";
const PUSH_DELAY = 5000;

/** Které klíče IndexedDB se synchronizují. */
const SYNCED_KEYS = new Set([
  "skica-projects",
  "skica-pages",
  "skica-templates",
  "skica-library",
  "skica-blocks",
  "skica-big-blocks",
  "skica-radius",
  "skica-pinned-tools",
  "skica-custom-color",
]);
const isSynced = (key: string) => SYNCED_KEYS.has(key) || key.startsWith("skica-page:");

/** t = čas poslední místní změny, s = t při poslední úspěšné synchronizaci, del = klíč je smazaný. */
type Meta = { t: number; s?: number; del?: boolean };
type MetaMap = Record<string, Meta>;
type Remote = { id: string; t: number; del: boolean };

export type SyncStatus = "off" | "signed-out" | "needs-login" | "idle" | "syncing" | "error";

// ---------- Stav pro React ----------

let status: SyncStatus = CLIENT_ID ? (localStorage.getItem(SIGNED_IN_FLAG) ? "needs-login" : "signed-out") : "off";
let version = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const setStatus = (s: SyncStatus) => {
  if (status === s) return;
  status = s;
  emit();
};

/** Stav synchronizace (pro tlačítko a popisek). */
export const useSyncStatus = () => useSyncExternalStore(subscribe, () => status);
/** Zvýší se pokaždé, když se ze serveru stáhla novější data (aplikace pak znovu načte seznamy). */
export const useSyncVersion = () => useSyncExternalStore(subscribe, () => version);

// ---------- Metadata (kdy se co změnilo) ----------

let metaPromise: Promise<MetaMap> | null = null;
const loadMeta = () => (metaPromise ??= get(META_KEY).then((m) => (m && typeof m === "object" ? (m as MetaMap) : {})));
let metaChain: Promise<unknown> = Promise.resolve();
const saveMeta = async () => {
  const meta = await loadMeta();
  await set(META_KEY, meta);
};

/** Volá storage.ts po každém zápisu (nebo smazání) synchronizovaného klíče. */
export function touch(key: string, deleted = false) {
  if (!CLIENT_ID || !isSynced(key)) return;
  metaChain = metaChain.then(async () => {
    const meta = await loadMeta();
    meta[key] = { ...meta[key], t: Math.max(Date.now(), (meta[key]?.t ?? 0) + 1), del: deleted || undefined };
    await saveMeta();
  });
  markDirty();
}

// ---------- Přihlášení (Google Identity Services) ----------

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void };
type GoogleWindow = Window & {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient: (c: {
          client_id: string;
          scope: string;
          callback: (r: TokenResponse) => void;
          error_callback: (e: { type: string }) => void;
        }) => TokenClient;
        revoke: (token: string, done?: () => void) => void;
      };
    };
  };
};

let token: { value: string; expires: number } | null = null;
let tokenClient: TokenClient | null = null;
let pendingToken: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null;

function loadGis(): Promise<void> {
  if ((window as GoogleWindow).google) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google skript nejde načíst."));
    document.head.appendChild(s);
  });
}

async function getClient(): Promise<TokenClient> {
  if (tokenClient) return tokenClient;
  await loadGis();
  const g = (window as GoogleWindow).google;
  if (!g || !CLIENT_ID) throw new Error("Google přihlášení není dostupné.");
  tokenClient = g.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPE,
    callback: (r) => {
      const p = pendingToken;
      pendingToken = null;
      if (r.access_token) {
        token = { value: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 - 60_000 };
        localStorage.setItem(SIGNED_IN_FLAG, "1");
        p?.resolve(r.access_token);
      } else {
        p?.reject(new Error(r.error ?? "Přihlášení se nepodařilo."));
      }
    },
    error_callback: (e) => {
      const p = pendingToken;
      pendingToken = null;
      p?.reject(new Error(e.type));
    },
  });
  return tokenClient;
}

/** `interactive` = uživatel klepl na tlačítko (smí se otevřít okno Googlu); jinak jen tiché obnovení. */
async function requestToken(interactive: boolean): Promise<string> {
  const client = await getClient();
  return new Promise<string>((resolve, reject) => {
    pendingToken = { resolve, reject };
    // Bez odpovědi do 15 s se tiché obnovení vzdá.
    if (!interactive) setTimeout(() => pendingToken?.reject(new Error("timeout")), 15_000);
    client.requestAccessToken({ prompt: interactive ? "select_account" : "" });
  });
}

async function ensureToken(): Promise<string> {
  if (token && token.expires > Date.now()) return token.value;
  return requestToken(false);
}

/** Tlačítko „Přihlásit Googlem“. */
export async function signIn() {
  try {
    await requestToken(true);
    void runSync();
  } catch (err) {
    console.error("Skica: přihlášení selhalo.", err);
    setStatus(localStorage.getItem(SIGNED_IN_FLAG) ? "needs-login" : "signed-out");
  }
}

/** Odhlášení: data na zařízení zůstanou, jen se přestane synchronizovat. */
export function signOut() {
  const t = token?.value;
  token = null;
  localStorage.removeItem(SIGNED_IN_FLAG);
  if (t) (window as GoogleWindow).google?.accounts.oauth2.revoke(t);
  setStatus("signed-out");
}

// ---------- Google Drive ----------

class AuthError extends Error {}

async function drive(url: string, init: RequestInit = {}): Promise<Response> {
  const t = await ensureToken();
  const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${t}` } });
  if (res.status === 401) {
    token = null;
    throw new AuthError("Přihlášení vypršelo.");
  }
  if (!res.ok) throw new Error(`Drive ${res.status}`);
  return res;
}

const fileName = (key: string) => `${encodeURIComponent(key)}.json`;
const keyOf = (name: string) => decodeURIComponent(name.replace(/\.json$/, ""));

async function listRemote(): Promise<Map<string, Remote>> {
  const result = new Map<string, Remote>();
  let pageToken = "";
  do {
    const q = new URLSearchParams({
      spaces: "appDataFolder",
      fields: "nextPageToken,files(id,name,appProperties)",
      pageSize: "1000",
    });
    if (pageToken) q.set("pageToken", pageToken);
    const body = (await (await drive(`https://www.googleapis.com/drive/v3/files?${q}`)).json()) as {
      nextPageToken?: string;
      files: { id: string; name: string; appProperties?: Record<string, string> }[];
    };
    for (const f of body.files) {
      const key = keyOf(f.name);
      if (!isSynced(key)) continue;
      result.set(key, { id: f.id, t: Number(f.appProperties?.t ?? 0), del: f.appProperties?.del === "1" });
    }
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  return result;
}

async function download(id: string): Promise<unknown> {
  return (await drive(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json();
}

/** Vytvoří nebo přepíše soubor (obsah + čas změny + příznak smazání). */
async function upload(key: string, remote: Remote | undefined, value: unknown, t: number, deleted: boolean) {
  const boundary = `skica${Math.random().toString(36).slice(2)}`;
  const appProperties: Record<string, string> = { t: String(t) };
  if (deleted) appProperties.del = "1";
  const metadata = remote ? { appProperties } : { name: fileName(key), parents: ["appDataFolder"], appProperties };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(deleted ? null : value)}\r\n--${boundary}--`;
  const base = "https://www.googleapis.com/upload/drive/v3/files";
  await drive(remote ? `${base}/${remote.id}?uploadType=multipart` : `${base}?uploadType=multipart`, {
    method: remote ? "PATCH" : "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
}

// ---------- Slučování ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const hasId = (v: unknown): v is { id: string } => isObj(v) && typeof v.id === "string";

function unionById(local: unknown[], remote: unknown[]): unknown[] {
  const ids = new Set(local.filter(hasId).map((x) => x.id));
  return [...local, ...remote.filter((x) => !hasId(x) || !ids.has(x.id))];
}

/** První synchronizace, když se změnilo obojí: spojí seznamy (nic se neztratí), jinak vyhraje server. */
function mergeFirst(local: unknown, remote: unknown): unknown {
  if (Array.isArray(local) && Array.isArray(remote)) return unionById(local, remote);
  if (isObj(local) && isObj(remote) && Array.isArray(local.pages) && Array.isArray(remote.pages)) {
    return { ...local, pages: unionById(local.pages, remote.pages) };
  }
  return remote;
}

// ---------- Synchronizace ----------

/** Aplikace nastaví, kdy smí stahování měnit data (na plátně ne, aby se nepřepsal otevřený sešit). */
let pullAllowed = true;
export function setPullAllowed(allowed: boolean) {
  pullAllowed = allowed;
  if (allowed) markDirty(0);
}

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function markDirty(delay = PUSH_DELAY) {
  if (!CLIENT_ID || status === "off" || status === "signed-out" || status === "needs-login") return;
  clearTimeout(timer);
  timer = setTimeout(() => void runSync(), delay);
}

async function syncOnce(): Promise<boolean> {
  await metaChain;
  const meta = await loadMeta();
  const remotes = await listRemote();

  // Data z doby před synchronizací dostanou metadata (považují se za změněná).
  for (const key of await keys()) {
    if (typeof key === "string" && isSynced(key) && !meta[key]) meta[key] = { t: Date.now() };
  }

  let pulled = false;
  const names = new Set([...Object.keys(meta), ...remotes.keys()]);
  for (const key of names) {
    const m = meta[key];
    const r = remotes.get(key);
    const localChanged = !!m && (m.s === undefined || m.t > m.s);
    const remoteChanged = !!r && (m?.s === undefined || r.t > m.s);

    if (localChanged && remoteChanged && m && r) {
      if (m.s === undefined && !m.del && !r.del) {
        // První setkání dvou zařízení: spojit.
        if (!pullAllowed) continue;
        const merged = mergeFirst(await get(key), await download(r.id));
        await set(key, merged);
        const t = Date.now();
        meta[key] = { t, s: t };
        await upload(key, r, merged, t, false);
        pulled = true;
        continue;
      }
      // Změnilo se obojí: vyhraje novější.
      if (r.t >= m.t) {
        if (!pullAllowed) continue;
        await pull(key, r, meta);
        pulled = true;
      } else {
        await push(key, m, r, meta);
      }
    } else if (remoteChanged && r) {
      if (!pullAllowed) continue;
      await pull(key, r, meta);
      pulled = true;
    } else if (localChanged && m) {
      await push(key, m, r, meta);
    }
  }
  await saveMeta();
  return pulled;
}

async function pull(key: string, r: Remote, meta: MetaMap) {
  if (r.del) await del(key);
  else await set(key, await download(r.id));
  meta[key] = { t: r.t, s: r.t, del: r.del || undefined };
}

async function push(key: string, m: Meta, r: Remote | undefined, meta: MetaMap) {
  if (m.del) {
    if (r && !r.del) await upload(key, r, null, m.t, true);
  } else {
    const value = await get(key);
    if (value === undefined) {
      // Klíč zmizel mimo storage.ts – nic k odeslání.
      meta[key] = { ...meta[key], s: m.t };
      return;
    }
    await upload(key, r, value, m.t, false);
  }
  // Během nahrávání mohla přijít další změna (novější t) – ta zůstane „nesynchronizovaná“.
  meta[key] = { ...meta[key], s: m.t };
}

export async function runSync() {
  if (!CLIENT_ID || status === "off" || status === "signed-out") return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  setStatus("syncing");
  try {
    if (await syncOnce()) {
      version++;
      emit();
    }
    setStatus("idle");
  } catch (err) {
    console.error("Skica: synchronizace selhala.", err);
    // Tiché obnovení přihlášení nevyšlo → je potřeba klepnout na tlačítko.
    setStatus(err instanceof AuthError || (err instanceof Error && /popup|timeout|access_denied|interaction/i.test(err.message)) ? "needs-login" : "error");
  } finally {
    running = false;
    if (again) {
      again = false;
      markDirty(PUSH_DELAY);
    }
  }
}

// Start: když je uživatel už přihlášený, zkusí se tiše navázat; dál při návratu na kartu a při připojení k síti.
if (CLIENT_ID) {
  if (localStorage.getItem(SIGNED_IN_FLAG)) void runSyncSilently();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") markDirty(0);
    else void runSyncSilently();
  });
  window.addEventListener("online", () => void runSyncSilently());
}

async function runSyncSilently() {
  if (!localStorage.getItem(SIGNED_IN_FLAG) || running) return;
  // Po tiché chybě přihlášení se status vrátí na „needs-login“; tady se zkusí obnovit jen když chybí token.
  if (status === "needs-login") setStatus("idle");
  await runSync();
}
