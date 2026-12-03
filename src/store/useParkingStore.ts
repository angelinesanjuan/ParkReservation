import { create } from 'zustand';
import {
  adminApi,
  extractApiError,
  gateApi,
  reservationsApi,
  setApiAuthToken,
  slotsApi,
} from '../api/client';
import type {
  AdminReportsResponse,
  ParkingSlot,
  Reservation,
  SlotBaseStatus,
  SlotType,
  User,
} from '../types/parking';

export interface ToastNotice {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

function getDefaultWindow(): { startTime: string; endTime: string } {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);
  const end = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  return {
    startTime: toLocalInput(now),
    endTime: toLocalInput(end),
  };
}

interface ParkingStoreState {
  token: string | null;
  user: User | null;
  slots: ParkingSlot[];
  reservations: Reservation[];
  staff: User[];
  reports: AdminReportsResponse | null;
  windowStart: string;
  windowEnd: string;
  loadingSlots: boolean;
  loadingReservations: boolean;
  loadingStaff: boolean;
  loadingReports: boolean;
  toasts: ToastNotice[];

  pushToast: (tone: ToastNotice['tone'], message: string) => void;
  dismissToast: (id: string) => void;
  setSession: (token: string, user: User) => void;
  logout: () => void;
  setTimeWindow: (startTime: string, endTime: string) => void;

  fetchSlots: (startTime?: string, endTime?: string) => Promise<void>;
  fetchReservations: () => Promise<void>;
  fetchStaff: () => Promise<void>;
  fetchReports: () => Promise<void>;

  createReservation: (payload: {
    slotId: number;
    vehicleType: string;
    plateNumber: string;
    startTime: string;
    endTime: string;
    purpose: string;
  }) => Promise<Reservation>;
  cancelReservation: (id: number) => Promise<void>;

  gateCheckIn: (payload: {
    reservationId?: number;
    slotId?: number;
    plateNumber?: string;
    vehicleType?: string;
    driverName?: string;
    timeIn?: string;
  }) => Promise<Reservation>;
  gateCheckOut: (reservationId: number, timeOut?: string) => Promise<Reservation>;

  createSlot: (payload: {
    slotCode: string;
    zone: string;
    level: string;
    slotType: SlotType;
    hourlyRate: number;
    status: SlotBaseStatus;
    notes: string;
  }) => Promise<void>;
  updateSlot: (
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
  ) => Promise<void>;
  deleteSlot: (id: number) => Promise<void>;

  createStaff: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    role: 'admin' | 'attendant';
  }) => Promise<void>;
  toggleStaffStatus: (id: number, nextStatus: 'active' | 'suspended') => Promise<void>;
}

const defaults = getDefaultWindow();

