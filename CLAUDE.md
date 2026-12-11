# Skica – pokyny pro Claude

## Pravidlo
Dělej jen to, co je zadané. Nic navíc nepřidávej (funkce, knihovny, refaktoring).

## Technologie
- Vite + React + TypeScript, npm
- @excalidraw/excalidraw (stabilní verze, ne `next`) – řiď se typy v `node_modules/@excalidraw/excalidraw/dist/types`
- idb-keyval – ukládání do IndexedDB
- Žádné další UI/stav/routing knihovny

## Struktura
- `index.html` – vstup, titulek „Skica“
- `src/main.tsx` – start Reactu, import CSS Excalidraw
- `src/App.tsx` – `App` přepíná obrazovky stavem (Projekty → Projekt → plátno sešitu); `Canvas` = komponenta `<Excalidraw>`
  (tlačítko „Zpět“ do projektu vpravo nahoře / v menu ☰): jazyk cs-CZ, načtení + autosave, přepínání stránek, šablony,
  čistý styl nových tvarů (roughness 0, písmo Nunito), zaoblení obdélníků (posuvník, výchozí 16 px),
  po nakreslení obdélníku / kosočtverce / elipsy rovnou psaní textu,
  vpravo nahoře tlačítko stránek a tmavého režimu (jen PC; na mobilu v menu ☰); výchozí je tmavý režim a přepnutí se pamatuje mezi sešity,
  tečkované pozadí (vrstva `.skica-dots` pod průhledným plátnem, posouvá se se scrollem/zoomem; skutečná barva
  pozadí stránky se drží mimo Excalidraw; v tmavém režimu vlastní tmavá #1b1b21 a tlumené tečky, vlastní barva stránky se invertuje), neon vzhled ovládání (fialová #7B4CE9), panel vlastností vlevo přes celou výšku
- `src/ToolsGroup.tsx` – tlačítko „Tvary“ v liště místo 6 tlačítek (obdélník … tužka); nástroj jde z nabídky
  přetáhnout do lišty (připnout) a z lišty ven (odepnout)
- `src/ColorBar.tsx` + `src/palette.ts` – v panelu vlastností místo barev Excalidraw: Obrys a Pozadí = paleta 7 barev
  (+ průhledná u pozadí) + duhové kolečko vlastní barvy (výběr barvy rozbalený v panelu)
- `src/usePanelSlot.ts` – místo v panelu vlastností pro vlastní ovládání (portál, hlídá ho MutationObserver)
- `src/ColorPicker.tsx` – výběr barvy bez knihoven: plocha sytost/jas, odstín, průhlednost, kapátko, hex pole
- `src/ShapeExtras.tsx` – v panelu vlastností vybraného tvaru sekce „Ikona a text“ (vestavěné ikony / nahrát obrázek,
  ikona se vloží vlevo do tvaru a seskupí s ním; přidat/upravit text)
- `src/TextControls.tsx` – u textu (i ve tvaru) místo ikonek písma a S/M/L/XL z Excalidraw: rozbalovací seznam písem
  a velikost v px + tlačítka S 16 / M 20 / L 28; funguje i během psaní textu
- `src/BlocksSidebar.tsx` – panel Bloky: uložit výběr jako blok (i s obrázky), vložit kopii doprostřed obrazovky (klepnutí) nebo přetažením bloku z panelu na plátno na místo, kde se pustí (myš, prst i pero; i v panelu Nástroje), přejmenovat, smazat;
  tlačítko „Uložit jako blok“ dole uprostřed, když je něco vybrané; panel se otevře tlačítkem Bloky vpravo nahoře / v menu ☰
- `src/ProjectsScreen.tsx` – úvodní obrazovka: projekty (vytvořit, přejmenovat, smazat, otevřít) a sešity projektu
  (nový sešit se vytvoří rovnou); sešit = stránka;
  vzhled tmavé dřevo (hnědošedá léta); seznam projektů: vlevo velký šedý nápis „Skica“ střídající 5 systémových písem, počty, „+ Nový projekt“ a Google Drive,
  vpravo číslovaný seznam s malými deskami sešitů; vybraný projekt (výchozí první, klepnutím na název jiný) = zvednutý sešit + lístek se sešity a Otevřít / Přejmenovat / Smazat; pod 960 px pod sebou
- `src/PagesSidebar.tsx` – postranní panel: seznam stránek (jen sešity aktuálního projektu) (přepnout, přejmenovat, smazat, nová) a šablony
- Jediný druh sešitu: vpravo panel „Nástroje“ (Appmaker + Systemmaker pod sebou; tlačítko vpravo nahoře / v menu ☰); staré pole `type` v datech se ignoruje
- `src/MakerSidebar.tsx` – panel Nástroje: appmaker (Velikost rámu, Tlačítka + Stín), systemmaker (Bloky s ikonou
  s připsaným textem; přepínač „Řetězit za sebou“ vkládá bloky zleva doprava spojené šipkou, „Uložit systém jako velký blok“, Velké bloky, „Přidat velký blok“ → pomocná stránka s `returnTo` → „Přidat blok“ uloží a vrátí se)
- `src/makers.ts` – rámy zařízení (px, na výšku/na šířku), typy tlačítek, hotové velké bloky (flowchart zleva doprava)
- `src/RadiusControl.tsx` – posuvník „Zaoblení“ v panelu vlastností místo sekce „Hrany“ (obdélník, kosočtverec, obrázek; u čáry zůstává „Hrany“ = rovná/zakřivená)
- `src/botLibrary.ts` + `src/logos/*` (SVG, u Blenderu a Roblox Studia PNG z Higgsfieldu) – hotové bloky služeb se skutečnými logy: nástroje/AI (Claude, Grok, Gemini, Blender, Roblox Studio) = obdélník, úložiště dat (GitHub, Obsidian, NotebookLM) = kosodélník, plus univerzální blok „Agent“ (robot + jméno, výchozí „Bot"; po výběru sekce Agent v panelu: jméno a barva včetně ikony, `src/AgentControls.tsx`), plus obyčejná šipka „MCP spojení“ se štítkem MCP (není seskupená, takže má vlastnosti šipky); používá je panel Bloky (sekce „Hotové“, sloučené s knihovnou Excalidraw, jejíž tlačítko je skryté) i Systemmaker
- `src/PencilQuickPanel.tsx` – Apple Pencil: rychlý panel u pera (nástroje výběr/tužka/guma/text, barva, tloušťka; tlačítko Pero vpravo nahoře / v menu ☰; guma ⇄ předchozí nástroj) a hover náhled kolečka při vznášení pera (squeeze a dvojklepnutí Pencil Pro Safari webu nepředává)
- `src/FingerPan.tsx` – pero kreslí i označuje, prst (každý dotyk typu touch) jen posouvá plátno (1 prst) a zoomuje (2 prsty); dotyky prstem na plátně se Excalidraw nepředají
- `src/storage.ts` – IndexedDB: projekty (`skica-projects`: id, název), seznam stránek (`skica-pages`, každá s `projectId`;
  stránky bez projektu → „Projekt 1“), každá stránka zvlášť (`skica-page:<id>`: prvky,
  obrázky, barva pozadí, scroll, zoom), šablony (`skica-templates`), knihovna (`skica-library`), zaoblení (`skica-radius`), připnuté nástroje (`skica-pinned-tools`), vlastní barva (`skica-custom-color`), bloky (`skica-blocks`), velké bloky (`skica-big-blocks`); stránka bez `type` = whiteboard;
  zpoždění 500 ms; poškozená data → prázdné plátno; stará data z první verze se převedou na „Stránka 1“
- `src/sync.ts` – synchronizace iPad ⇄ PC přes Google Drive (skrytá složka appDataFolder, scope `drive.appdata`): každý klíč IndexedDB = jeden soubor,
  přihlášení přes Google Identity Services (skript se načte až při použití, bez knihovny), Drive REST přes `fetch`; metadata změn `skica-sync-meta`
  (t = změna, s = poslední synchronizace); změnilo se obojí → vyhraje novější, první setkání zařízení → seznamy se spojí; stahování jen mimo plátno;
  nahrává se 5 s po změně a při odchodu z karty; tlačítko přihlášení v `ProjectsScreen.tsx`; bez `VITE_GOOGLE_CLIENT_ID` je vše vypnuté
- `src/index.css` – plátno přes celou obrazovku
- iPad / Apple Pencil: v `index.html` viewport bez zoomu a meta pro appku na ploše; v `index.css` safe-area insety a blok `@media (pointer: coarse)` (bez pružení a zoomu dvojklepnutím, bez označování textu na ovládání, dotykové cíle 44 px); pen mode Excalidraw se pamatuje mezi sešity (`App.tsx`); na dotyku `navigator.storage.persist()` (`main.tsx`)
- `vite.config.ts` – `base` = `/<název-repa>/`
- `.github/workflows/deploy.yml` – build a nasazení na GitHub Pages po pushi do `main` (předává proměnnou repa `VITE_GOOGLE_CLIENT_ID`)

## Příkazy
- `npm install` – instalace
- `npm run dev` – vývojový server
- `npm run build` – typová kontrola + produkční build do `dist/`
- `npm run preview` – náhled buildu
