import { Icon } from "../icons";
import { useCopyFeedback } from "../useCopyFeedback";
export function CopyPageButton({ path }: { path: string }) {
  const { status, report } = useCopyFeedback();
  async function copy() {
    try {
      const text = fetch(path + ".md").then(
        async (response) => {
          if (!response.ok) throw Error("MarkdownUnavailable");
          return response.text();
        },
      );
      const blob = text.then(value => new Blob([value], { type: "text/plain" }));
      // A denied writer may never consume the promised Blob. Handle that secondary
      // rejection too; the awaited copy path still reports failure to the reader.
      void blob.catch(() => {});
      // Start clipboard access in the click gesture; Safari permits the promised Blob.
      if (typeof ClipboardItem === "function" && navigator.clipboard.write)
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": blob,
          }),
        ]);
      else await navigator.clipboard.writeText(await text);
      report("copied");
    } catch {
      report("failed");
    }
  }
  return (
    <button
      className="copy-page"
      data-copy-page
      aria-label="ページをコピー"
      onClick={copy}
    >
      <Icon name="copy" size={14} />
      <span
        aria-live="polite"
        data-short={
          status === "copied"
            ? "Copied"
            : status === "failed"
              ? "Failed"
              : "Copy"
        }
      >
        {status === "copied"
          ? "Copied"
          : status === "failed"
            ? "コピーできませんでした"
            : "Copy page"}
      </span>
    </button>
  );
}
