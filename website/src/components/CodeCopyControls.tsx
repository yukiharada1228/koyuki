import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCopyFeedback } from '../useCopyFeedback';

function CodeCopyButton({ codeId }: { codeId: string }) {
  const { status, report } = useCopyFeedback();
  async function copy() {
    try {
      const code = document.getElementById(codeId);
      if (!code) throw Error('CodeUnavailable');
      await navigator.clipboard.writeText(code.textContent || '');
      report('copied');
    } catch { report('failed'); }
  }
  return (
    <button type="button" data-copy={codeId} aria-label="コードをコピー" onClick={copy}>
      <span aria-live="polite">{status === 'copied' ? 'コピー済み' : status === 'failed' ? 'コピーできませんでした' : 'コピー'}</span>
    </button>
  );
}

/** Mount ordinary React controls into the code blocks generated from Markdown. */
export function CodeCopyControls() {
  const [targets, setTargets] = useState<readonly { host: HTMLElement; codeId: string }[]>([]);
  useLayoutEffect(() => {
    setTargets([...document.querySelectorAll<HTMLElement>('article [data-copy-host]')].flatMap(host => {
      const codeId = host.dataset.copyHost;
      return codeId ? [{ host, codeId }] : [];
    }));
  }, []);
  return targets.map(({ host, codeId }) => createPortal(<CodeCopyButton codeId={codeId} />, host, codeId));
}
