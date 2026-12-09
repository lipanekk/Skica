import { useMemo, useState } from "react";
import { Sidebar } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { BlockItem, type DropPoint } from "./BlocksSidebar";
import { agentBlock, mcpBlock, SERVICES, serviceBlock } from "./botLibrary";
import {
  BUTTON_KINDS,
  buttonElements,
  builtinBigBlocks,
  DEVICES,
  deviceFrame,
  deviceSize,
  type Orientation,
} from "./makers";
import type { Block } from "./storage";

export const MAKER_SIDEBAR = "skica-maker";

export const MAKER_TITLE = "Nástroje";

type Insert = (elements: readonly ExcalidrawElement[], files?: BinaryFiles, at?: DropPoint) => void;

function AppmakerPanel({ onInsert }: { onInsert: Insert }) {
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [shadow, setShadow] = useState(false);

  return (
    <>
      <div className="skica-sidebar__section">Velikost rámu</div>
      <div className="skica-segmented">
        {(["portrait", "landscape"] as const).map((o) => (
          <button
            key={o}
            type="button"
            className={`skica-segmented__btn${orientation === o ? " is-active" : ""}`}
            onClick={() => setOrientation(o)}
          >
            {o === "portrait" ? "Na výšku" : "Na šířku"}
          </button>
        ))}
      </div>
      <ul className="skica-list">
        {DEVICES.map((d) => {
          const { width, height } = deviceSize(d, orientation);
          return (
            <li key={d.id}>
              <button
                type="button"
                className="skica-btn skica-maker-item"
                title="Vložit rám na plátno"
                onClick={() => onInsert(deviceFrame(d, orientation))}
              >
                <span>{d.name}</span>
                <span className="skica-maker-item__size">
                  {width} × {height}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="skica-sidebar__section">Tlačítka</div>
      <label className="skica-toggle">
        <input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} />
        Stín
      </label>
      <div className="skica-button-kinds">
        {BUTTON_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className="skica-button-kind"
            title={`Vložit tlačítko „${k.name}“`}
            onClick={() => onInsert(buttonElements(k, shadow))}
          >
            <span
              className="skica-button-kind__preview"
              style={{
                background: k.fill,
                color: k.text,
                borderColor: k.stroke,
                borderRadius: k.ellipse ? "50%" : Math.min(k.radius, 14),
                width: k.ellipse ? "1.75rem" : undefined,
                boxShadow: shadow ? "0 3px 4px rgba(0, 0, 0, 0.25)" : "none",
              }}
            >
              {k.label}
            </span>
            <span className="skica-button-kind__name">{k.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

type SystemProps = {
  onInsert: Insert;
  onChain: Insert;
  onSaveChain: () => void;
  bigBlocks: Block[];
  isBuilder: boolean;
  onStartBigBlock: () => void;
  onFinishBigBlock: () => void;
  onRenameBigBlock: (id: string, name: string) => void;
  onDeleteBigBlock: (id: string) => void;
};

function SystemmakerPanel(props: SystemProps) {
  const [note, setNote] = useState("");
  const [chain, setChain] = useState(false);
  // Náhledy kartiček bez textu; text se připíše až při vložení.
  const botBlocks = useMemo<Block[]>(() => [agentBlock(), ...SERVICES.map((s) => serviceBlock(s)), mcpBlock()], []);
  const builtins = useMemo(builtinBigBlocks, []);

  return (
    <>
      {props.isBuilder && (
        <>
          <p className="skica-hint">Poskládej velký blok z libovolných tvarů a bloků a pak klikni na „Přidat blok“.</p>
          <button type="button" className="skica-btn skica-btn--primary" onClick={props.onFinishBigBlock}>
            Přidat blok
          </button>
        </>
      )}

      <div className="skica-sidebar__section">Bloky s ikonou</div>
      <label className="skica-hint">
        <input type="checkbox" checked={chain} onChange={(e) => setChain(e.target.checked)} /> Řetězit za sebou (šipky samy)
      </label>
      {chain && (
        <button type="button" className="skica-btn" onClick={props.onSaveChain}>
          Uložit systém jako velký blok
        </button>
      )}
      <textarea
        className="skica-input skica-textarea"
        rows={2}
        placeholder="Text k bloku (nepovinné)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <ul className="skica-blocks skica-blocks--two">
        {botBlocks.map((b) => (
          <BlockItem
            key={b.id}
            block={b}
            onInsert={(at) => {
              const service = SERVICES.find((x) => x.id === b.id);
              const block = service ? serviceBlock(service, note) : b;
              if (at) props.onInsert(block.elements, block.files, at);
              else (chain && service ? props.onChain : props.onInsert)(block.elements, block.files);
            }}
          />
        ))}
      </ul>

      <div className="skica-sidebar__section">Velké bloky</div>
      {!props.isBuilder && (
        <button type="button" className="skica-btn" onClick={props.onStartBigBlock}>
          + Přidat velký blok
        </button>
      )}
      <ul className="skica-blocks">
        {builtins.map((b) => (
          <BlockItem key={b.id} block={b} onInsert={(at) => props.onInsert(b.elements, b.files, at)} />
        ))}
        {props.bigBlocks.map((b) => (
          <BlockItem
            key={b.id}
            block={b}
            onInsert={(at) => props.onInsert(b.elements, b.files, at)}
            onRename={(name) => props.onRenameBigBlock(b.id, name)}
            onDelete={() => props.onDeleteBigBlock(b.id)}
          />
        ))}
      </ul>
    </>
  );
}

/** Panel Nástroje vpravo: appmaker i systemmaker pod sebou. */
export function MakerSidebar(rest: SystemProps) {
  return (
    <Sidebar name={MAKER_SIDEBAR} className="skica-sidebar">
      <Sidebar.Header>
        <span className="skica-sidebar__title">{MAKER_TITLE}</span>
      </Sidebar.Header>
      <div className="skica-sidebar__body">
        <div className="skica-sidebar__section">Appmaker</div>
        <AppmakerPanel onInsert={rest.onInsert} />
        <div className="skica-sidebar__section">Systemmaker</div>
        <SystemmakerPanel {...rest} />
      </div>
    </Sidebar>
  );
}
