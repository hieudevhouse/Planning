import axios, { isAxiosError } from 'axios';
import { clearSession, getAccessToken, type SessionUser } from './session';
import type { AppGroup, Certificate, DailyReminders, DayNote, Goal, ScheduleResult, Task, TaskGroup, TaskGroupDraftItem } from './types';

export interface ApiTask extends Task {
  _id: string;
  date: string;
}

const api = axios.create({ baseURL: '/api' });
const googleSessionPath = '/auth/google/session';
const workspaceCacheTime = 30_000;

function workspaceRead<T>(path: string) {
  let cached: { token: string; expiresAt: number; request: Promise<T> } | undefined;

  function get() {
    const token = getAccessToken();
    if (!token) {
      cached = undefined;
      return Promise.reject<T>(new Error('Phiên đăng nhập không còn hiệu lực.'));
    }
    if (cached?.token === token && Date.now() < cached.expiresAt) return cached.request;

    const request = api.get<T>(path).then(({ data }) => data);
    const entry = { token, expiresAt: Infinity, request };
    cached = entry;
    void request.then(
      () => { entry.expiresAt = Date.now() + workspaceCacheTime; },
      () => { if (cached === entry) cached = undefined; },
    );
    return request;
  }

  return {
    get,
    invalidate() { cached = undefined; },
  };
}

export const goalsRead = workspaceRead<Goal[]>('/goals');
export const appGroupsRead = workspaceRead<AppGroup[]>('/dashboard');
export const remindersRead = workspaceRead<DailyReminders>('/statistics/reminders');
export const reminderChangeEvent = 'planning:reminders-changed';

api.interceptors.request.use((config) => {
  if (config.url === googleSessionPath || config.url?.startsWith('/auth/passkey/login/')) return config;

  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    const { url, method } = response.config;
    if (method && method !== 'get') {
      if (url === '/goals' || url?.startsWith('/goals/')) goalsRead.invalidate();
      if (url?.startsWith('/dashboard/')) appGroupsRead.invalidate();
      if (url === '/tasks' || (url?.startsWith('/tasks/') && (url !== '/tasks/groups/today' || response.data?.applied)) || url === '/statistics/check-in') {
        remindersRead.invalidate();
        window.dispatchEvent(new Event(reminderChangeEvent));
      }
    }
    return response;
  },
  (error) => {
    if (isAxiosError(error) && error.response?.status === 401) {
      const token = getAccessToken();
      if (token && error.config?.headers.get('Authorization') === `Bearer ${token}`) {
        goalsRead.invalidate();
        appGroupsRead.invalidate();
        remindersRead.invalidate();
        clearSession();
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError<{ message?: string | string[] }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string' && message) return message;
    if (Array.isArray(message) && message.length) return message.join(', ');
  }
  return fallback;
}

// Task API
export const taskApi = {
  today: async (signal?: AbortSignal) => (
    await api.post<{ tasks: ApiTask[]; applied?: string }>('/tasks/groups/today', {}, { signal })
  ).data,
  setDefaultGroup: async (id: string | null) => (
    await api.post<TaskGroup[]>('/tasks/groups/' + (id ?? 'none') + '/default')
  ).data,
  // Tạo task mới
  create: async (data: {
    name: string;
    date: string;
    start: number;
    duration: number;
    priority: 'low' | 'medium' | 'high';
    note?: string;
    group?: string;
  }) => {
    const response = await api.post<ApiTask>('/tasks', data);
    return response.data;
  },

  // Lấy tất cả tasks (có filter)
  getAll: async (params?: {
    date?: string;
    startDate?: string;
    endDate?: string;
    completed?: boolean;
    priority?: string;
  }, signal?: AbortSignal) => {
    const response = await api.get<ApiTask[]>('/tasks', { params, signal });
    return response.data;
  },

  // Lấy tasks theo tháng (cho calendar)
  getByMonth: async (year: number, month: number, signal?: AbortSignal) => {
    const response = await api.get<Record<string, ApiTask[]>>(`/tasks/month/${year}/${month}`, { signal });
    return response.data;
  },

  getYear: async (year: number, signal?: AbortSignal) => (
    await api.get<{ month: number; total: number; completed: number }[]>(`/tasks/year/${year}`, { signal })
  ).data,

  // Lấy chi tiết task
  getOne: async (id: string) => {
    const response = await api.get<ApiTask>(`/tasks/${id}`);
    return response.data;
  },

  // Cập nhật task
  update: async (id: string, data: {
    name?: string;
    date?: string;
    start?: number;
    duration?: number;
    priority?: 'low' | 'medium' | 'high';
    note?: string;
    group?: string;
    completed?: boolean;
  }) => {
    const response = await api.patch<ApiTask>(`/tasks/${id}`, data);
    return response.data;
  },

  // Toggle hoàn thành
  toggleComplete: async (id: string) => {
    const response = await api.patch<ApiTask>(`/tasks/${id}/toggle-complete`);
    return response.data;
  },

  // Xóa task
  delete: async (id: string) => {
    await api.delete(`/tasks/${id}`);
  },

  listGroups: async (signal?: AbortSignal) => (await api.get<TaskGroup[]>('/tasks/groups', { signal })).data,

  saveGroup: async (data: { name: string; tasks: TaskGroupDraftItem[] }, id?: string) => (
    id ? (await api.patch<TaskGroup>('/tasks/groups/' + id, data)).data
       : (await api.post<TaskGroup>('/tasks/groups', data)).data
  ),

  applyGroup: async (id: string, date: string) => (
    await api.post<ScheduleResult>('/tasks/groups/' + id + '/apply', { date })
  ).data,

  copyTasks: async (sourceDate: string, date: string, taskIds: string[]) => (
    await api.post<ScheduleResult>('/tasks/copy', { sourceDate, date, taskIds })
  ).data,

  // Xóa tất cả tasks đã hoàn thành
  deleteCompleted: async () => {
    const response = await api.delete('/tasks/completed/all');
    return response.data;
  },

  // Lấy thống kê
  getStatistics: async (date?: string) => {
    const response = await api.get('/tasks/statistics', {
      params: date ? { date } : {},
    });
    return response.data;
  },
};

// Auth API
export const authApi = {
  completeGoogleSession: async (flow?: string) => {
    const response = await api.post<{ access_token: string; user: SessionUser }>(googleSessionPath, { flow });
    return response.data;
  },
};

export const dayNotesApi = {
  get: async (date: string, signal?: AbortSignal) => (
    await api.get<DayNote>('/day-notes/' + date, { signal })
  ).data,
  save: async (date: string, draft: Pick<DayNote, 'title' | 'body' | 'version'>) => (
    await api.put<DayNote>('/day-notes/' + date, draft)
  ).data,
};

export default api;
export const statisticsApi = {
  getCertificates: async (signal?: AbortSignal) => (
    await api.get<Certificate[]>('/statistics/certificates', { signal })
  ).data,
  // Lấy thống kê tổng quan
  getUserStats: async (signal?: AbortSignal) => {
    const response = await api.get('/statistics/user-stats', { signal });
    return response.data;
  },

  // Lấy thông tin streaks
  getStreaks: async () => {
    const response = await api.get('/statistics/streaks');
    return response.data;
  },

  // Điểm danh
  checkIn: async () => {
    const response = await api.post('/statistics/check-in');
    return response.data;
  },

  // Lấy lịch sử điểm danh
  getCheckInHistory: async (startDate?: string, endDate?: string) => {
    const response = await api.get('/statistics/check-in-history', { params: { startDate, endDate } });
    return response.data;
  },
};
