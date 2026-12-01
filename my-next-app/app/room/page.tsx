'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import AppFrame from '@/components/layout/AppFrame';
import PageHeading from '@/components/layout/PageHeading';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import { useAuth } from '@/hooks/useAuth';
import { useRoom, type RoomMember, type RoomPayment } from '@/hooks/useRoom';
import api, { getApiErrorMessage } from '@/lib/api';
import { formatMoney, formatNumber, numberInputValue } from '@/lib/numbers';

const roomTabs = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'week', label: 'Lịch tuần' },
  { key: 'fines', label: 'Tiền phạt' },
  { key: 'admin', label: 'Quản trị' },
] as const;
type RoomTab = (typeof roomTabs)[number]['key'];

const taskLabels = { cleaning: 'Dọn dẹp', cooking: 'Nấu cơm' };
const readableDate = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });
const localDate = (date = new Date()) => date.toLocaleDateString('sv-SE');

function useRoomMembers(enabled: boolean) {
  const [members, setMembers] = useState<RoomMember[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api.get<RoomMember[]>('/users', { signal: controller.signal })
      .then(({ data }) => setMembers(data.filter(user => user.role !== 'admin')))
      .catch(error => {
        if (!controller.signal.aborted) toast.error(getApiErrorMessage(error, 'Không thể tải danh sách thành viên.'));
      });
    return () => controller.abort();
  }, [enabled]);
  return members;
}

