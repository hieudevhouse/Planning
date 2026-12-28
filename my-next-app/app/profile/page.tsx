'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import AppFrame from '@/components/layout/AppFrame';
import PageHeading from '@/components/layout/PageHeading';
import Achievements from '@/components/profile/Achievements';
import PasskeySettings from '@/components/profile/PasskeySettings';
import { useAuth } from '@/hooks/useAuth';
import { useStatistics } from '@/hooks/useStatistics';
import api, { getApiErrorMessage } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';

interface Profile {
  _id: string;
  email: string;
  name: string;
  description?: string;
  role: string;
  status: string;
}

export default function ProfilePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { stats, loading: statsLoading, checkInLoading, hasCheckedInToday, checkIn } = useStatistics(Boolean(user));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    api.get<Profile>('/users/' + userId, { signal: controller.signal })
      .then(({ data }) => {
        setProfile(data);
        setForm({ name: data.name, description: data.description ?? '' });
      })
      .catch(error => { if (!controller.signal.aborted) setError(getApiErrorMessage(error, 'Không thể tải hồ sơ.')); });
    return () => controller.abort();
  }, [userId]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await api.patch<Profile>('/users/' + userId, { ...form, name: form.name.trim() });
      setProfile(data);
      setEditing(false);
      toast.success('Đã cập nhật hồ sơ.');
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể cập nhật hồ sơ.'));
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || !user) return <p className="loading-state" role="status">Đang tải hồ sơ…</p>;

  const displayName = profile?.name || user.name || user.email;
  const metrics = [
    { label: 'Việc hoàn thành', value: formatNumber(stats?.completedTasks ?? 0), icon: 'fa-circle-check' },
    { label: 'Chuỗi ngày làm việc', value: formatNumber(stats?.taskStreak.current ?? 0) + ' ngày', icon: 'fa-fire' },
    { label: 'Thời gian tập trung', value: formatNumber(stats?.totalFocusHours ?? 0) + ' giờ', icon: 'fa-hourglass-half' },
    { label: 'Ngày hoàn thành hết việc', value: formatNumber(stats?.goalsAchieved ?? 0), icon: 'fa-bullseye' },
  ];

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace stack">
        <PageHeading title="Hồ sơ" description="Thông tin tài khoản và tiến độ cá nhân." />
        {error && <p className="status" role="alert">{error}</p>}
        <Achievements key={user.id} recipient={displayName} />
        <div className="profile-grid">
          <section className="panel profile-card">
            <div className="profile-identity">
              <span className="avatar" aria-hidden="true">{displayName.charAt(0).toUpperCase()}</span>
              <div>
                <h2>{displayName}</h2>
                <p className="muted">{profile?.email || user.email}</p>
              </div>
            </div>
            {editing ? (
              <form className="form-grid" onSubmit={saveProfile}>
                <label className="field">Họ và tên<input className="control" required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
                <label className="field">Giới thiệu<textarea className="control" rows={3} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
                <div className="actions">
                  <button className="action primary" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>
                  <button className="action quiet" type="button" onClick={() => {
                    if (profile) setForm({ name: profile.name, description: profile.description ?? '' });
                    setEditing(false);
                  }}>Hủy</button>
                </div>
              </form>
            ) : (
              <div className="stack">
                {profile?.description && <p className="muted break-words">{profile.description}</p>}
                {profile?.role === 'admin' && <p className="accent text-sm">Quản trị viên</p>}
                <div className="actions">
                  <button className="action" disabled={!profile} onClick={() => setEditing(true)}>Sửa hồ sơ</button>
                </div>
              </div>
            )}
          </section>
          <section className="panel stack profile-check-in" id="diem-danh" aria-labelledby="check-in-title" tabIndex={-1}>
            <div className="section-heading"><h2 id="check-in-title">Điểm danh</h2>{hasCheckedInToday && <span className="tag tag-success">Đã điểm danh</span>}</div>
            <dl className="detail-list">
              <div><dt>Chuỗi hiện tại</dt><dd>{stats ? formatNumber(stats.checkInStreak.current) + ' ngày' : '—'}</dd></div>
              <div><dt>Kỷ lục</dt><dd>{stats ? formatNumber(stats.checkInStreak.longest) + ' ngày' : '—'}</dd></div>
            </dl>
            <button className={hasCheckedInToday ? 'action' : 'action primary'} disabled={checkInLoading || hasCheckedInToday}
              onClick={() => { void checkIn().catch(() => {}); }}>
              {hasCheckedInToday ? 'Đã điểm danh hôm nay' : checkInLoading ? 'Đang điểm danh…' : 'Điểm danh hôm nay'}
            </button>
          </section>
        </div>
        <PasskeySettings key={user.id} />
        <div className="metric-grid" aria-label="Thống kê cá nhân">
          {metrics.map(({ label, value, icon }) => (
            <div className="panel metric" key={label}>
              <span className="metric-icon"><i className={'fa-solid ' + icon} aria-hidden="true" /></span>
              <div><span>{label}</span><strong>{statsLoading ? '—' : value}</strong></div>
            </div>
          ))}
        </div>
      </main>
    </AppFrame>
  );
}
