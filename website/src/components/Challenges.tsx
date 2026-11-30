import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import challenges from '../../.challenge.json';
import Playground from './Playground';

/** Add controls to the indexed task passages rendered by the documentation app. */
export default function Challenges() {
  const [active, setActive] = useState(() => challenges.find(item => '#' + item.id === location.hash)?.id ?? challenges[0].id);
  const [targets, setTargets] = useState<{
    navigation: HTMLElement;
    tasks: readonly { id: string; section: HTMLElement; editor: HTMLElement }[];
  } | null>(null);
  const focusNext = useRef(false);
  useLayoutEffect(() => {
    const navigation = document.querySelector<HTMLElement>('[data-challenge-navigation]');
    if (!navigation) return;
    const tasks = challenges.map(item => {
      const section = document.querySelector<HTMLElement>(`[data-challenge-id="${item.id}"]`);
      const editor = section?.querySelector<HTMLElement>('[data-challenge-editor]');
      if (!section || !editor) throw Error('Missing challenge content: ' + item.id);
      return { id: item.id, section, editor };
    });
    const reveal = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const section = event.target.closest<HTMLElement>('[data-challenge-id]');
      const selected = tasks.find(task => task.section === section);
      if (!selected) return;
      // Reveal synchronously so the caller can focus a formerly hidden passage.
      for (const task of tasks) task.section.hidden = task !== selected;
      setActive(selected.id);
    };
    document.addEventListener('koyuki:reveal-passage', reveal);
    setTargets({ navigation, tasks });
    return () => {
      document.removeEventListener('koyuki:reveal-passage', reveal);
      for (const task of tasks) task.section.hidden = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (!targets) return;
    for (const task of targets.tasks) task.section.hidden = task.id !== active;
    if (focusNext.current) {
      focusNext.current = false;
      const heading = document.getElementById(active);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [active, targets]);
  if (!targets) return null;
  const index = challenges.findIndex(item => item.id === active);
  const current = challenges[index];
  const target = targets.tasks.find(task => task.id === active);
  if (!target) throw Error('Unknown challenge: ' + active);
  const choose = (id: string) => { focusNext.current = true; setActive(id); };
  return <>
    {createPortal(<nav className="challenge-navigation" aria-label="課題の選択">
      <div className="challenge-list">{challenges.map((item, order) => <button key={item.id}
        aria-current={item.id === active ? 'step' : undefined} aria-controls={item.id}
        onClick={() => choose(item.id)}>{order + 1}. {item.title}</button>)}</div>
      <div className="challenge-arrows">
        <button aria-label="前の課題" disabled={index === 0} onClick={() => choose(challenges[index - 1].id)}>‹</button>
        <button aria-label="次の課題" disabled={index === challenges.length - 1} onClick={() => choose(challenges[index + 1].id)}>›</button>
      </div>
    </nav>, targets.navigation)}
    {createPortal(<Playground key={current.id} challenge={current}
      onNext={index < challenges.length - 1 ? () => choose(challenges[index + 1].id) : undefined} />, target.editor, current.id)}
  </>;
}
