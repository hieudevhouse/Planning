'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthFrame from '@/components/layout/AuthFrame';
import { authApi, getApiErrorMessage } from '@/lib/api';
import { saveSession } from '@/lib/session';

const messages: Record<string, string> = {
  unavailable: 'Đăng nhập Google chưa được cấu hình.',
  cancelled: 'Bạn đã hủy đăng nhập Google.',
  expired: 'Phiên đăng nhập đã hết hạn. Vui lòng thử lại.',
  blocked: 'Tài khoản này đã bị khóa hoặc chưa được kích hoạt.',
  conflict: 'Không thể tự động liên kết email này với hồ sơ cũ. Vui lòng liên hệ quản trị viên.',
  failed: 'Không thể xác minh tài khoản Google. Vui lòng thử lại.',
};

export default function Login() {
  const router = useRouter();
  const [finishing, setFinishing] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const result = query.get('google');
    if (!result) return;
    window.history.replaceState(null, '', '/login');

    if (result !== 'ready') {
      setMessage(Object.hasOwn(messages, result) ? messages[result] : messages.failed);
      return;
    }

    setFinishing(true);
    authApi.completeGoogleSession(query.get('flow') ?? undefined)
      .then(({ access_token, user }) => {
        saveSession(access_token, user);
        router.replace('/day');
      })
      .catch(error => {
        setMessage(getApiErrorMessage(error, 'Không thể hoàn tất đăng nhập Google.'));
        setFinishing(false);
      });
  }, [router]);

  return (
    <AuthFrame title="Đăng nhập" description="Dùng tài khoản Google để truy cập Planning.">
      <form className="form-grid" method="get" action="/api/auth/google">
        {message && <p className="status" role="alert">{message}</p>}
        <button className="action full" type="submit" disabled={finishing}>
          <svg className="google-mark" aria-hidden="true" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.87h5.38a4.6 4.6 0 0 1-2 3.02v2.52h3.24c1.9-1.75 2.98-4.32 2.98-7.36z" />
            <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.41l-3.24-2.52c-.9.6-2.05.95-3.38.95-2.6 0-4.8-1.76-5.59-4.13H3.06v2.6A10 10 0 0 0 12 22z" />
            <path fill="#FBBC05" d="M6.41 13.89a6 6 0 0 1 0-3.78v-2.6H3.06a10.01 10.01 0 0 0 0 8.98l3.35-2.6z" />
            <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.51 3.82 1.5l2.87-2.87C16.96 2.99 14.7 2 12 2a10 10 0 0 0-8.94 5.51l3.35 2.6C7.2 7.74 9.4 5.98 12 5.98z" />
          </svg>
          {finishing ? 'Đang đăng nhập…' : 'Tiếp tục với Google'}
        </button>
      </form>
    </AuthFrame>
  );
}
