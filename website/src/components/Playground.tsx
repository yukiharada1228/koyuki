import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  loadSandpackClient,
  type SandboxSetup,
} from "@codesandbox/sandpack-client";
import { SandpackRuntime } from "@codesandbox/sandpack-client/clients/runtime";
import files from "../../.playground.json";
import { ForkButton } from "./ForkButton";
import { CodeEditor } from "./CodeEditor";
const initialFiles = Object.fromEntries(
  Object.entries(files).map(([path, value]) => [
    path,
    typeof value === "string" ? { code: value } : value,
  ]),
);
const setup = (values: typeof initialFiles): SandboxSetup => ({
  files: values,
  dependencies: {},
  entry: "/index.ts",
  template: "parcel",
});
type Client = Awaited<ReturnType<typeof loadSandpackClient>>;
const paths = ["/playground-domain.ts", "/index.ts"];
export default function Playground({ challenge, onNext }: {
  challenge: { initial: string; solution: string; hint: string; explanation: string };
  onNext?: () => void;
}) {
  const editorId = useId();
  const [original] = useState<typeof initialFiles>(() => ({ ...initialFiles, '/playground-domain.ts': { code: challenge.initial } }));
  const [values, setValues] = useState(original),
    [active, setActive] = useState("/playground-domain.ts"),
    [expanded, setExpanded] = useState(false),
    [failure, setFailure] = useState(false),
    [ready, setReady] = useState(false),
    [previewReady, setPreviewReady] = useState(false);
  const [help, setHelp] = useState<'hint' | 'solution' | null>(null);
  const solutionButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (help === null && document.activeElement === solutionButton.current)
      solutionButton.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [help]);
  const frame = useRef<HTMLIFrameElement>(null),
    client = useRef<Client | null>(null),
    latest = useRef(values);
  latest.current = values;
  useEffect(() => {
    if (!frame.current) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    loadSandpackClient(frame.current, setup(latest.current), {
      showOpenInCodeSandbox: false,
      showLoadingScreen: true,
      showErrorScreen: true,
    })
      .then((instance) => {
        if (disposed) {
          instance.destroy();
          return;
        }
        client.current = instance;
        unsubscribe = instance.listen(message => {
          if (!disposed && message.type === 'start') setPreviewReady(true);
        });
        setReady(true);
      })
      .catch(() => {
        if (!disposed) setFailure(true);
      });
    return () => {
      disposed = true;
      unsubscribe?.();
      client.current?.destroy();
      client.current = null;
    };
  }, []);
  useEffect(() => {
    if (!previewReady) return;
    const timer = setTimeout(
      () => client.current?.updateSandbox(setup(values)),
      400,
    );
    return () => clearTimeout(timer);
  }, [values, previewReady]);
  const height = expanded ? 600 : 420;
  return (
    <section className="playground" aria-label="業務関数の編集と実行">
      <div className="sandbox-panels">
        <div className="sandbox-code" style={{ height }}>
          <div
            className="sandbox-tabs"
            role="tablist"
            aria-label="例のファイル"
          >
            {paths.map((path, index) => (
              <button
                id={editorId + "-tab-" + index}
                role="tab"
                aria-selected={active === path}
                aria-controls={editorId}
                tabIndex={active === path ? 0 : -1}
                key={path}
                onClick={() => setActive(path)}
                onKeyDown={event => {
                  const next = event.key === 'ArrowRight' ? (index + 1) % paths.length
                    : event.key === 'ArrowLeft' ? (index + paths.length - 1) % paths.length
                    : event.key === 'Home' ? 0 : event.key === 'End' ? paths.length - 1
                    : undefined;
                  if (next === undefined) return;
                  event.preventDefault();
                  setActive(paths[next]);
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                }}
              >
                {path.slice(1)}
              </button>
            ))}
          </div>
          <CodeEditor
            key={active}
            id={editorId}
            labelledBy={editorId + "-tab-" + paths.indexOf(active)}
            value={values[active]?.code || ""}
            onChange={(code) =>
              setValues((current) => ({ ...current, [active]: { code } }))
            }
          />
        </div>
        <div className="sandbox-preview" style={{ height }}>
          {failure ? (
            <p role="alert">
              プレビューを開始できませんでした。ページを再読み込みしてください。
            </p>
          ) : (
            <iframe ref={frame} title="業務関数の実行結果" />
          )}
        </div>
      </div>
      <div className="playground-actions">
        <span>入力や業務ルールを変えて試してください。</span>
        <div>
          <ForkButton exportSandbox={ready ? async () => {
            const instance = client.current;
            if (!(instance instanceof SandpackRuntime)) throw new Error("Runtime unavailable");
            // Export reads public setup data; it does not require a connected preview.
            const next = setup(latest.current);
            if (previewReady) instance.updateSandbox(next);
            else instance.sandboxSetup = next;
            const sandbox = await instance.getCodeSandboxURL();
            if (!sandbox.sandboxId) throw new Error("Sandbox creation failed");
            return sandbox;
          } : null} />
          <button onClick={() => setValues(original)}>Reset</button>
          <button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            {expanded ? "Collapse" : "Expand"}
          </button>
          <button disabled={!previewReady} onClick={() => client.current?.dispatch({type:'refresh'})}>
            Reload
          </button>
        </div>
      </div>
      <div className="challenge-help">
        <div className="challenge-buttons">
          <button aria-expanded={help === 'hint'} aria-controls={editorId + '-hint'} onClick={() => setHelp(help === 'hint' ? null : 'hint')}>{help === 'hint' ? 'ヒントを閉じる' : 'ヒントを見る'}</button>
          <button ref={solutionButton} aria-expanded={help === 'solution'} aria-controls={editorId + '-solution'} onClick={() => setHelp(help === 'solution' ? null : 'solution')}>{help === 'solution' ? '解答を閉じる' : '解答を見る'}</button>
        </div>
        {onNext && <button className="challenge-next" onClick={onNext}>次の課題 →</button>}
        <div id={editorId + '-hint'} hidden={help !== 'hint'}><p>{challenge.hint}</p></div>
        <div id={editorId + '-solution'} hidden={help !== 'solution'}>
          <h4>Solution</h4>
          <p>{challenge.explanation}解答を見るだけでは現在の編集を変更しません。</p>
          <pre><code>{challenge.solution}</code></pre>
          <button onClick={() => {
            setValues(current => ({ ...current, '/playground-domain.ts': { code: challenge.solution } }));
            setActive('/playground-domain.ts');
          }}>解答をエディターで試す</button>
          <button onClick={() => { setHelp(null); solutionButton.current?.focus({ preventScroll: true }); }}>解答を閉じる</button>
        </div>
      </div>
    </section>
  );
}
