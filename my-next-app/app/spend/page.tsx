'use client';

import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import AppFrame from '@/components/layout/AppFrame';
import PageHeading from '@/components/layout/PageHeading';
import PeriodPicker from '@/components/layout/PeriodPicker';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import { useAuth } from '@/hooks/useAuth';
import { usePlanningDate } from '@/hooks/usePlanningDate';
import api, { getApiErrorMessage } from '@/lib/api';
import { formatMoney, formatNumber, numberInputValue } from '@/lib/numbers';
import { formatPlanningPeriod, getPlanningDate, planningDateKey, splitPlanningDate, type PlanningPeriod } from '@/lib/planning-date';

interface Expense {
  _id: string;
  amount: number;
  description: string;
  category: string;
  date: string;
  type: 'expense';
}

const categories = ['Ăn uống', 'Di chuyển', 'Giải trí', 'Mua sắm', 'Hóa đơn', 'Sức khỏe', 'Học tập', 'Khác'];
const shortDate = (date: string) => date.split('-').reverse().join('/');
const pageSize = 10;

function ExpenseChart({ period, date, expenses, onOpen }: {
  period: 'month' | 'year';
  date: string;
  expenses: Expense[];
  onOpen: (date: string, period: PlanningPeriod) => void;
}) {
  const { year, month } = splitPlanningDate(date);
  const yearly = period === 'year';
  const count = yearly ? 12 : new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    const day = getPlanningDate(new Date(expense.date));
    const key = yearly ? day.slice(0, 7) : day;
    totals.set(key, (totals.get(key) ?? 0) + expense.amount);
  }
  const largest = Math.max(1, ...totals.values());

  return (
    <section className="panel expense-chart">
      <div className="section-heading">
        <h2>{yearly ? 'Chi theo tháng' : 'Chi theo ngày'}</h2>
        <small className="muted">Chọn một cột để xem chi tiết</small>
      </div>
      <div className="expense-chart-scroll">
        <div className="expense-chart-grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(${yearly ? 31 : 26}px, 1fr))` }}>
          {Array.from({ length: count }, (_, index) => {
            const number = index + 1;
            const target = yearly ? planningDateKey(year, number) : planningDateKey(year, month, number);
            const value = totals.get(yearly ? target.slice(0, 7) : target) ?? 0;
            const label = yearly ? `Tháng ${number}` : `Ngày ${number}/${month}`;
            return (
              <button className="expense-column" type="button" key={target}
                aria-label={label + ', ' + formatMoney(value)} title={label + ' · ' + formatMoney(value)}
                onClick={() => onOpen(target, yearly ? 'month' : 'day')}>
                <span className="expense-bar-track" aria-hidden="true">
                  <span className="expense-bar-fill" style={{ '--expense-height': (value / largest * 100) + '%' } as CSSProperties} />
                </span>
                <span aria-hidden="true">{yearly ? 'T' + number : number}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function SpendPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const today = usePlanningDate();
  const [period, setPeriod] = useState<PlanningPeriod>('day');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const date = selectedDate ?? today;
  const queryDate = period === 'day' ? date : period === 'month' ? date.slice(0, 7) + '-01' : date.slice(0, 4) + '-01-01';
  const [revision, setRevision] = useState(0);
  const key = `${period}/${queryDate}/${revision}`;
  const [loaded, setLoaded] = useState<{ key: string; records?: Expense[]; error?: string } | null>(null);
  const current = loaded?.key === key ? loaded : null;
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [expenseDate, setExpenseDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.get<Expense[]>('/transactions', { params: { type: 'expense', viewMode: period, selectedDate: queryDate }, signal })
      .then(({ data }) => {
        if (!signal.aborted) setLoaded({ key, records: data.filter(item => item.type === 'expense') });
      }).catch(error => {
        if (!signal.aborted) setLoaded({ key, error: getApiErrorMessage(error, 'Không thể tải chi tiêu.') });
      });
    return () => controller.abort();
  }, [user, queryDate, period, key]);

  if (authLoading || !user) return <p className="loading-state" role="status">Đang mở chi tiêu…</p>;

  const records = current?.records ?? [];
  let total = 0;
  const categoryTotals = new Map<string, number>();
  for (const record of records) {
    total += record.amount;
    categoryTotals.set(record.category, (categoryTotals.get(record.category) ?? 0) + record.amount);
  }
  const byCategory = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1]);
  const totalPages = Math.ceil(records.length / pageSize);
  const visiblePage = Math.max(1, Math.min(page, totalPages));
  const visible = records.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);

  function selectPeriod(nextDate: string | null, nextPeriod: PlanningPeriod) {
    setSelectedDate(nextDate === today ? null : nextDate);
    setPeriod(nextPeriod);
    setPage(1);
    setError('');
  }

  function openExpenseForm() {
    setAmount('');
    setDescription('');
    setCategory(categories[0]);
    setExpenseDate(period === 'day' ? date : today);
    setFormError('');
    setEditing(true);
  }

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = numberInputValue(amount);
    if (saving) return;
    if (!Number.isSafeInteger(value) || value <= 0) return setFormError('Nhập số tiền nguyên lớn hơn 0.');
    setSaving(true);
    setFormError('');
    try {
      await api.post('/transactions', {
        amount: value, description: description.trim() || category, category,
        date: new Date(expenseDate + 'T00:00:00+07:00').toISOString(), type: 'expense',
      });
      setEditing(false);
      selectPeriod(expenseDate, period);
      setRevision(version => version + 1);
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Không thể ghi khoản chi.'));
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpense(expense: Expense) {
    if (deleting || !confirm('Xóa khoản chi này?')) return;
    setDeleting(expense._id);
    setError('');
    try {
      await api.delete('/transactions/' + expense._id);
      setRevision(version => version + 1);
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể xóa khoản chi.'));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace stack">
        <PageHeading title="Chi tiêu" description="Xem bạn đã chi gì và tổng hợp theo ngày, tháng hoặc năm." actions={
          <div className="actions">
            <button className="action quiet" onClick={() => selectPeriod(null, 'day')}>Hôm nay</button>
            <button className="action primary" onClick={openExpenseForm}><i className="fa-solid fa-plus" aria-hidden="true" /> Thêm khoản chi</button>
          </div>
        } />
        <PeriodPicker date={date} period={period} onDateChange={value => selectPeriod(value, period)}
          onPeriodChange={value => selectPeriod(date, value)} />
        {error && <p className="status" role="alert">{error}</p>}
        {!current ? <p className="panel empty" role="status">Đang tải chi tiêu…</p> : current.error ? (
          <p className="status" role="alert">{current.error} <button className="text-link" onClick={() => setRevision(version => version + 1)}>Thử lại</button></p>
        ) : (
          <>
            <section className="panel expense-summary" aria-label="Tổng quan chi tiêu">
              <div className="expense-total">
                <p>{period === 'day' && date === today ? 'Tổng chi hôm nay' : 'Tổng chi'} · {formatPlanningPeriod(date, period)}</p>
                <strong>{formatMoney(total)}</strong>
              </div>
              <dl className="expense-summary-stats">
                <div><dt>Số khoản chi</dt><dd>{formatNumber(records.length)}</dd></div>
                <div><dt>Chi nhiều nhất</dt><dd>{byCategory[0]?.[0] ?? '—'}</dd></div>
              </dl>
            </section>
            {period !== 'day' && records.length > 0 && <ExpenseChart period={period} date={date} expenses={records} onOpen={selectPeriod} />}
            <div className="expense-columns">
              <section className="panel" aria-labelledby="expense-list-title">
                <div className="section-heading"><h2 id="expense-list-title">{period === 'day' && date === today ? 'Đã chi hôm nay' : 'Danh sách khoản chi'}</h2></div>
                {!records.length ? <p className="empty">Chưa có khoản chi trong kỳ này.</p> : (
                  <ul className="record-list">
                    {visible.map(expense => (
                      <li className="record expense-record" key={expense._id}>
                        <span className="expense-item-icon" aria-hidden="true"><i className="fa-solid fa-receipt" /></span>
                        <div className="record-body">
                          <strong>{expense.description}</strong>
                          <small>{expense.category}{period !== 'day' && ' · ' + shortDate(getPlanningDate(new Date(expense.date)))}</small>
                        </div>
                        <strong className="amount">{formatMoney(expense.amount)}</strong>
                        <button className="action icon quiet danger" type="button" aria-label={'Xóa ' + expense.description}
                          disabled={deleting !== null} onClick={() => void deleteExpense(expense)}>
                          <i className="fa-regular fa-trash-can" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {totalPages > 1 && (
                  <nav className="pagination" aria-label="Trang khoản chi">
                    <button className="action icon quiet" onClick={() => setPage(visiblePage - 1)} disabled={visiblePage === 1} aria-label="Trang trước">‹</button>
                    <span className="muted">{visiblePage} / {totalPages}</span>
                    <button className="action icon quiet" onClick={() => setPage(visiblePage + 1)} disabled={visiblePage === totalPages} aria-label="Trang sau">›</button>
                  </nav>
                )}
              </section>
              {byCategory.length > 0 && (
                <section className="panel">
                  <div className="section-heading"><h2>Chi theo danh mục</h2></div>
                  <ul className="category-list">
                    {byCategory.map(([name, value]) => {
                      const share = total ? value / total * 100 : 0;
                      return (
                        <li key={name}>
                          <div className="category-label">
                            <div className="record-body"><strong>{name}</strong><small>{Math.round(share)}% tổng chi</small></div>
                            <strong>{formatMoney(value)}</strong>
                          </div>
                          <div className="category-bar expense-category" aria-hidden="true">
                            <span style={{ width: share + '%' }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          </>
        )}
      </main>
      {editing && (
        <Modal title="Thêm khoản chi" onClose={() => { if (!saving) setEditing(false); }}>
          <form className="form-grid" onSubmit={saveExpense}>
            {formError && <p className="status" role="alert">{formError}</p>}
            <div className="field-pair">
              <label className="field">Số tiền (₫)<NumberInput className="control" min={1} required
                value={amount} onValueChange={setAmount} placeholder="100.000" /></label>
              <label className="field">Ngày chi<input className="control" type="date" min="1900-01-01" max="2100-12-31" required
                value={expenseDate} onChange={event => setExpenseDate(event.target.value)} /></label>
            </div>
            <label className="field">Danh mục<select className="control" value={category} onChange={event => setCategory(event.target.value)}>
              {categories.map(item => <option key={item}>{item}</option>)}
            </select></label>
            <label className="field">Nội dung<input className="control" value={description} onChange={event => setDescription(event.target.value)}
              placeholder="Ví dụ: Bữa trưa" /></label>
            <button className="action primary" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu khoản chi'}</button>
          </form>
        </Modal>
      )}
    </AppFrame>
  );
}