export const useParkingStore = create<ParkingStoreState>((set, get) => ({
  token: null,
  user: null,
  slots: [],
  reservations: [],
  staff: [],
  reports: null,
  windowStart: defaults.startTime,
  windowEnd: defaults.endTime,
  loadingSlots: false,
  loadingReservations: false,
  loadingStaff: false,
  loadingReports: false,
  toasts: [],

  pushToast: (tone, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { id, tone, message }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },

  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },

  setSession: (token, user) => {
    setApiAuthToken(token);
    set({ token, user });
  },

  logout: () => {
    setApiAuthToken(null);
    set({
      token: null,
      user: null,
      slots: [],
      reservations: [],
      staff: [],
      reports: null,
    });
  },

  setTimeWindow: (startTime, endTime) => {
    set({ windowStart: startTime, windowEnd: endTime });
  },

  fetchSlots: async (startTime, endTime) => {
    const start = startTime || get().windowStart;
    const end = endTime || get().windowEnd;
    set({ loadingSlots: true });
    try {
      const data = await slotsApi.list({
        startTime: new Date(start).toISOString(),
        endTime: new Date(end).toISOString(),
      });
      set({ slots: data.slots, loadingSlots: false });
    } catch (err) {
      set({ loadingSlots: false });
      get().pushToast('error', extractApiError(err, 'Unable to load parking slots.'));
    }
  },

  fetchReservations: async () => {
    set({ loadingReservations: true });
    try {
      const list = await reservationsApi.list();
      set({ reservations: list, loadingReservations: false });
    } catch (err) {
      set({ loadingReservations: false });
      get().pushToast('error', extractApiError(err, 'Unable to load parking records.'));
    }
  },

  fetchStaff: async () => {
    set({ loadingStaff: true });
    try {
      const list = await adminApi.listStaff();
      set({ staff: list, loadingStaff: false });
    } catch (err) {
      set({ loadingStaff: false });
      get().pushToast('error', extractApiError(err, 'Unable to load staff accounts.'));
    }
  },

  fetchReports: async () => {
    set({ loadingReports: true });
    try {
      const data = await adminApi.getReports();
      set({ reports: data, loadingReports: false });
    } catch (err) {
      set({ loadingReports: false });
      get().pushToast('error', extractApiError(err, 'Unable to load income reports.'));
    }
  },

  createReservation: async (payload) => {
    const created = await reservationsApi.create({
      ...payload,
      startTime: new Date(payload.startTime).toISOString(),
      endTime: new Date(payload.endTime).toISOString(),
    });
    set((state) => ({ reservations: [created, ...state.reservations] }));
    await get().fetchSlots();
    get().pushToast('success', `Slot ${created.slot_code} reserved (${created.reference_code}).`);
    return created;
  },

  cancelReservation: async (id) => {
    const updated = await reservationsApi.cancel(id);
    set((state) => ({
      reservations: state.reservations.map((r) => (r.id === id ? updated : r)),
    }));
    await get().fetchSlots();
    get().pushToast('info', `Reservation ${updated.reference_code} cancelled.`);
  },

  gateCheckIn: async (payload) => {
    const updated = await gateApi.checkIn(payload);
    set((state) => {
      const exists = state.reservations.some((r) => r.id === updated.id);
      return {
        reservations: exists
          ? state.reservations.map((r) => (r.id === updated.id ? updated : r))
          : [updated, ...state.reservations],
      };
    });
    await get().fetchSlots();
    get().pushToast('success', `Vehicle ${updated.plate_number} checked in at Bay ${updated.slot_code}.`);
    return updated;
  },

  gateCheckOut: async (reservationId, timeOut) => {
    const completed = await gateApi.checkOut({ reservationId, timeOut });
    set((state) => ({
      reservations: state.reservations.map((r) => (r.id === reservationId ? completed : r)),
    }));
    await get().fetchSlots();
    get().pushToast(
      'success',
      `Checked out ${completed.plate_number} · Receipt ${completed.receipt_number}.`
    );
    return completed;
  },

  createSlot: async (payload) => {
    await slotsApi.create(payload);
    await get().fetchSlots();
    get().pushToast('success', `Parking slot ${payload.slotCode.toUpperCase()} added.`);
  },

  updateSlot: async (id, payload) => {
    await slotsApi.update(id, payload);
    await get().fetchSlots();
    get().pushToast('success', 'Parking slot updated.');
  },

  deleteSlot: async (id) => {
    await slotsApi.remove(id);
    await get().fetchSlots();
    get().pushToast('info', 'Parking slot deleted.');
  },

  createStaff: async (payload) => {
    const created = await adminApi.createStaff(payload);
    set((state) => ({ staff: [created, ...state.staff] }));
    const label = created.role === 'admin' ? 'Administrator' : 'Parking Attendant';
    get().pushToast('success', `${label} account created for ${created.full_name}.`);
  },

  toggleStaffStatus: async (id, nextStatus) => {
    const updated = await adminApi.updateStaffStatus(id, nextStatus);
    set((state) => ({
      staff: state.staff.map((a) => (a.id === id ? updated : a)),
    }));
    get().pushToast('success', `${updated.full_name} is now ${nextStatus}.`);
  },
}));
