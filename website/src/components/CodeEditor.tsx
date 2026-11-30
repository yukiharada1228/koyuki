import { useEffect, useRef } from "react";
import { EditorView, keymap } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { syntaxHighlighting } from "@codemirror/language";
import { codeHighlight } from "../code-highlighting";
export function CodeEditor({
  value,
  onChange,
  id,
  labelledBy,
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
  labelledBy: string;
}) {
  const parent = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null),
    change = useRef(onChange);
  change.current = onChange;
  useEffect(() => {
    if (!parent.current) return;
    const editor = new EditorView({
      parent: parent.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          javascript({ typescript: true, jsx: true }),
          syntaxHighlighting(codeHighlight),
          EditorView.contentAttributes.of({ "aria-label": "業務関数のコード" }),
          EditorView.theme({
            "&": { height: "100%", fontSize: "80%" },
            ".cm-scroller": {
              fontFamily: "Source Code Pro, monospace",
              lineHeight: "24px",
              overflow: "auto",
              paddingTop: "18px",
            },
            ".cm-content": { padding: "0 0 18px", color: "var(--syntax-plain)", "-webkit-font-smoothing": "auto" },
            ".cm-line": { padding: "0 12px" },
            "&.cm-focused": { outline: "2px solid var(--accent)", outlineOffset: "-2px" },
            ".cm-cursor": { borderLeftColor: "var(--heading)" },
            ".cm-selectionBackground": { backgroundColor: "var(--active)" },
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) change.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== value)
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: value },
      });
  }, [value]);
  return <div className="sandbox-editor" id={id} role="tabpanel" aria-labelledby={labelledBy} ref={parent} />;
}
