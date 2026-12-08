import { useMemo } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import { loadScene, createSaver } from "./storage";

export default function App() {
  const saver = useMemo(() => createSaver(500), []);

  return (
    <Excalidraw
      langCode="cs-CZ"
      initialData={loadScene}
      onChange={saver}
    />
  );
}
