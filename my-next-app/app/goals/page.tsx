'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import AppFrame from '@/components/layout/AppFrame';
import PageHeading from '@/components/layout/PageHeading';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import { useAuth } from '@/hooks/useAuth';
import api, { getApiErrorMessage, goalsRead } from '@/lib/api';
import { formatNumber as number, numberInputValue } from '@/lib/numbers';
import { getPlanningDate } from '@/lib/planning-date';
import type { Goal } from '@/lib/types';

type Draft = Omit<Goal, '_id' | 'entries' | 'target'> & { target: string };
const categories: Record<string, string> = { finance: 'Tài chính', career: 'Sự nghiệp', learning: 'Học tập', health: 'Sức khỏe', personal: 'Phát triển bản thân', business: 'Kinh doanh', other: 'Khác' };
const blank = (): Draft => ({ name: '', description: '', category: 'personal', period: 'yearly', startDate: getPlanningDate(), deadline: getPlanningDate().slice(0, 4) + '-12-31', target: '1', unit: '', priority: 'medium', status: 'active' });
const maxGoalAmount = 1_000_000_000_000_000;

export default function GoalsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [entryGoal, setEntryGoal] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [entryDate, setEntryDate] = useState(getPlanningDate);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const refreshId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++refreshId.current;
    setError('');
    try {
      const data = await goalsRead.get();
      if (id === refreshId.current) setGoals(data);
    } catch (error) {
      if (id === refreshId.current) setError(getApiErrorMessage(error, 'Không thể tải mục tiêu.'));
    } finally {
      if (id === refreshId.current) setLoading(false);
    }
  }, []);
  useEffect(() => { if (!authLoading && !user) router.replace('/login'); else if (user) void refresh(); }, [authLoading, user, router, refresh]);
  const change = (key: keyof Draft, value: string) => setDraft(current => current ? { ...current, [key]: value } : current);
  async function save(event: FormEvent) {
    event.preventDefault(); if (!draft || busy) return;
    const data = { ...draft, target: numberInputValue(draft.target) };
    if (draft.status === 'completed' && !window.confirm('Hoàn thành và khóa mục tiêu này? Bạn vẫn có thể xem lại lịch sử ghi nhận.')) return;
    setBusy(true); setError('');
    try { if (editing) await api.patch(`/goals/${editing}`, data); else await api.post('/goals', data); setDraft(null); setEditing(null); await refresh(); }
    catch (e) { setError(getApiErrorMessage(e, 'Không thể lưu mục tiêu.')); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm('Xóa mục tiêu và toàn bộ lịch sử ghi nhận của mục tiêu này?')) return;
    try { await api.delete(`/goals/${id}`); await refresh(); } catch (e) { setError(getApiErrorMessage(e, 'Không thể xóa mục tiêu.')); }
  }
  async function record(event: FormEvent) {
    event.preventDefault(); if (!entryGoal || busy) return;
    setBusy(true); setError('');
    try { await api.post(`/goals/${entryGoal}/entries`, { amount: numberInputValue(amount), date: entryDate, note }); setEntryGoal(null); setAmount(''); setNote(''); await refresh(); }
    catch (e) { setError(getApiErrorMessage(e, 'Không thể ghi nhận tiến độ.')); }
    finally { setBusy(false); }
  }
  async function removeEntry(goalId: string, entryId: string) {
    if (!window.confirm('Xóa lần ghi nhận này?')) return;
    try { await api.delete(`/goals/${goalId}/entries/${entryId}`); await refresh(); } catch (e) { setError(getApiErrorMessage(e, 'Không thể xóa lần ghi nhận.')); }
  }
  if (authLoading || !user) return <p className="loading-state" role="status">Đang tải mục tiêu…</p>;

  const visible = goals.filter(goal => filter === 'all' || goal.period === filter);
  const achieved = goals.filter(goal => goal.status === 'completed').length;
  const metrics = [
    { label: 'Mục tiêu năm', value: goals.filter(goal => goal.period === 'yearly').length, icon: 'fa-calendar-days' },
    { label: 'Mục tiêu tháng', value: goals.filter(goal => goal.period === 'monthly').length, icon: 'fa-calendar' },
    { label: 'Đã hoàn thành', value: achieved, icon: 'fa-circle-check' },
  ];
  const startDraft = () => { setError(''); setEditing(null); setDraft(blank()); };

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace">
        <PageHeading title="Mục tiêu" description="Đặt chỉ tiêu và theo dõi tiến độ theo tháng hoặc theo năm." actions={
          <button className="action primary" onClick={startDraft}><i className="fa-solid fa-plus" aria-hidden="true" /> Tạo mục tiêu</button>
        } />
        {error && !draft && !entryGoal && <p className="status" role="alert">{error}</p>}
        <div className="metric-grid goals-metrics" aria-label="Thống kê mục tiêu">
          {metrics.map(({ label, value, icon }) => (
            <div className="panel metric" key={label}>
              <span className="metric-icon"><i className={'fa-solid ' + icon} aria-hidden="true" /></span>
              <div><span>{label}</span><strong>{loading ? '—' : number(value)}</strong></div>
            </div>
          ))}
        </div>
        <div className="section-heading goals-heading">
          <h2>Danh sách mục tiêu</h2>
          <div className="segmented" aria-label="Loại mục tiêu">
            {[['all', 'Tất cả'], ['yearly', 'Năm'], ['monthly', 'Tháng']].map(([value, label]) => (
              <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
            ))}
          </div>
        </div>
        {loading ? <p className="panel empty" role="status">Đang tải mục tiêu…</p> : !visible.length ? (
          <div className="panel empty">{goals.length ? 'Chưa có mục tiêu trong bộ lọc này.' : 'Tạo mục tiêu đầu tiên để bắt đầu theo dõi tiến độ.'}</div>
        ) : (
          <div className="goals-grid">
            {visible.map(goal => {
              const completed = goal.entries.reduce((sum, entry) => sum + entry.amount, 0);
              const locked = goal.status === 'completed';
              const remaining = Math.max(0, goal.target - completed);
              const progress = Math.min(100, completed / goal.target * 100);
              const currentDate = getPlanningDate();
              const planStart = goal.startDate > currentDate ? goal.startDate : currentDate;
              const days = Math.max(0, Math.floor((Date.parse(goal.deadline + 'T00:00:00Z') - Date.parse(planStart + 'T00:00:00Z')) / 86400000) + 1);
              const status = goal.status === 'paused' ? 'Tạm dừng' : goal.status === 'completed' ? 'Hoàn thành' : 'Đang thực hiện';

              return (
                <article className={'panel goal-card' + (locked ? ' goal-completed' : '')} key={goal._id}>
                  <div className="goal-top">
                    <span className="tag">{categories[goal.category]} · {goal.period === 'yearly' ? 'Năm' : 'Tháng'}</span>
                    {!locked && <span className="tag">{status}</span>}
                  </div>
                  <div>
                    <h3>{goal.name}</h3>
                    {goal.description && <p className="muted goal-description">{goal.description}</p>}
                  </div>
                  {locked && (
                    <div className="goal-completion">
                      <span className="goal-check" aria-hidden="true"><i className="fa-solid fa-check" /></span>
                      <div><strong>Đã hoàn thành</strong><span><i className="fa-solid fa-lock" aria-hidden="true" /> Mục tiêu đã khóa</span></div>
                    </div>
                  )}
                  {!locked && <>
                    <div className="goal-progress-label"><span>Tiến độ</span><strong>{number(Math.round(progress * 100) / 100)}%</strong></div>
                    <progress className="goal-track" value={progress} max={100} aria-label={'Tiến độ ' + goal.name} />
                  </>}
                  <div className="goal-numbers">
                    {locked && <span>Đã ghi nhận</span>}
                    <strong>{number(completed)} / {number(goal.target)} {goal.unit}</strong>
                    {!locked && <span>Còn {number(remaining)} {goal.unit}</span>}
                  </div>
                  {!locked && <><div className="goal-dates">
                    <p>Hạn {goal.deadline.split('-').reverse().join('/')} · {days ? `còn ${number(days)} ngày` : 'đã hết hạn'}</p>
                    {days > 0 && remaining > 0 && <p>Cần trung bình {number(Math.round(remaining / days * 100) / 100)} {goal.unit}/ngày</p>}
                  </div>
                  <div className="actions goal-actions">
                    <button className="action primary" onClick={() => { setError(''); setAmount(''); setNote(''); setEntryGoal(goal._id); setEntryDate(getPlanningDate()); }}>Ghi nhận</button>
                    <button className="action quiet" onClick={() => {
                      const { _id, entries, target, ...rest } = goal;
                      void entries;
                      setError('');
                      setDraft({ ...rest, target: target.toLocaleString('vi-VN', { useGrouping: false, maximumFractionDigits: 20 }) });
                      setEditing(_id);
                    }}>Sửa</button>
                    <button className="action quiet danger" onClick={() => void remove(goal._id)}>Xóa</button>
                  </div></>}
                  {goal.entries.length > 0 && (
                    <details className="goal-history">
                      <summary>Lịch sử ghi nhận ({number(goal.entries.length)})</summary>
                      {[...goal.entries].reverse().map(entry => (
                        <div className="record" key={entry._id}>
                          <div className="record-body">{entry.date.split('-').reverse().join('/')} · +{number(entry.amount)} {goal.unit}{entry.note && <small>{entry.note}</small>}</div>
                          {!locked && <button className="action quiet danger" onClick={() => void removeEntry(goal._id, entry._id)}>Xóa</button>}
                        </div>
                      ))}
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {draft && (
          <Modal title={editing ? 'Chỉnh sửa mục tiêu' : 'Tạo mục tiêu'} onClose={() => { setDraft(null); setError(''); }} wide>
            <form className="form-grid" onSubmit={save}>
              {error && <p className="status" role="alert">{error}</p>}
              <label className="field">Tên mục tiêu<input className="control" required maxLength={200} value={draft.name} onChange={event => change('name', event.target.value)} /></label>
              <label className="field">Mô tả<textarea className="control" maxLength={2000} value={draft.description} onChange={event => change('description', event.target.value)} /></label>
              <div className="field-pair">
                <label className="field">Danh mục<select className="control" value={draft.category} onChange={event => change('category', event.target.value)}>
                  {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
                <label className="field">Loại<select className="control" value={draft.period} onChange={event => change('period', event.target.value)}>
                  <option value="yearly">Mục tiêu năm</option><option value="monthly">Mục tiêu tháng</option>
                </select></label>
                <label className="field">Bắt đầu<input className="control" type="date" required value={draft.startDate} onChange={event => change('startDate', event.target.value)} /></label>
                <label className="field">Hạn hoàn thành<input className="control" type="date" required min={draft.startDate} value={draft.deadline} onChange={event => change('deadline', event.target.value)} /></label>
                <label className="field">Chỉ tiêu<NumberInput className="control" decimal min={0.000001} max={maxGoalAmount} required value={draft.target} onValueChange={value => change('target', value)} /></label>
                <label className="field">Đơn vị<input className="control" required maxLength={30} value={draft.unit} onChange={event => change('unit', event.target.value)} /></label>
                <label className="field">Ưu tiên<select className="control" value={draft.priority} onChange={event => change('priority', event.target.value)}>
                  <option value="low">Thấp</option><option value="medium">Vừa</option><option value="high">Cao</option>
                </select></label>
                <label className="field">Trạng thái<select className="control" value={draft.status} onChange={event => change('status', event.target.value)}>
                  <option value="active">Đang thực hiện</option><option value="paused">Tạm dừng</option><option value="completed">Hoàn thành</option>
                </select></label>
              </div>
              <button className="action primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mục tiêu'}</button>
            </form>
          </Modal>
        )}
        {entryGoal && (
          <Modal title="Ghi nhận tiến độ" onClose={() => { setEntryGoal(null); setError(''); }}>
            <form className="form-grid" onSubmit={record}>
              {error && <p className="status" role="alert">{error}</p>}
              <label className="field">Số lượng đã thực hiện<NumberInput className="control" decimal min={0.000001} max={maxGoalAmount} required value={amount} onValueChange={setAmount} /></label>
              <label className="field">Ngày<input className="control" type="date" required value={entryDate} onChange={event => setEntryDate(event.target.value)} /></label>
              <label className="field">Ghi chú<input className="control" maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>
              <button className="action primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu ghi nhận'}</button>
            </form>
          </Modal>
        )}
      </main>
    </AppFrame>
  );
}

