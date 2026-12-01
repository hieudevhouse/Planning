import { useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import api, { getApiErrorMessage } from '@/lib/api';

type TaskType = 'cleaning' | 'cooking';

export interface RoomMember {
  _id: string;
  name: string;
  role?: string;
}

interface Chore {
  _id: string;
  assignedUserId: RoomMember | null;
  tasks: { type: TaskType; completed: boolean; completedAt: string | null }[];
}

interface BedFolding {
  _id: string;
  assignedUserId: RoomMember | null;
  completed: boolean;
}

interface RoomSettings {
  fineAmountPerTask: number;
  fineAmountBedFolding: number;
  deadlineHour: number;
  memberOrder: (RoomMember | string)[];
  payosConfigured: boolean;
}

type RoomSettingsUpdate = Partial<Pick<RoomSettings, 'fineAmountPerTask' | 'fineAmountBedFolding' | 'deadlineHour'>> & {
  payosClientId?: string;
  payosApiKey?: string;
  payosChecksumKey?: string;
};

interface RoomOverview {
  todayChore: Chore | null;
  todayBedFoldings: BedFolding[];
  totalUnpaidFines: number;
  settings: Pick<RoomSettings, 'deadlineHour'>;
}

interface RoomDay {
  date: string;
  chore: Chore | null;
  bedFoldings: BedFolding[];
}

interface Fine {
  _id: string;
  userId: RoomMember | string | null;
  sourceType: string;
  reason: string;
  date: string;
  amount: number;
  paid: boolean;
  paidAt: string | null;
}

interface FineSummary {
  userId: string;
  userName: string;
  unpaidCount: number;
  unpaidAmount: number;
}

export interface RoomPayment {
  reason: string;
  amount: number;
  checkoutUrl: string;
}

const showError = (error: unknown) => toast.error(getApiErrorMessage(error, 'Có lỗi xảy ra'));

export const useRoom = () => {
  const [overview, setOverview] = useState<RoomOverview | null>(null);
  const [weekData, setWeekData] = useState<RoomDay[]>([]);
  const [myFines, setMyFines] = useState<Fine[]>([]);
  const [allFines, setAllFines] = useState<Fine[]>([]);
  const [finesSummary, setFinesSummary] = useState<FineSummary[]>([]);
  const [settings, setSettings] = useState<RoomSettings | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchOverview = useCallback(async () => {
    try {
      const { data } = await api.get<RoomOverview>('/room/overview');
      setOverview(data);
    } catch (error) {
      showError(error);
    }
  }, []);

  const fetchWeek = useCallback(async (weekStart?: string) => {
    try {
      setLoading(true);
      const { data } = await api.get<RoomDay[]>('/room/chores/week', { params: { weekStart } });
      setWeekData(data);
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMyFines = useCallback(async () => {
    try {
      const { data } = await api.get<Fine[]>('/room/fines/my');
      setMyFines(data);
    } catch (error) {
      showError(error);
    }
  }, []);

  const fetchAllFines = useCallback(async () => {
    try {
      const [all, summary] = await Promise.all([
        api.get<Fine[]>('/room/fines/all'),
        api.get<FineSummary[]>('/room/fines/summary'),
      ]);
      setAllFines(all.data);
      setFinesSummary(summary.data);
    } catch (error) {
      showError(error);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const { data } = await api.get<RoomSettings>('/room/settings');
      setSettings(data);
    } catch (error) {
      showError(error);
    }
  }, []);

  const completeTask = async (choreId: string, taskType: TaskType) => {
    try {
      await api.patch(`/room/chores/${choreId}/complete`, { taskType });
      toast.success('Đã đánh dấu hoàn thành.');
      await fetchOverview();
    } catch (error) {
      showError(error);
    }
  };

  const completeBedFolding = async (id: string) => {
    try {
      await api.patch(`/room/bed-folding/${id}/complete`);
      toast.success('Đã xác nhận gấp chăn.');
      await fetchOverview();
    } catch (error) {
      showError(error);
    }
  };

  const reportLate = async (userId: string, date: string) => {
    try {
      await api.post('/room/bed-folding/report', { userId, date });
      toast.success('Đã gửi báo cáo dậy muộn.');
      await fetchOverview();
    } catch (error) {
      showError(error);
    }
  };

  const createPaymentLink = async (fineId: string) => {
    try {
      const { data } = await api.post<RoomPayment>(`/room/fines/${fineId}/create-payment`);
      return data;
    } catch (error) {
      showError(error);
      return null;
    }
  };

  const markFinePaid = async (fineId: string) => {
    try {
      await api.patch(`/room/fines/${fineId}/mark-paid`);
      toast.success('Đã xác nhận thanh toán.');
      await fetchAllFines();
    } catch (error) {
      showError(error);
    }
  };

  const generateSchedule = async (dto: {
    startDate: string;
    endDate: string;
    memberOrder: string[];
  }) => {
    try {
      const { data } = await api.post<{ message: string }>('/room/chores/generate', dto);
      toast.success(data.message);
      return data;
    } catch (error) {
      showError(error);
      return null;
    }
  };

  const updateSettings = async (dto: RoomSettingsUpdate) => {
    try {
      const { data } = await api.patch<RoomSettings>('/room/settings', dto);
      setSettings(data);
      toast.success('Đã cập nhật cài đặt.');
      return data;
    } catch (error) {
      showError(error);
      return null;
    }
  };

  const processOverdueFines = async () => {
    try {
      const { data } = await api.post<{ message: string }>('/room/fines/process-overdue');
      toast.success(data.message);
    } catch (error) {
      showError(error);
    }
  };

  return {
    overview,
    weekData,
    myFines,
    allFines,
    finesSummary,
    settings,
    loading,
    fetchOverview,
    fetchWeek,
    fetchMyFines,
    fetchAllFines,
    fetchSettings,
    completeTask,
    completeBedFolding,
    reportLate,
    createPaymentLink,
    markFinePaid,
    generateSchedule,
    updateSettings,
    processOverdueFines,
  };
};
