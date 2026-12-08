import { useEffect, useState } from "react";

/**
 * Místo v panelu vlastností Excalidraw pro vlastní ovládání (React portál).
 * `findAnchor` vrací prvek, před který se místo vloží; když ho nenajde, místo se odebere.
 * Panel se překresluje, proto se poloha hlídá přes MutationObserver.
 */
export function usePanelSlot(className: string, findAnchor: () => Element | null) {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = className;
    return el;
  });

  useEffect(() => {
    const place = () => {
      const anchor = findAnchor();
      if (!anchor) {
        if (host.isConnected) host.remove();
        return;
      }
      if (anchor.previousSibling !== host) anchor.parentNode?.insertBefore(host, anchor);
    };
    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      host.remove();
    };
  }, [host, findAnchor]);

  return host;
}
