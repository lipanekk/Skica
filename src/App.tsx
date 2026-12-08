import { useMemo, useState } from "react";
import { Excalidraw, THEME } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { loadScene, createSaver } from "./storage";

export default function App() {
  const saver = useMemo(() => createSaver(500), []);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);

  return (
    <Excalidraw
      langCode="cs-CZ"
      initialData={loadScene}
      onChange={saver}
      excalidrawAPI={setApi}
      renderTopRightUI={(isMobile, appState) => {
        // Na mobilu se vedle lišty nevejde; přepínač je tam v menu ☰.
        if (isMobile) return null;
        const isDark = appState.theme === THEME.DARK;
        return (
          <button
            type="button"
            className="skica-theme-button"
            title={isDark ? "Světlý režim" : "Tmavý režim"}
            aria-label={isDark ? "Světlý režim" : "Tmavý režim"}
            onClick={() =>
              api?.updateScene({ appState: { theme: isDark ? THEME.LIGHT : THEME.DARK } })
            }
          >
            {isDark ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        );
      }}
    />
  );
}
