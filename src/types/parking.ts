export type UserRole = 'driver' | 'attendant' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type SlotType = 'Standard' | 'EV Charging' | 'PWD Accessible' | 'Motorcycle';
export type SlotBaseStatus = 'available' | 'maintenance';
export type SlotAvailabilityStatus = 'available' | 'reserved' | 'occupied' | 'maintenance';
export type ReservationStatus = 'confirmed' | 'checked_in' | 'completed' | 'cancelled';

export type VehicleType =
  | 'Sedan'
  | 'SUV'
  | 'Pickup'
  | 'Electric Vehicle'
  | 'Van'
  | 'Motorcycle';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  phone: string;
  vehicle_type: string;
  plate_number: string;
  status: UserStatus;
  created_at: string;
}

export interface ParkingSlot {
  id: number;
  slot_code: string;
  zone: string;
  level: string;
  slot_type: SlotType;
  hourly_rate: number;
  status: SlotBaseStatus;
  notes: string;
  created_at: string;
  availability_status: SlotAvailabilityStatus;
  active_booking: {
    reference_code: string;
    status: ReservationStatus;
    start_time: string;
    end_time: string;
    plate_number?: string;
  } | null;
}

export interface Reservation {
  id: number;
  reference_code: string;
  receipt_number: string;
  user_id: number;
  slot_id: number;
  is_walk_in: number;
  walk_in_name: string;
  vehicle_type: string;
  plate_number: string;
  start_time: string;
  end_time: string;
  check_in_time: string;
  check_out_time: string;
  duration_hours: number;
  total_fee: number;
  purpose: string;
  status: ReservationStatus;
  attendant_name: string;
  created_at: string;
  updated_at: string;
  slot_code: string;
  zone: string;
  level: string;
  slot_type: SlotType;
  hourly_rate: number;
  driver_name: string;
  driver_email: string;
}

export interface AvailabilityCheckResponse {
  available: boolean;
  reason: string | null;
  durationHours: number;
  totalFee: number;
  slot: ParkingSlot;
}

export interface AdminReportsResponse {
  summary: {
    dailyIncome: number;
    dailyCount: number;
    weeklyIncome: number;
    weeklyCount: number;
    totalIncome: number;
    completedCount: number;
    parkedNow: number;
    upcomingReserved: number;
    totalSlots: number;
    operationalSlots: number;
  };
  transactions: Reservation[];
}

export interface BootstrapStatus {
  adminClaimed: boolean;
  envAdminConfigured: boolean;
}
