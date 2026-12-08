# Skica

Kreslicí web postavený na [Excalidraw](https://github.com/excalidraw/excalidraw).
Kresba se automaticky ukládá do prohlížeče (IndexedDB) a po obnovení stránky se načte.

## Spuštění lokálně

Potřebuješ Node.js 22+.

```bash
npm install
npm run dev
```

Pak otevři adresu, kterou vypíše Vite (např. `http://localhost:5173/Skica/`).

Produkční build a jeho náhled:

```bash
npm run build
npm run preview
```

## Nasazení

Po každém pushi do větve `main` workflow `.github/workflows/deploy.yml`
udělá build a nasadí složku `dist` na GitHub Pages.

Jednorázové nastavení v repu: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Web pak běží na `https://<uživatel>.github.io/<název-repa>/`.
Cesta `/<název-repa>/` se ve `vite.config.ts` bere z proměnné `GITHUB_REPOSITORY`
(lokálně výchozí `Skica`).
