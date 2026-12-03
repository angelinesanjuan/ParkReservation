import axios from 'axios';
import type {
  AdminReportsResponse,
  AvailabilityCheckResponse,
  BootstrapStatus,
  ParkingSlot,
  Reservation,
  SlotBaseStatus,
  SlotType,
  User,
} from '../types/parking';

let memoryAuthToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (memoryAuthToken) {
    config.headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  return config;
});

export function extractApiError(error: unknown, fallback = 'Request failed. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const serverMsg = (error.response?.data as { message?: string } | undefined)?.message;
    if (serverMsg && typeof serverMsg === 'string') {
      return serverMsg;
    }
    if (error.message) {
      return error.message;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}

export const authApi = {
  getBootstrapStatus: async () => {
    const res = await apiClient.get<BootstrapStatus>('/auth/bootstrap-status');
    return res.data;
  },
  claimAdmin: async (payload: { fullName: string; email: string; password: string }) => {
    const res = await apiClient.post<{ token: string; user: User }>('/auth/claim-admin', payload);
    return res.data;
  },
  login: async (payload: { email: string; password: string }) => {
    const res = await apiClient.post<{ token: string; user: User }>('/auth/login', payload);
    return res.data;
  },
  register: async (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    vehicleType: string;
    plateNumber: string;
  }) => {
    const res = await apiClient.post<{ token: string; user: User }>('/auth/register', payload);
    return res.data;
  },
};

export const slotsApi = {
  list: async (params?: { startTime?: string; endTime?: string }) => {
    const res = await apiClient.get<{
      slots: ParkingSlot[];
      window: { startTime: string; endTime: string };
    }>('/slots', { params });
    return res.data;
  },
  checkAvailability: async (payload: {
    slotId: number;
    startTime: string;
    endTime: string;
    vehicleType: string;
  }) => {
    const res = await apiClient.post<AvailabilityCheckResponse>('/slots/check-availability', payload);
    return res.data;
  },
  create: async (payload: {
    slotCode: string;
    zone: string;
    level: string;
    slotType: SlotType;
    hourlyRate: number;
    status: SlotBaseStatus;
    notes: string;
  }) => {
    const res = await apiClient.post<{ slot: ParkingSlot }>('/slots', payload);
    return res.data.slot;
  },
  update: async (
    id: number,
    payload: {
      slotCode?: string;
      zone: string;
      level: string;
      slotType: SlotType;
      hourlyRate: number;
      status: SlotBaseStatus;
      notes: string;
    }
  ) => {
    const res = await apiClient.put<{ slot: ParkingSlot }>(`/slots/${id}`, payload);
    return res.data.slot;
  },
  remove: async (id: number) => {
    const res = await apiClient.delete<{ deleted: boolean }>(`/slots/${id}`);
    return res.data;
  },
};

export const reservationsApi = {
  list: async () => {
    const res = await apiClient.get<{ reservations: Reservation[] }>('/reservations');
    return res.data.reservations;
  },
  create: async (payload: {
    slotId: number;
    vehicleType: string;
    plateNumber: string;
    startTime: string;
    endTime: string;
    purpose: string;
  }) => {
    const res = await apiClient.post<{ reservation: Reservation }>('/reservations', payload);
    return res.data.reservation;
  },
  cancel: async (id: number) => {
    const res = await apiClient.patch<{ reservation: Reservation }>(`/reservations/${id}/cancel`);
    return res.data.reservation;
  },
};

export const gateApi = {
  checkIn: async (payload: {
    reservationId?: number;
    slotId?: number;
    plateNumber?: string;
    vehicleType?: string;
    driverName?: string;
    timeIn?: string;
  }) => {
    const res = await apiClient.post<{ reservation: Reservation }>('/gate/check-in', payload);
    return res.data.reservation;
  },
  checkOut: async (payload: { reservationId: number; timeOut?: string }) => {
    const res = await apiClient.post<{ reservation: Reservation }>('/gate/check-out', payload);
    return res.data.reservation;
  },
};

export const adminApi = {
  listStaff: async () => {
    const res = await apiClient.get<{ staff: User[] }>('/admin/staff');
    return res.data.staff;
  },
  createStaff: async (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    role: 'admin' | 'attendant';
  }) => {
    const res = await apiClient.post<{ staffMember: User }>('/admin/staff', payload);
    return res.data.staffMember;
  },
  updateStaffStatus: async (id: number, status: 'active' | 'suspended') => {
    const res = await apiClient.patch<{ staffMember: User }>(`/admin/staff/${id}/status`, {
      status,
    });
    return res.data.staffMember;
  },
  getReports: async () => {
    const res = await apiClient.get<AdminReportsResponse>('/admin/reports');
    return res.data;
  },
};
