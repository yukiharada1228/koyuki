import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { parseBookings, type Booking, type CancelInput } from './model.js';
import type { CancellationReport } from './app.js';
import type { CreationReport } from './demo-service.js';

type Report = CreationReport | CancellationReport;
function details(booking: Booking): string[] {
  try {
    const fields: unknown = JSON.parse(booking.id);
    if (Array.isArray(fields) && fields.every(field => typeof field === 'string')) return fields;
  } catch { /* Ordinary booking IDs do not encode demo display fields. */ }
  return ['青葉', '', '', booking.id];
}
const errorText: Record<string, string> = { InvalidInput: '予約内容を確認してください。', Conflict: 'この時間はすでに予約されています。別の時間をお選びください。', AlreadyCancelled: 'この予約はキャンセル済みです。', Missing: '予約が見つかりませんでした。', Forbidden: 'この予約を操作する権限がありません。', StorageUnavailable: '保存できませんでした。もう一度お試しください。' };
function Icon({ name }: { name: 'calendar' | 'plus' | 'arrow' | 'check' }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{name === 'calendar' ? <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 11h16m-12 4h3" /></> : name === 'plus' ? <path d="M12 5v14M5 12h14" /> : name === 'check' ? <path d="m5 12 4 4L19 6" /> : <path d="M5 12h14m-5-5 5 5-5 5" />}</svg>;
}
function App() {
  const [bookings, setBookings] = useState<readonly Booking[]>([]), [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('booked'), [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(false), [target, setTarget] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [report, setReport] = useState<Report | null>(null), [lastCancel, setLastCancel] = useState<CancelInput | null>(null), [inspector, setInspector] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null), cancelRef = useRef<HTMLDialogElement>(null);
  async function refresh() {
    const response = await fetch('/api/bookings');
    if (!response.ok) throw Error('予約を読み込めませんでした。');
    const parsed = parseBookings(await response.json());
    if (!parsed.ok) throw new Error(parsed.error);
    setBookings(parsed.value);
  }
  useEffect(() => { void refresh().catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  useEffect(() => { if (dialog) dialogRef.current?.showModal(); else dialogRef.current?.close(); }, [dialog]);
  useEffect(() => { if (target) cancelRef.current?.showModal(); else cancelRef.current?.close(); }, [target]);
  async function execute(path: string, input: unknown, success: string) {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
      const value = await response.json();
      if (value.result) setReport(value);
      if (!response.ok) throw Error(errorText[value.result?.error ?? value.error] ?? '処理に失敗しました。もう一度お試しください。');
      await refresh();
      setNotice(value.result?.value?.kind === 'replayed' ? '保存済みの結果を復元しました。二重のキャンセルは行っていません。' : success);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : '接続できませんでした。'); return false; }
    finally { setBusy(false); }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    if (await execute('/api/bookings', input, '新しい予約を作成しました。')) setDialog(false);
  }
  async function cancel() {
    if (!target) return;
    const input = { id: target.id, requestId: crypto.randomUUID(), expectedVersion: target.version };
    if (await execute('/api/cancel', input, '予約をキャンセルしました。')) { setLastCancel(input); setTarget(null); }
  }
  const visible = bookings.filter(b => (filter === 'all' || b.kind === filter) && details(b).join(' ').toLowerCase().includes(search.toLowerCase()));
  const active = bookings.filter(b => b.kind === 'booked').length;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  return <div className="shell">
    <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">余</span><span>余白<small>YOHAKU WORKSPACE</small></span></a>
      <div className="workspace"><span className="workspace-icon">Y</span><div>余白ワークスペース<small>チームのための、いい時間。</small></div><span>⌄</span></div>
      <p className="nav-label">ワークスペース</p><nav><a className="nav-active" href="/"><Icon name="calendar" />予約管理<span>{active}</span></a></nav>
      <div className="sidebar-note"><span className="live-dot" />Koyukiで動いています<p>Reactで構成した業務サービスを、<br />実際に操作できるデモです。</p><button onClick={() => setInspector(!inspector)}>実行のしくみを見る ↗</button></div>
      <div className="profile"><span className="avatar">A</span><div>Alice<small>デモワークスペース</small></div><span className="demo-label">DEMO</span></div>
    </aside>
    <main><header className="topbar"><span>ワークスペース <span className="slash">/</span> <strong>予約管理</strong></span><span className="environment"><span className="live-dot" />ローカル環境</span></header>
      <div className="content"><div className="breadcrumb">YOUR SPACE, YOUR PACE</div><div className="page-heading"><div><h1>集まる時間に、余白を。</h1><p>チームの予定も、ひとりで集中する時間も。ここから整えましょう。</p></div><button className="primary" onClick={() => { setError(''); setDialog(true); }}><Icon name="plus" />新しい予約</button></div>
        <section className="overview" aria-label="予約の概要"><div className="overview-intro"><span className="eyebrow">BOOKING OVERVIEW</span><h2>今日からの、いい時間。</h2><p>大切な話が生まれる場所を、<br />いつものチームと。</p><span className="leaf leaf-one" /><span className="leaf leaf-two" /><span className="leaf leaf-three" /></div><div className="metric"><span>予約中</span><strong>{active}<small>件</small></strong><p><span className="live-dot" />利用を楽しみにしています</p></div><div className="metric"><span>キャンセル済み</span><strong>{bookings.length - active}<small>件</small></strong><p>変更も、ここからスムーズに</p></div></section>
        <div role="status" aria-live="polite">{notice && <div className="notice"><Icon name="check" />{notice}</div>}</div>{error && !dialog && !target && <div className="error" role="alert">{error}<button onClick={() => { setError(''); void refresh().catch(e => setError(e.message)); }}>再読み込み</button></div>}
        <section className="bookings"><div className="section-heading"><div><h2>予約一覧 <span>{bookings.length}</span></h2><p>あなたのワークスペースの予約を管理します。</p></div><button className="text-button" onClick={() => setInspector(!inspector)}>{inspector ? '実行ログを閉じる' : '実行ログを見る'} <Icon name="arrow" /></button></div>
          <div className="toolbar"><div className="tabs" aria-label="予約の絞り込み">{[['booked', '予約中', active], ['cancelled', 'キャンセル済み', bookings.length - active], ['all', 'すべて', bookings.length]].map(([id, label, count]) => <button key={id} aria-pressed={filter === id} className={filter === id ? 'selected' : ''} onClick={() => setFilter(String(id))}>{label}<span>{count}</span></button>)}</div><label className="search"><span aria-hidden="true">⌕</span><input aria-label="予約を検索" placeholder="予約を検索…" value={search} onChange={e => setSearch(e.target.value)} /></label></div>
          <div className="table-scroll"><table><thead><tr><th>予約内容</th><th>日時</th><th>スペース</th><th>ステータス</th><th><span className="sr-only">操作</span></th></tr></thead><tbody>{visible.map(booking => { const [room, date, time, title] = details(booking); return <tr key={booking.id}><td><div className={`room-symbol room-${room}`}>{room.slice(0, 1)}</div><div><strong>{title}</strong><small>Alice · 1時間</small></div></td><td><strong>{date ? `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日` : '—'}</strong><small>{time} – {time ? `${String(Number(time.slice(0, 2)) + 1).padStart(2, '0')}:00` : ''}</small></td><td><span className="room-name">{room}</span><small>ミーティングルーム</small></td><td><span className={`badge ${booking.kind}`}><span />{booking.kind === 'booked' ? '予約中' : 'キャンセル済み'}</span></td><td>{booking.kind === 'booked' && <button className="cancel-button" onClick={() => { setError(''); setTarget(booking); }}>キャンセル</button>}</td></tr>; })}</tbody></table></div>
          {loading && <div className="empty">予約を読み込んでいます…</div>}{!loading && !visible.length && <div className="empty"><Icon name="calendar" /><h3>{search ? '検索に一致する予約がありません' : 'まだ予約はありません'}</h3><p>{search ? '別のキーワードでお試しください。' : '新しい予約から、次の時間をつくりましょう。'}</p>{!search && filter !== 'cancelled' && <button className="primary" onClick={() => setDialog(true)}>予約を作成</button>}</div>}
          <div className="table-footer"><span>{visible.length}件の予約</span><span>予約はこのブラウザを閉じても保存されます。</span></div>
        </section>
        {inspector && <section className="inspector"><div><span className="eyebrow">KOYUKI INSPECTOR</span><h2>操作の裏側を、少しだけ。</h2><p>Reactが操作を登録し、Koyukiが業務処理を実行。SQLiteが結果を保存します。</p></div>{report ? <><pre>{JSON.stringify(report, null, 2)}</pre>{lastCancel && <button className="secondary" disabled={busy} onClick={() => void execute('/api/cancel', lastCancel, '再送しました。')}>同じキャンセル要求を再送する</button>}</> : <p className="inspector-placeholder">予約の作成やキャンセルをすると、実際の実行結果とトレースが表示されます。</p>}</section>}
        <footer className="page-footer"><span>余白をつくる。いい時間が、生まれる。</span><span>Built with React + Koyuki <span className="tiny-mark">✳</span></span></footer>
      </div>
    </main>
    <dialog ref={dialogRef} aria-label="新しい予約" onCancel={event => { if (busy) event.preventDefault(); else setDialog(false); }} onClose={() => setDialog(false)}><form onSubmit={create}><div className="dialog-heading"><span className="eyebrow">NEW BOOKING</span><button type="button" aria-label="閉じる" disabled={busy} onClick={() => setDialog(false)}>×</button></div><h2>次の時間を、予約する。</h2><p>ミーティングも、ひとりの集中時間も。</p><label>予約名<input name="title" placeholder="例：プロダクトミーティング" maxLength={40} required autoFocus /></label><label>スペース<select name="room"><option>青葉</option><option>白樺</option><option>琥珀</option></select></label><div className="form-row"><label>日付<input name="date" type="date" defaultValue={today} required /></label><label>開始時刻<select name="time">{['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00'].map(time => <option key={time}>{time}</option>)}</select></label></div><p className="form-note">利用時間は1時間です。</p>{error && <div className="error" role="alert">{error}</div>}<div className="dialog-actions"><button type="button" className="secondary" disabled={busy} onClick={() => setDialog(false)}>戻る</button><button className="primary" disabled={busy}>{busy ? '保存しています…' : '予約を作成'}</button></div></form></dialog>
    <dialog ref={cancelRef} aria-label="予約のキャンセル" onCancel={event => { if (busy) event.preventDefault(); else setTarget(null); }} onClose={() => setTarget(null)}><span className="eyebrow">CANCEL BOOKING</span><h2>予約をキャンセルしますか？</h2><p>{target && details(target)[3]}</p><p>キャンセル後は元に戻せません。必要なときは新しく予約できます。</p>{error && <div className="error" role="alert">{error}</div>}<div className="dialog-actions"><button className="secondary" disabled={busy} onClick={() => setTarget(null)}>予約を残す</button><button className="danger" disabled={busy} onClick={() => void cancel()}>{busy ? '処理しています…' : 'キャンセルする'}</button></div></dialog>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
