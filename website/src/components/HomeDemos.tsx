import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { submit } from '../../examples/react-server-domain';
import { submitForActor } from '../../examples/react-server';
import { inspectApprovalExample } from '../../../examples/react-server-expenses/inspection-example';
import { approveWithLimit } from '../../../examples/react-server-expenses/policy';
import { runExpenseLesson } from '../../../examples/react-server-expenses/lesson';

const evaluateAmount = (amount: number) => submit.inspect({ amount, actor: 'employee-1' });

function DomainDemo() {
  const [amount, setAmount] = useState('1200');
  const [evaluation, setEvaluation] = useState<ReturnType<typeof evaluateAmount> | null>(null);
  return <>
    <h3>業務関数を実行する</h3>
    <p>金額を変えると、同じルールが成功か失敗を返します。</p>
    <form onSubmit={event => { event.preventDefault(); setEvaluation(evaluateAmount(Number(amount))); }}>
      <label>経費の金額<input type="number" step="any" value={amount} onChange={event => setAmount(event.target.value)} /></label>
      <button type="submit">金額を検証して申請</button>
    </form>
    {evaluation && <div role="status">
      <pre aria-label="業務関数の結果">{JSON.stringify(evaluation.result, null, 2)}</pre>
      <ol className="home-trace" aria-label="実行したルール">
        {evaluation.trace.map(item => <li key={item.step}>{item.step} <strong>{item.status}</strong></li>)}
      </ol>
    </div>}
    <p className="home-demo-note">教材内の操作者は固定です。認証やDB保存は行いません。</p>
  </>;
}

type RunState = { kind: 'idle' } | { kind: 'running' } | { kind: 'done'; value: unknown } | { kind: 'failed' };
function AsyncDemo({ title, label, run, children }: { title: string; label: string; run: () => Promise<unknown>; children?: ReactNode }) {
  const [state, setState] = useState<RunState>({ kind: 'idle' });
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function execute() {
    setState({ kind: 'running' });
    try {
      const value = await run();
      if (mounted.current) setState({ kind: 'done', value });
    } catch {
      if (mounted.current) setState({ kind: 'failed' });
    }
  }
  return <>
    <h3>{title}</h3>
    <p>掲載した元ソースを使い、新しい教材データで実行します。</p>
    <form onSubmit={event => { event.preventDefault(); void execute(); }}>
      {children}
      <button type="submit" disabled={state.kind === 'running'}>{label}</button>
    </form>
    <div role="status">
      {state.kind === 'running' ? <p>実行中…</p> : state.kind === 'done'
        ? <pre aria-label={title + 'の結果'}>{JSON.stringify(state.value, null, 2)}</pre>
        : state.kind === 'failed' ? <p>実行できませんでした。再試行してください。</p> : null}
    </div>
    <p className="home-demo-note">ブラウザ内の教材です。外部DBへの保存や通知は行いません。</p>
  </>;
}

async function replayDemo() {
  const report = await runExpenseLesson();
  return { approved: report.approved.kind, withdrawn: report.withdrawn.kind, saves: report.saves, notifications: report.delivered };
}

function PolicyDemo() {
  const [limit, setLimit] = useState('2000');
  return <AsyncDemo title="propsで承認上限を変える" label="3,000円の経費を承認" run={async () => {
    const approvalLimit = Number(limit);
    const { result, saves, notifications } = await approveWithLimit(approvalLimit);
    return { approvalLimit, outcome: result.ok ? result.value.value.kind : result.error, saves, notifications };
  }}>
    <label>承認上限（円）<input type="number" required min="1" max={Number.MAX_SAFE_INTEGER} step="1" value={limit} onChange={event => setLimit(event.target.value)} /></label>
  </AsyncDemo>;
}

function InspectionDemo() {
  const [evaluation, setEvaluation] = useState<ReturnType<typeof inspectApprovalExample>['evaluation'] | null>(null);
  return <>
    <h3>承認のルールを観測する</h3>
    <p>提出済みの1,200円を上限1万円で検証します。操作者は教材用の固定値です。</p>
    <p><button type="button" onClick={() => setEvaluation(inspectApprovalExample('manager').evaluation)}>上長として実行</button>{' '}
      <button type="button" onClick={() => setEvaluation(inspectApprovalExample('owner').evaluation)}>本人として実行</button></p>
    {evaluation && <div role="status">
      <pre aria-label="承認の観測結果">{JSON.stringify({ outcome: evaluation.result.ok ? evaluation.result.value.expense.kind : evaluation.result.error, captures: evaluation.observations.length }, null, 2)}</pre>
      <ol className="home-trace" aria-label="承認で実行したルール">{evaluation.trace.map((entry, index) => <li key={index}><span>{entry.step}</span><strong>{entry.status}</strong></li>)}</ol>
    </div>}
    {evaluation && <details><summary>選択した値を見る</summary><pre aria-label="承認の選択値capture">{JSON.stringify(evaluation.observations, null, 2)}</pre></details>}
    <p className="home-demo-note">純粋な業務関数を一度実行します。Reactの業務rootやRepositoryは使いません。</p>
  </>;
}

/** Enhance the Markdown examples with real, locally executed business results. */
export default function HomeDemos() {
  const [targets, setTargets] = useState<readonly { name: 'domain' | 'react' | 'replay' | 'policy' | 'inspection'; host: HTMLElement }[]>([]);
  useLayoutEffect(() => {
    setTargets((['domain', 'react', 'replay', 'policy', 'inspection'] as const).flatMap(name => {
      const host = document.querySelector<HTMLElement>(`[data-home-demo="${name}"]`);
      return host ? [{ name, host }] : [];
    }));
  }, []);
  return targets.map(({ name, host }) => createPortal(<div className="home-demo-card">{name === 'domain' ? <DomainDemo />
    : name === 'inspection' ? <InspectionDemo />
    : name === 'policy' ? <PolicyDemo />
    : name === 'react' ? <AsyncDemo title="実Reactで業務を構成する" label="Reactの部品を構成して実行" run={() => submitForActor('employee-1', 1200)} />
      : <AsyncDemo title="経費の一連の操作を実行する" label="申請・承認・取り下げと再送を実行" run={replayDemo} />}</div>, host, name));
}
