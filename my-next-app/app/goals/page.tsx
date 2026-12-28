'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import AppFrame from '@/components/layout/AppFrame';
import { useAuth } from '@/hooks/useAuth';
import { usePlanningDate } from '@/hooks/usePlanningDate';
import api, { getApiErrorMessage, goalsRead } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';
import type { Goal } from '@/lib/types';
import GoalCard from './GoalCard';
import { GoalEditor, EntryEditor } from './GoalForms';
import { planOf, plans, summarize, type Plan } from './presentation';
import './goals.css';

type Editor = { mode: 'edit'; goal?: Goal; plan: Plan } | { mode: 'entry'; goal: Goal };
const groups: Plan[] = ['initial', 'added'];
const statuses = [['all', 'Tất cả'], ['active', 'Chưa xong'], ['completed', 'Đã hoàn thành']];

function Overview({ goals, year }: { goals: Goal[]; year: number }) {
  const { count, done, percent } = summarize(goals);
  return (
    <section className="annual-overview" aria-label="Tiến độ cả năm">
      <div className="annual-overall">
        <div className="annual-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" />
            {percent > 0 && <circle cx="60" cy="60" r="52" pathLength="100" strokeDasharray={percent + ' 100'} />}
          </svg>
          <strong>{formatNumber(percent)}%</strong>
        </div>
        <div>
          <p>Tiến độ năm {year}</p>
          <h2>{done}/{count} <span>đã hoàn thành</span></h2>
          <small>Trung bình tiến độ từng mục tiêu, tối đa 100% mỗi mục.</small>
        </div>
      </div>
      <div className="annual-breakdown">
        {groups.map(id => {
          const stats = summarize(goals.filter(g => planOf(g) === id));
          return <div key={id} className={id}>
            <div className="goal-line"><span>{plans[id]}</span><strong>{formatNumber(stats.percent)}%</strong></div>
            <progress className="goal-track" max={100} value={stats.percent} aria-label={plans[id]} />
            <small>{stats.done}/{stats.count} mục tiêu hoàn thành</small>
          </div>;
        })}
      </div>
      <svg className="annual-hills" viewBox="0 0 340 160" fill="none" aria-hidden="true">
        <circle cx="236" cy="64" r="47" fill="#67dfcd" opacity=".12" />
        <circle cx="236" cy="64" r="36" fill="#8ce4d4" opacity=".13" />
        <path d="M0 160 55 103 78 109 130 48 166 83 218 110 285 57 340 107V160Z" fill="#245363" />
        <path d="m130 48 25 24-20-8-7 11-7-6-13 5z" fill="#7aa5ac" />
        <path d="M0 160 84 131 120 136 210 42 245 91 263 85 340 137V160Z" fill="#267273" />
        <path d="m210 42 35 49-25-12-14 9-5-18-26 9Z" fill="#a2e2dc" />
        <path d="m210 42-12 66-64 52H90Z" fill="#113b4a" opacity=".56" />
        <path d="M210 43V10" stroke="#c2ebe7" strokeWidth="2" />
        <path d="M211 10q10-4 18 0t18-1l-4 7 4 7q-8 5-18 1t-18 0Z" fill="#77f9cc" />
        <path d="M0 160 89 148 139 124 180 132 269 97 340 123V160Z" fill="#113440" />
        <path d="M62 160 148 143 176 150 252 125 275 131 340 102V160Z" fill="#0d2434" />
        <path d="M104 160Q266 119 219 109T210 59" stroke="#a5f8d6" strokeWidth="2" strokeDasharray="4 6" />
      </svg>
    </section>
  );
}

