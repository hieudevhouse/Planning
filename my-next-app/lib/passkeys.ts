import {
  browserSupportsWebAuthn, startAuthentication, startRegistration,
  type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import api, { getApiErrorMessage } from './api';
import type { SessionUser } from './session';

export interface SavedPasskey {
  _id: string;
  name: string;
  createdAt: string;
  lastUsedAt?: string;
}

export function passkeySupportError() {
  if (!window.isSecureContext) return 'Hãy mở Planning qua HTTPS để dùng khóa đăng nhập.';
  if (!browserSupportsWebAuthn()) return 'Trình duyệt này chưa hỗ trợ khóa đăng nhập.';
  return '';
}

export function passkeyError(error: unknown) {
  if (error instanceof Error) {
    switch (error.name) {
      case 'AbortError':
      case 'NotAllowedError':
        return 'Bạn đã hủy, hết thời gian hoặc thiết bị không có khóa phù hợp.';
      case 'InvalidStateError':
        return 'Khóa này đã được đăng ký. Hãy chọn khóa khác.';
      case 'ConstraintError':
      case 'NotSupportedError':
        return 'Thiết bị chưa hỗ trợ khóa đăng nhập này. Hãy kiểm tra cài đặt khóa màn hình.';
      case 'SecurityError':
        return 'Hãy mở Planning trên đúng tên miền đã đăng ký.';
    }
  }
  return getApiErrorMessage(error, 'Không thể xác thực khóa đăng nhập. Vui lòng thử lại.');
}

const path = '/auth/passkey';

export const passkeys = {
  async login() {
    const { data } = await api.post<PublicKeyCredentialRequestOptionsJSON>(path + '/login/options');
    const assertion = await startAuthentication({ optionsJSON: data });
    return (await api.post<{ access_token: string; user: SessionUser }>(path + '/login/verify', assertion)).data;
  },
  async register(name: string) {
    const { data } = await api.post<PublicKeyCredentialCreationOptionsJSON>(path + '/register/options', { name });
    const credential = await startRegistration({ optionsJSON: data });
    return (await api.post<SavedPasskey>(path + '/register/verify', credential)).data;
  },
  async list(signal: AbortSignal) {
    return (await api.get<SavedPasskey[]>(path, { signal })).data;
  },
  async remove(id: string) {
    await api.delete(path + '/' + id);
  },
};
