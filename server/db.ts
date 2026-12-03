import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'driver' | 'attendant' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type SlotType = 'Standard' | 'EV Charging' | 'PWD Accessible' | 'Motorcycle';
export type SlotBaseStatus = 'available' | 'maintenance';
export type ReservationStatus =
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled';

export interface DbUser {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  phone: string;
  vehicle_type: string;
  plate_number: string;
  status: UserStatus;
  created_at: string;
}

export interface SafeUser {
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

export interface DbParkingSlot {
  id: number;
  slot_code: string;
  zone: string;
  level: string;
  slot_type: SlotType;
  hourly_rate: number;
  status: SlotBaseStatus;
  notes: string;
  created_at: string;
}

export interface DbReservation {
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
}

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'parking.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function ensureSchema(): void {
  const existingUsersTable = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;

  if (existingUsersTable?.sql && !existingUsersTable.sql.includes("'attendant'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('DROP TABLE IF EXISTS reservations;');
    db.exec('DROP TABLE IF EXISTS parking_slots;');
    db.exec('DROP TABLE IF EXISTS users;');
    db.exec('PRAGMA foreign_keys = ON;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('driver', 'attendant', 'admin')),
      phone TEXT NOT NULL DEFAULT '',
      vehicle_type TEXT NOT NULL DEFAULT 'Sedan',
      plate_number TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parking_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot_code TEXT NOT NULL UNIQUE,
      zone TEXT NOT NULL,
      level TEXT NOT NULL,
      slot_type TEXT NOT NULL CHECK(slot_type IN ('Standard', 'EV Charging', 'PWD Accessible', 'Motorcycle')),
      hourly_rate REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'maintenance')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL UNIQUE,
      receipt_number TEXT NOT NULL DEFAULT '',
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slot_id INTEGER NOT NULL REFERENCES parking_slots(id) ON DELETE RESTRICT,
      is_walk_in INTEGER NOT NULL DEFAULT 0,
      walk_in_name TEXT NOT NULL DEFAULT '',
      vehicle_type TEXT NOT NULL,
      plate_number TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      check_in_time TEXT NOT NULL DEFAULT '',
      check_out_time TEXT NOT NULL DEFAULT '',
      duration_hours REAL NOT NULL,
      total_fee REAL NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'checked_in', 'completed', 'cancelled')),
      attendant_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reservations_slot_time
      ON reservations(slot_id, status, start_time, end_time);
    CREATE INDEX IF NOT EXISTS idx_reservations_user
      ON reservations(user_id, created_at);
  `);
}

function seedParkingSlotsIfEmpty(): void {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM parking_slots').get() as { cnt: number };
  if (countRow.cnt > 0) {
    return;
  }

  const now = new Date().toISOString();
  const initialSlots: Array<{
    slot_code: string;
    zone: string;
    level: string;
    slot_type: SlotType;
    hourly_rate: number;
    status: SlotBaseStatus;
    notes: string;
  }> = [
    { slot_code: 'A-101', zone: 'Zone A · Covered', level: 'Level 1', slot_type: 'Standard', hourly_rate: 50, status: 'available', notes: 'Near main entrance' },
    { slot_code: 'A-102', zone: 'Zone A · Covered', level: 'Level 1', slot_type: 'Standard', hourly_rate: 50, status: 'available', notes: 'Near main entrance' },
    { slot_code: 'A-103', zone: 'Zone A · Covered', level: 'Level 1', slot_type: 'Standard', hourly_rate: 50, status: 'available', notes: 'Covered standard bay' },
    { slot_code: 'A-104', zone: 'Zone A · Covered', level: 'Level 1', slot_type: 'Standard', hourly_rate: 50, status: 'available', notes: 'Covered standard bay' },
    { slot_code: 'A-105', zone: 'Zone A · Covered', level: 'Level 1', slot_type: 'PWD Accessible', hourly_rate: 35, status: 'available', notes: 'Priority wide bay' },
    { slot_code: 'A-106', zone: 'Zone A · Covered', level: 'Level 1', slot_type: 'Standard', hourly_rate: 50, status: 'maintenance', notes: 'Scheduled lighting check' },
    { slot_code: 'B-201', zone: 'Zone B · Open-Air', level: 'Ground', slot_type: 'Standard', hourly_rate: 40, status: 'available', notes: 'Direct gate access' },
    { slot_code: 'B-202', zone: 'Zone B · Open-Air', level: 'Ground', slot_type: 'Standard', hourly_rate: 40, status: 'available', notes: 'Direct gate access' },
    { slot_code: 'B-203', zone: 'Zone B · Open-Air', level: 'Ground', slot_type: 'Standard', hourly_rate: 40, status: 'available', notes: 'Open-air bay' },
    { slot_code: 'B-204', zone: 'Zone B · Open-Air', level: 'Ground', slot_type: 'EV Charging', hourly_rate: 75, status: 'available', notes: 'EV charging bay' },
    { slot_code: 'B-205', zone: 'Zone B · Open-Air', level: 'Ground', slot_type: 'Motorcycle', hourly_rate: 20, status: 'available', notes: 'Motorcycle bay' },
    { slot_code: 'B-206', zone: 'Zone B · Open-Air', level: 'Ground', slot_type: 'Motorcycle', hourly_rate: 20, status: 'available', notes: 'Motorcycle bay' },
  ];

  const insertStmt = db.prepare(`
    INSERT INTO parking_slots (slot_code, zone, level, slot_type, hourly_rate, status, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const slot of initialSlots) {
      insertStmt.run(
        slot.slot_code,
        slot.zone,
        slot.level,
        slot.slot_type,
        slot.hourly_rate,
        slot.status,
        slot.notes,
        now
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

ensureSchema();
seedParkingSlotsIfEmpty();

export function toSafeUser(user: DbUser): SafeUser {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    vehicle_type: user.vehicle_type,
    plate_number: user.plate_number,
    status: user.status,
    created_at: user.created_at,
  };
}
