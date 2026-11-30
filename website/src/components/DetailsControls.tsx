import { Icon } from '../icons';
import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

function DetailsButton({ details, summary, body }: { details: HTMLDetailsElement; summary: HTMLElement; body: HTMLElement }) {
  const [open, setOpen] = useState(details.open);
  useLayoutEffect(() => {
    const originalTabIndex = summary.getAttribute('tabindex');
    summary.tabIndex = -1;
    const update = () => setOpen(details.open);
    const keepButtonControl = (event: MouseEvent) => {
      if (!(event.target instanceof Element && event.target.closest('a'))) event.preventDefault();
    };
    summary.addEventListener('click', keepButtonControl);
    details.addEventListener('toggle', update);
    return () => {
      summary.removeEventListener('click', keepButtonControl);
      details.removeEventListener('toggle', update);
      if (originalTabIndex === null) summary.removeAttribute('tabindex');
      else summary.setAttribute('tabindex', originalTabIndex);
    };
  }, [details, summary]);
  return <button type="button" aria-expanded={open} aria-controls={body.id}
    onClick={() => { details.open = !details.open; setOpen(details.open); }}>
    <Icon name="nav-arrow" size={20} /> {open ? '詳細を閉じる' : '詳細を見る'}
  </button>;
}

/** Enhance static details with React controls; native summary remains the fallback. */
export function DetailsControls() {
  const [targets, setTargets] = useState<readonly { host: HTMLElement; details: HTMLDetailsElement; summary: HTMLElement; body: HTMLElement }[]>([]);
  useLayoutEffect(() => {
    setTargets([...document.querySelectorAll<HTMLElement>('article [data-details-control]')].flatMap(host => {
      const details = host.closest('details'), summary = host.closest('summary');
      const body = details?.querySelector<HTMLElement>('[data-details-body]');
      return details && summary && body?.id ? [{ host, details, summary, body }] : [];
    }));
  }, []);
  return targets.map(({ host, details, summary, body }) => createPortal(
    <DetailsButton details={details} summary={summary} body={body} />, host, body.id));
}
