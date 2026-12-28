'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import PasskeyIcon from '@/components/ui/PasskeyIcon';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { passkeys, passkeyError, passkeySupportError, type SavedPasskey } from '@/lib/passkeys';
import { getApiErrorMessage } from '@/lib/api';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export default function PasskeySettings() {
  const [keys, setKeys] = useState<SavedPasskey[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [reauth, setReauth] = useState(false);
  const [supportError, setSupportError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setSupportError(passkeySupportError());
    if (window.location.hash === '#bao-mat') document.getElementById('bao-mat')?.scrollIntoView();
    const controller = new AbortController();
    passkeys.list(controller.signal)
      .then(setKeys)
      .catch(error => {
        if (!controller.signal.aborted) setError(getApiErrorMessage(error, 'Không tải được danh sách khóa.'));
      });
    return () => controller.abort();
  }, [attempt]);

  function failed(error: unknown) {
    setReauth(isAxiosError(error) && error.response?.data?.code === 'REAUTH_REQUIRED');
    setError(passkeyError(error));
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('register');
    setError('');
    try {
      const key = await passkeys.register(name.trim() || 'Khóa ' + dateFormat.format(new Date()));
      setKeys(previous => [key, ...(previous ?? [])]);
      setName('');
      toast.success('Đã thêm khóa đăng nhập.');
    } catch (error) {
      failed(error);
    } finally {
      setBusy('');
    }
  }

  async function remove(key: SavedPasskey) {
    if (!window.confirm('Thu hồi “' + key.name + '”? Bạn vẫn có thể đăng nhập bằng Google.')) return;
    setBusy(key._id);
    setError('');
    try {
      await passkeys.remove(key._id);
      setKeys(previous => previous?.filter(item => item._id !== key._id) ?? []);
      toast.success('Đã thu hồi khóa trên Planning.');
    } catch (error) {
      failed(error);
    } finally {
      setBusy('');
    }
  }

  return (
    <section id="bao-mat" className="panel stack" aria-labelledby="security-title">
      <div>
        <h2 id="security-title">Bảo mật</h2>
        <p className="muted text-sm">Đăng nhập cá nhân hóa bằng PIN, vân tay hoặc Face ID. Planning không lưu mã mở khóa hay dữ liệu sinh trắc học.</p>
      </div>
      {error && <p className="status" role="alert">{error}</p>}
      {reauth && <div><Link href="/login?return=profile" className="action primary">Đăng nhập lại</Link></div>}
      {!keys && (error
        ? <div><button className="action" onClick={() => { setError(''); setAttempt(attempt + 1); }}>Thử lại</button></div>
        : <p className="muted" role="status">Đang tải danh sách khóa…</p>)}
      {keys && (keys.length ? (
        <ul className="record-list" aria-label="Khóa đăng nhập">
          {keys.map(key => (
            <li className="record" key={key._id}>
              <i className="fa-solid fa-key accent" aria-hidden="true" />
              <div className="record-body">
                <strong>{key.name}</strong>
                <small>Đã thêm {dateFormat.format(new Date(key.createdAt))}<br />{key.lastUsedAt
                  ? 'Dùng lần cuối ' + dateFormat.format(new Date(key.lastUsedAt)) : 'Chưa sử dụng'}</small>
              </div>
              <button className="action danger" aria-label={'Thu hồi ' + key.name}
                disabled={!!busy || reauth} onClick={() => remove(key)}>
                {busy === key._id ? 'Đang thu hồi…' : 'Thu hồi'}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="muted text-sm">Bạn chưa thêm khóa đăng nhập.</p>)}
      {supportError ? <p className="muted">{supportError}</p> : (
        <form className="passkey-form" onSubmit={register}>
          <label className="field">Tên khóa (tùy chọn)
            <input className="control" value={name} onChange={event => setName(event.target.value)}
              maxLength={60} placeholder="Laptop cá nhân" disabled={!!busy || reauth} />
          </label>
          <button className="action primary" type="submit" disabled={!keys || !!busy || reauth}>
            <PasskeyIcon />
            {busy === 'register' ? 'Đang xác thực…' : 'Thêm khóa đăng nhập'}
          </button>
        </form>
      )}
    </section>
  );
}