function TodayTab({ userId, admin }: { userId: string; admin: boolean }) {
  const { overview, fetchOverview, completeTask, completeBedFolding, reportLate } = useRoom();
  const [reportDate, setReportDate] = useState(() => localDate());
  const [member, setMember] = useState('');
  const members = useRoomMembers(admin);

  useEffect(() => { void fetchOverview(); }, [fetchOverview]);
  const chore = overview?.todayChore;
  const assigned = chore?.assignedUserId?._id === userId;
  const bedFoldings = overview?.todayBedFoldings ?? [];
  const deadline = overview?.settings?.deadlineHour;

  return (
    <div className="stack">
      <div className="split-grid">
        <section className="panel stack">
          <h2>Công việc hôm nay</h2>
          {chore ? (
            <>
              <p className="muted text-sm">{assigned ? 'Đến lượt bạn' : (chore.assignedUserId?.name ?? 'Chưa có thành viên')}{deadline !== undefined && ' · Hạn ' + String(deadline).padStart(2, '0') + ':00'}</p>
              <ul className="record-list">
                {chore.tasks.map(task => (
                  <li className="record" key={task.type}>
                    <div className="record-body">
                      <strong>{taskLabels[task.type]}</strong>
                      {task.completed && <small className="success">Đã hoàn thành{task.completedAt ? ' lúc ' + new Date(task.completedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}</small>}
                    </div>
                    {!task.completed && (assigned || admin) && <button className="action quiet" onClick={() => completeTask(chore._id, task.type)}>Hoàn thành</button>}
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="empty">{overview ? 'Chưa có lịch phân công hôm nay.' : 'Đang tải lịch…'}</p>}
        </section>
        <section className="panel stack">
          <h2>Gấp chăn</h2>
          {bedFoldings.length ? (
            <ul className="record-list">
              {bedFoldings.map(item => (
                <li className="record" key={item._id}>
                  <div className="record-body"><strong>{item.assignedUserId?.name ?? 'Thành viên'}</strong><small>{item.completed ? 'Đã gấp' : 'Chưa gấp'}</small></div>
                  {!item.completed && (admin || item.assignedUserId?._id === userId) &&
                    <button className="action quiet" onClick={() => completeBedFolding(item._id)}>Đã gấp</button>}
                </li>
              ))}
            </ul>
          ) : <p className="empty">Chưa có báo cáo dậy muộn.</p>}
          {admin && (
            <form className="form-grid" onSubmit={event => { event.preventDefault(); if (member && reportDate) void reportLate(member, reportDate); }}>
              <div className="field-pair">
                <label className="field">Thành viên
                  <select className="control" value={member} onChange={event => setMember(event.target.value)} required>
                    <option value="">Chọn thành viên</option>
                    {members.map(person => <option key={person._id} value={person._id}>{person.name}</option>)}
                  </select>
                </label>
                <label className="field">Ngày báo cáo
                  <input className="control" type="date" value={reportDate} onChange={event => setReportDate(event.target.value)} required />
                </label>
              </div>
              <button className="action" type="submit" disabled={!member || !reportDate}>Báo cáo dậy muộn</button>
            </form>
          )}
        </section>
      </div>
      {overview && <div className="panel metric"><span>Tổng phạt chưa nộp của phòng</span><strong className="accent">{formatMoney(overview.totalUnpaidFines ?? 0)}</strong></div>}
    </div>
  );
}

function WeekTab({ userId }: { userId: string }) {
  const { weekData, loading, fetchWeek } = useRoom();
  const [weekOffset, setWeekOffset] = useState(0);
  useEffect(() => {
    const monday = new Date();
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7 + weekOffset * 7);
    void fetchWeek(localDate(monday));
  }, [fetchWeek, weekOffset]);

  return (
    <section className="panel stack">
      <div className="room-week-toolbar">
        <h2>{weekData.length ? 'Tuần từ ' + weekData[0].date.split('-').reverse().join('/') : 'Lịch tuần'}</h2>
        <div className="actions">
          <button className="action icon quiet" onClick={() => setWeekOffset(value => value - 1)} aria-label="Tuần trước">‹</button>
          <button className="action quiet" onClick={() => setWeekOffset(0)}>Tuần này</button>
          <button className="action icon quiet" onClick={() => setWeekOffset(value => value + 1)} aria-label="Tuần sau">›</button>
        </div>
      </div>
      {loading ? <p className="empty" role="status">Đang tải lịch tuần…</p> : (
        <ul className="record-list">
          {weekData.map(({ date, chore, bedFoldings }) => (
            <li className="record room-day" key={date}>
              <div className="room-day-date">
                <time className={date === localDate() ? 'accent' : ''} dateTime={date}>{readableDate.format(new Date(date + 'T00:00:00'))}</time>
                {date === localDate() && <small>Hôm nay</small>}
              </div>
              <div className="record-body">
                {chore ? (
                  <>
                    <strong className={chore.assignedUserId?._id === userId ? 'accent' : ''}>{chore.assignedUserId?.name ?? 'Chưa xác định'}</strong>
                    <ul className="room-tags">
                      {chore.tasks.map(task => <li className={task.completed ? 'success' : 'muted'} key={task.type}>{task.completed ? '✓ ' : ''}{taskLabels[task.type]}</li>)}
                    </ul>
                  </>
                ) : <span className="muted text-sm">Chưa có lịch</span>}
                {bedFoldings.map(item => <small key={item._id}>{item.assignedUserId?.name ?? 'Thành viên'} · {item.completed ? 'Đã gấp chăn' : 'Chưa gấp chăn'}</small>)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FinesTab({ admin }: { admin: boolean }) {
  const { myFines, allFines, finesSummary, fetchMyFines, fetchAllFines, createPaymentLink, markFinePaid } = useRoom();
  const [payment, setPayment] = useState<RoomPayment | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { void (admin ? fetchAllFines() : fetchMyFines()); }, [admin, fetchAllFines, fetchMyFines]);
  const fines = admin ? allFines : myFines;
  const total = fines.reduce((sum, item) => sum + (item.paid ? 0 : item.amount), 0);

  async function openPayment(id: string) {
    setPending(id);
    try {
      setPayment(await createPaymentLink(id));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="stack">
      <div className="panel metric"><span>Tổng chưa nộp</span><strong className="accent">{formatMoney(total)}</strong></div>
      {admin && finesSummary.length > 0 && (
        <section className="panel">
          <h2>Theo thành viên</h2>
          <ul className="record-list">
            {finesSummary.map(item => (
              <li className="record" key={item.userId}>
                <div className="record-body"><strong>{item.userName}</strong><small>{formatNumber(item.unpaidCount)} khoản chưa nộp</small></div>
                <strong className="danger">{formatMoney(item.unpaidAmount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel">
        <h2>Danh sách khoản phạt</h2>
        {!fines.length && <p className="empty">Chưa có khoản phạt.</p>}
        <ul className="record-list">
          {fines.map(fine => (
            <li className="record fine-row" key={fine._id}>
              <div className="record-body">
                <strong>{fine.reason}</strong>
                <small>{typeof fine.userId === 'object' && fine.userId ? fine.userId.name + ' · ' : ''}{fine.date}</small>
                {fine.paid && <small>Đã nộp{fine.paidAt ? ' · ' + new Date(fine.paidAt).toLocaleDateString('vi-VN') : ''}</small>}
              </div>
              <strong className={fine.paid ? 'success' : 'danger'}>{formatMoney(fine.amount)}</strong>
              {!fine.paid && (
                <div className="actions">
                  <button className="action" disabled={pending === fine._id} onClick={() => openPayment(fine._id)}>{pending === fine._id ? 'Đang mở…' : 'Thanh toán'}</button>
                  {admin && <button className="action quiet" onClick={() => markFinePaid(fine._id)}>Xác nhận đã thu</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      {payment && (
        <Modal title="Thanh toán tiền phạt" onClose={() => setPayment(null)}>
          <div className="stack">
            <p className="muted">{payment.reason}</p>
            <strong className="accent text-2xl">{formatMoney(payment.amount)}</strong>
            {payment.checkoutUrl && <a className="action primary" href={payment.checkoutUrl} target="_blank" rel="noopener noreferrer">Mở PayOS <span aria-hidden="true">↗</span></a>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function AdminTab() {
  const { settings, fetchSettings, generateSchedule, updateSettings, processOverdueFines } = useRoom();
  const members = useRoomMembers(true);
  const [start, setStart] = useState(() => localDate());
  const [end, setEnd] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return localDate(date);
  });
  const [memberOrder, setMemberOrder] = useState(['', '', '']);
  const [fineSettings, setFineSettings] = useState({ fineAmountPerTask: '10000', fineAmountBedFolding: '5000', deadlineHour: '22' });
  const [payos, setPayos] = useState({ payosClientId: '', payosApiKey: '', payosChecksumKey: '' });

  useEffect(() => { void fetchSettings(); }, [fetchSettings]);
  useEffect(() => {
    if (!settings) return;
    const { fineAmountPerTask, fineAmountBedFolding, deadlineHour } = settings;
    setFineSettings({
      fineAmountPerTask: String(fineAmountPerTask),
      fineAmountBedFolding: String(fineAmountBedFolding),
      deadlineHour: String(deadlineHour),
    });
    if (settings.memberOrder.length) setMemberOrder([0, 1, 2].map(index => {
      const person = settings.memberOrder[index];
      return typeof person === 'string' ? person : person?._id ?? '';
    }));
  }, [settings]);

  async function savePayos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await updateSettings({
      payosClientId: payos.payosClientId.trim() || undefined,
      payosApiKey: payos.payosApiKey.trim() || undefined,
      payosChecksumKey: payos.payosChecksumKey.trim() || undefined,
    });
    if (saved) setPayos({ payosClientId: '', payosApiKey: '', payosChecksumKey: '' });
  }

  return (
    <div className="split-grid room-admin">
      <form className="panel form-grid" onSubmit={event => { event.preventDefault(); void generateSchedule({ startDate: start, endDate: end, memberOrder }); }}>
        <h2>Tạo lịch phân công</h2>
        <div className="field-pair">
          <label className="field">Từ ngày<input className="control" type="date" value={start} onChange={event => setStart(event.target.value)} required /></label>
          <label className="field">Đến ngày<input className="control" type="date" min={start} value={end} onChange={event => setEnd(event.target.value)} required /></label>
        </div>
        {memberOrder.map((id, index) => (
          <label className="field" key={index}>Thành viên thứ {index + 1}
            <select className="control" value={id} required onChange={event => setMemberOrder(current => current.map((memberId, i) => i === index ? event.target.value : memberId))}>
              <option value="">Chọn thành viên</option>
              {members.map(person => <option key={person._id} value={person._id} disabled={person._id !== id && memberOrder.includes(person._id)}>{person.name}</option>)}
            </select>
          </label>
        ))}
        <button className="action primary" type="submit" disabled={memberOrder.some(id => !id) || new Set(memberOrder).size !== 3}>Tạo lịch</button>
      </form>
      <div className="stack">
        <form className="panel form-grid" onSubmit={event => {
          event.preventDefault();
          void updateSettings({
            fineAmountPerTask: numberInputValue(fineSettings.fineAmountPerTask),
            fineAmountBedFolding: numberInputValue(fineSettings.fineAmountBedFolding),
            deadlineHour: numberInputValue(fineSettings.deadlineHour),
          });
        }}>
          <h2>Cài đặt phạt</h2>
          <label className="field">Phạt công việc (₫)<NumberInput className="control" value={fineSettings.fineAmountPerTask} onValueChange={value => setFineSettings({ ...fineSettings, fineAmountPerTask: value })} required /></label>
          <label className="field">Phạt gấp chăn (₫)<NumberInput className="control" value={fineSettings.fineAmountBedFolding} onValueChange={value => setFineSettings({ ...fineSettings, fineAmountBedFolding: value })} required /></label>
          <label className="field">Giờ hết hạn<NumberInput className="control" max={23} value={fineSettings.deadlineHour} onValueChange={value => setFineSettings({ ...fineSettings, deadlineHour: value })} required /></label>
          <button className="action" type="submit">Lưu cài đặt</button>
        </form>
      </div>
      <form className="panel form-grid" onSubmit={savePayos}>
        <h2>Cấu hình PayOS</h2>
        <p className="muted text-sm">{settings?.payosConfigured ? 'Đã cấu hình. Chỉ nhập các trường cần cập nhật.' : 'Nhập thông tin xác thực từ PayOS.'}</p>
        <label className="field">Client ID<input className="control" value={payos.payosClientId} onChange={event => setPayos({ ...payos, payosClientId: event.target.value })} /></label>
        <label className="field">API Key<input className="control" type="password" value={payos.payosApiKey} onChange={event => setPayos({ ...payos, payosApiKey: event.target.value })} /></label>
        <label className="field">Checksum Key<input className="control" type="password" value={payos.payosChecksumKey} onChange={event => setPayos({ ...payos, payosChecksumKey: event.target.value })} /></label>
        <button className="action" type="submit" disabled={!Object.values(payos).some(value => value.trim())}>Lưu PayOS</button>
      </form>
      <section className="panel stack">
        <h2>Xử lý phạt</h2>
        <p className="muted text-sm">Tạo khoản phạt cho công việc chưa hoàn thành hôm qua.</p>
        <button className="action danger" onClick={() => processOverdueFines()}>Xử lý khoản phạt</button>
      </section>
    </div>
  );
}

function RoomContent() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [active, setActive] = useState<RoomTab>('today');
  const admin = user?.role === 'admin';

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [user, loading, router]);

  useEffect(() => {
    const tab = searchParams?.get('tab');
    const match = roomTabs.find(item => item.key === tab);
    if (match) setActive(match.key);
  }, [searchParams]);

  if (!user || loading) return <p className="loading-state" role="status">Đang tải thông tin phòng…</p>;
  const tab = active === 'admin' && !admin ? 'today' : active;

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace narrow">
        <PageHeading title="Phòng trọ" description="Lịch phân công, công việc và các khoản phạt." />
        <div className="segmented room-tabs" aria-label="Mục quản lý phòng">
          {roomTabs.filter(item => item.key !== 'admin' || admin).map(item =>
            <button key={item.key} aria-pressed={tab === item.key} onClick={() => setActive(item.key)}>{item.label}</button>
          )}
        </div>
        {tab === 'today' && <TodayTab userId={user.id} admin={admin} />}
        {tab === 'week' && <WeekTab userId={user.id} />}
        {tab === 'fines' && <FinesTab admin={admin} />}
        {tab === 'admin' && <AdminTab />}
      </main>
    </AppFrame>
  );
}

export default function RoomPage() {
  return <Suspense fallback={<p className="loading-state" role="status">Đang tải thông tin phòng…</p>}><RoomContent /></Suspense>;
}