export default function GoalsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const today = usePlanningDate();
  const [selectedYear, setYear] = useState<number>();
  const year = selectedYear ?? Number(today.slice(0, 4));
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const [editor, setEditor] = useState<Editor | null>(null);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++request.current;
    setError('');
    try {
      const data = await goalsRead.get();
      if (id === request.current) setGoals(data);
    } catch (error) {
      if (id === request.current) setError(getApiErrorMessage(error, 'Không thể tải mục tiêu.'));
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
    else if (user) void refresh();
  }, [authLoading, user, router, refresh]);

  function open(next: Editor | null) {
    if (busy) return;
    setEditor(next);
    setError('');
  }

  async function submit(data: object) {
    if (!editor || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data: goal } = editor.mode === 'entry'
        ? await api.post<Goal>('/goals/' + editor.goal._id + '/entries', data)
        : editor.goal ? await api.patch<Goal>('/goals/' + editor.goal._id, data) : await api.post<Goal>('/goals', data);
      setEditor(null);
      if (goal.startDate.slice(0, 4) > String(year) || goal.deadline.slice(0, 4) < String(year)) setYear(Number(goal.startDate.slice(0, 4)));
      if (period !== goal.period) setPeriod('all');
      if ((status === 'completed') !== (goal.status === 'completed')) setStatus('all');
      toast.success(goal.status === 'completed' ? 'Đã hoàn thành mục tiêu!' : 'Đã lưu tiến độ và kế hoạch.');
      await refresh();
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể lưu thay đổi.'));
    } finally { setBusy(false); }
  }

  async function remove(goal: Goal, entryId?: string) {
    if (busy || !window.confirm(entryId ? 'Xóa lần ghi nhận và tính lại các phép tính sau đó?' : 'Xóa mục tiêu và toàn bộ lịch sử ghi nhận?')) return;
    setBusy(true);
    try {
      await api.delete('/goals/' + goal._id + (entryId ? '/entries/' + entryId : ''));
      await refresh();
    } catch (error) { setError(getApiErrorMessage(error, 'Không thể xóa.')); }
    finally { setBusy(false); }
  }

  if (authLoading || !user) return <p className="loading-state" role="status">Đang tải mục tiêu…</p>;
  const annual = goals.filter(g => g.startDate <= year + '-12-31' && g.deadline >= year + '-01-01');
  const visible = annual.filter(g => (period === 'all' || g.period === period) &&
    (status === 'all' || (status === 'completed') === (g.status === 'completed')));
  const form = { busy, error, close: () => open(null), submit };
  const filtered = status !== 'all' || period !== 'all';
  return (
    <AppFrame>
      <main className="workspace year-board" id="main-content" tabIndex={-1}>
        <header className="annual-header">
          <h1>Mục tiêu</h1>
          <div className="year-switch">
            <button aria-label="Năm trước" disabled={year <= 1900} onClick={() => setYear(year - 1)}>‹</button>
            <select value={year} aria-label="Chọn năm" onChange={e => setYear(Number(e.target.value))}>
              {Array.from({ length: 201 }, (_, i) => 2100 - i).map(y => <option key={y}>{y}</option>)}
            </select>
            <button aria-label="Năm sau" disabled={year >= 2100} onClick={() => setYear(year + 1)}>›</button>
          </div>
          <button className="action primary" disabled={busy} onClick={() => open({ mode: 'edit', plan: year + '-01' < today.slice(0, 7) ? 'added' : 'initial' })}>+ Thêm mục tiêu</button>
        </header>
        {error && !editor && <p role="alert" className="status">{error} <button className="text-link" onClick={refresh}>Tải lại</button></p>}
        {loading ? <p className="panel empty" role="status">Đang tải mục tiêu…</p> : <>
          <Overview year={year} goals={annual} />
          <div className="goal-filters">
            <div className="segmented" aria-label="Tình trạng">
              {statuses.map(([key, label]) => <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}</button>)}
            </div>
            <select className="control" aria-label="Kỳ mục tiêu" value={period} onChange={e => setPeriod(e.target.value)}>
              <option value="all">Tất cả các kỳ</option><option value="yearly">Mục tiêu năm</option><option value="monthly">Mục tiêu tháng</option>
            </select>
          </div>
          {groups.map(id => {
            const items = visible.filter(g => planOf(g) === id);
            if (!items.length && filtered) return null;
            return <section key={id} className={'target-section ' + id}>
              <header className="goal-line">
                <h2>{plans[id]} <span>{items.length}</span></h2>
                {!!items.length && <button className="text-link" disabled={busy} onClick={() => open({ mode: 'edit', plan: id })}>+ Thêm</button>}
              </header>
              {items.length ? <div className="target-grid">
                {items.map(goal => <GoalCard key={goal._id} goal={goal} today={today} busy={busy}
                  edit={() => open({ mode: 'edit', plan: id, goal })} record={() => open({ mode: 'entry', goal })}
                  remove={entry => remove(goal, entry)} />)}
              </div> : <button className="empty-plan" disabled={busy} onClick={() => open({ mode: 'edit', plan: id })}>
                <span aria-hidden="true">+</span>
                <strong>{id === 'initial' ? 'Lập kế hoạch đầu năm' : 'Bổ sung mục tiêu mới'}</strong>
                <small>{id === 'initial' ? 'Đặt chỉ tiêu và chia thành các mốc nhỏ.' : 'Theo dõi riêng những mục tiêu phát sinh trong năm.'}</small>
              </button>}
            </section>;
          })}
          {filtered && !visible.length && <div className="panel empty">Chưa có mục tiêu phù hợp. <button className="text-link" onClick={() => { setStatus('all'); setPeriod('all'); }}>Xóa bộ lọc</button></div>}
        </>}
        {editor?.mode === 'edit' && <GoalEditor {...form} goal={editor.goal} plan={editor.plan} year={year} />}
        {editor?.mode === 'entry' && <EntryEditor {...form} goal={editor.goal} />}
      </main>
    </AppFrame>
  );
}

