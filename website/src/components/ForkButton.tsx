import { useEffect, useRef, useState } from "react";

type ExportSandbox = () => Promise<{ editorUrl: string }>;

export function ForkButton({ exportSandbox }: { exportSandbox: ExportSandbox | null }) {
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");
  const pending = useRef<Window | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.close();
      pending.current = null;
    };
  }, []);
  async function fork() {
    if (!exportSandbox || pending.current) return;
    // Open synchronously within the user's click, before the asynchronous export.
    const destination = window.open("about:blank", "_blank");
    if (!destination) {
      setStatus("failed");
      return;
    }
    destination.opener = null;
    pending.current = destination;
    setStatus("pending");
    try {
      const { editorUrl } = await exportSandbox();
      if (!mounted.current) return;
      const url = new URL(editorUrl);
      if (url.origin !== "https://codesandbox.io" || !/^\/s\/[^/]+$/.test(url.pathname))
        throw new Error("Unexpected sandbox URL");
      if (destination.closed) throw new Error("Sandbox window closed");
      destination.location.replace(url.href);
      pending.current = null;
      setStatus("idle");
    } catch {
      destination.close();
      if (pending.current === destination) pending.current = null;
      if (mounted.current) setStatus("failed");
    }
  }
  return (
    <>
      <button
        type="button"
        title="編集したコードをCodeSandboxで開く"
        disabled={!exportSandbox || status === "pending"}
        onClick={fork}
      >
        {status === "pending" ? "Opening…" : "Fork ↗"}
      </button>
      <span className="fork-status" role="status">
        {status === "failed" ? "CodeSandboxを開けませんでした。通信とポップアップ設定を確認して再試行してください。" : ""}
      </span>
    </>
  );
}
