import { useEffect, useState } from 'react';

type CopyStatus = 'idle' | 'copied' | 'failed';
export function useCopyFeedback() {
  const [feedback, setFeedback] = useState<{ status: CopyStatus; revision: number }>({ status: 'idle', revision: 0 });
  useEffect(() => {
    if (feedback.status === 'idle') return;
    const timer = setTimeout(() => setFeedback(current =>
      current.revision === feedback.revision ? { ...current, status: 'idle' } : current), 2000);
    return () => clearTimeout(timer);
  }, [feedback]);
  const report = (status: 'copied' | 'failed') => {
    setFeedback(previous => ({ status, revision: previous.revision + 1 }));
  };
  return { status: feedback.status, report };
}
