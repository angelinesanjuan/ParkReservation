import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  hashPassword,
  requireAuth,
  requireRole,
  signToken,
  verifyPassword,
} from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';
import { db, toSafeUser } from './server/db.ts';
import type {
  DbParkingSlot,
  DbReservation,
  DbUser,
  SlotBaseStatus,
  SlotType,
} from './server/db.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const VALID_VEHICLE_TYPES = ['Sedan', 'SUV', 'Pickup', 'Electric Vehicle', 'Van', 'Motorcycle'] as const;
const VALID_SLOT_TYPES: SlotType[] = ['Standard', 'EV Charging', 'PWD Accessible', 'Motorcycle'];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizePlate(plate: string): string {
  return plate.trim().toUpperCase().replace(/\s+/g, ' ');
}

function isValidPlate(plate: string): boolean {
  return /^[A-Z0-9 -]{3,12}$/.test(plate);
}

function parseIsoTime(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !raw.trim()) {
    return null;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function checkVehicleCompatibility(slotType: SlotType, vehicleType: string): string | null {
  if (slotType === 'Motorcycle' && vehicleType !== 'Motorcycle') {
    return 'This bay is reserved strictly for Motorcycles.';
  }
  if (slotType !== 'Motorcycle' && vehicleType === 'Motorcycle') {
    return 'Motorcycles must use a dedicated Motorcycle bay.';
  }
  return null;
}

function generateCode(prefix: string): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  return `${prefix}-${year}-${suffix}`;
}

const RESERVATION_JOIN_SQL = `
  SELECT
    r.*,
    s.slot_code,
    s.zone,
    s.level,
    s.slot_type,
    s.hourly_rate,
    CASE WHEN r.is_walk_in = 1 THEN r.walk_in_name ELSE u.full_name END AS driver_name,
    CASE WHEN r.is_walk_in = 1 THEN 'Walk-in Gate Entry' ELSE u.email END AS driver_email
  FROM reservations r
  INNER JOIN parking_slots s ON s.id = r.slot_id
  INNER JOIN users u ON u.id = r.user_id
`;

interface AvailabilityResult {
  available: boolean;
  reason: string | null;
  durationHours: number;
  totalFee: number;
  slot: DbParkingSlot;
}

function evaluateSlotAvailability(
  slotId: number,
  startIso: string,
  endIso: string,
  vehicleType: string,
  excludeReservationId?: number
): AvailabilityResult | { error: string; status: number } {
  const slot = db
    .prepare('SELECT * FROM parking_slots WHERE id = ?')
    .get(slotId) as unknown as DbParkingSlot | undefined;
  if (!slot) {
    return { error: 'Selected parking bay does not exist.', status: 404 };
  }

  const startDate = new Date(startIso);
  const endDate = new Date(endIso);
  const diffMs = endDate.getTime() - startDate.getTime();
  const durationHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;

  if (durationHours < 0.5) {
    return { error: 'Minimum duration is 30 minutes (0.5 hours).', status: 400 };
  }
  if (durationHours > 72) {
    return { error: 'Maximum single booking duration is 72 hours.', status: 400 };
  }

  const billedHours = Math.max(1, durationHours);
  const totalFee = Math.round(billedHours * slot.hourly_rate * 100) / 100;

  if (slot.status === 'maintenance') {
    return {
      available: false,
      reason: `Bay ${slot.slot_code} is currently under maintenance.`,
      durationHours,
      totalFee,
      slot,
    };
  }

  const compatError = checkVehicleCompatibility(slot.slot_type, vehicleType);
  if (compatError) {
    return {
      available: false,
      reason: compatError,
      durationHours,
      totalFee,
      slot,
    };
  }

  const conflictQuery = excludeReservationId
    ? db.prepare(`
        SELECT reference_code
        FROM reservations
        WHERE slot_id = ?
          AND id != ?
          AND status IN ('confirmed', 'checked_in')
          AND start_time < ?
          AND end_time > ?
        LIMIT 1
      `)
    : db.prepare(`
        SELECT reference_code
        FROM reservations
        WHERE slot_id = ?
          AND status IN ('confirmed', 'checked_in')
          AND start_time < ?
          AND end_time > ?
        LIMIT 1
      `);

  const conflict = (
    excludeReservationId
      ? conflictQuery.get(slotId, excludeReservationId, endIso, startIso)
      : conflictQuery.get(slotId, endIso, startIso)
  ) as { reference_code: string } | undefined;

  if (conflict) {
    return {
      available: false,
      reason: `Bay ${slot.slot_code} already has an active booking (${conflict.reference_code}) for this schedule.`,
      durationHours,
      totalFee,
      slot,
    };
  }

  return {
    available: true,
    reason: null,
    durationHours,
    totalFee,
    slot,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // ── Authentication & Bootstrap ───────────────────────────────────────────────

  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const adminCountRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
      .get() as { cnt: number };
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    res.json({
      adminClaimed: adminCountRow.cnt > 0,
      envAdminConfigured: envPasscode.length > 0,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(403).json({
        message: 'First-run admin setup is disabled because ADMIN_PASSCODE is configured.',
      });
      return;
    }

    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (fullName.length < 2) {
      res.status(400).json({ message: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ message: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const adminCountRow = db
        .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
        .get() as { cnt: number };
      if (adminCountRow.cnt > 0) {
        db.exec('ROLLBACK');
        res.status(409).json({ message: 'Administrator account is already claimed. Please sign in.' });
        return;
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        db.exec('ROLLBACK');
        res.status(409).json({ message: 'Email is already registered.' });
        return;
      }

      const now = new Date().toISOString();
      const insert = db
        .prepare(`
          INSERT INTO users (full_name, email, password_hash, role, phone, vehicle_type, plate_number, status, created_at)
          VALUES (?, ?, ?, 'admin', '', 'Sedan', '', 'active', ?)
        `)
        .run(fullName, email, hashPassword(password), now);

      const newUser = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(insert.lastInsertRowid)) as unknown as DbUser;

      db.exec('COMMIT');
      res.status(201).json({ token: signToken(newUser.id, newUser.role), user: toSafeUser(newUser) });
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Claim admin error:', err);
      res.status(500).json({ message: 'Unable to complete administrator setup.' });
    }
  });

  app.post('/api/auth/register', (req, res) => {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
    const vehicleType =
      typeof req.body.vehicleType === 'string' &&
      (VALID_VEHICLE_TYPES as readonly string[]).includes(req.body.vehicleType)
        ? req.body.vehicleType
        : 'Sedan';
    const plateNumber =
      typeof req.body.plateNumber === 'string' ? normalizePlate(req.body.plateNumber) : '';

    if (fullName.length < 2) {
      res.status(400).json({ message: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ message: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters.' });
      return;
    }
    if (plateNumber && !isValidPlate(plateNumber)) {
      res.status(400).json({ message: 'Plate number must be 3–12 alphanumeric characters.' });
      return;
    }

    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      res.status(409).json({ message: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const insert = db
      .prepare(`
        INSERT INTO users (full_name, email, password_hash, role, phone, vehicle_type, plate_number, status, created_at)
        VALUES (?, ?, ?, 'driver', ?, ?, ?, 'active', ?)
      `)
      .run(fullName, email, hashPassword(password), phone, vehicleType, plateNumber, now);

    const newUser = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(Number(insert.lastInsertRowid)) as unknown as DbUser;

    res.status(201).json({ token: signToken(newUser.id, newUser.role), user: toSafeUser(newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ message: 'Email and password are required.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as unknown as DbUser | undefined;

    if (envPasscode.length > 0) {
      const providedBuf = Buffer.from(password, 'utf8');
      const expectedBuf = Buffer.from(envPasscode, 'utf8');
      const matchesEnvPasscode =
        providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);

      if (matchesEnvPasscode) {
        if (userRow && userRow.role === 'admin') {
          if (userRow.status !== 'active') {
            res.status(403).json({ message: 'Account is suspended.' });
            return;
          }
          res.json({ token: signToken(userRow.id, userRow.role), user: toSafeUser(userRow) });
          return;
        }
        if (!userRow) {
          const adminCountRow = db
            .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
            .get() as { cnt: number };
          if (adminCountRow.cnt === 0) {
            const now = new Date().toISOString();
            const insert = db
              .prepare(`
                INSERT INTO users (full_name, email, password_hash, role, phone, vehicle_type, plate_number, status, created_at)
                VALUES ('Parking Administrator', ?, ?, 'admin', '', 'Sedan', '', 'active', ?)
              `)
              .run(email, hashPassword(envPasscode), now);
            const createdAdmin = db
              .prepare('SELECT * FROM users WHERE id = ?')
              .get(Number(insert.lastInsertRowid)) as unknown as DbUser;
            res.json({
              token: signToken(createdAdmin.id, createdAdmin.role),
              user: toSafeUser(createdAdmin),
            });
            return;
          }
        }
      }
    }

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ message: 'Invalid email or password.' });
      return;
    }

    if (userRow.status !== 'active') {
      res.status(403).json({ message: 'This account is suspended. Contact an administrator.' });
      return;
    }

    res.json({ token: signToken(userRow.id, userRow.role), user: toSafeUser(userRow) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // ── Parking Slots ────────────────────────────────────────────────────────────

  app.get('/api/slots', requireAuth, (req: AuthenticatedRequest, res) => {
    const startParam = parseIsoTime(req.query.startTime);
    const endParam = parseIsoTime(req.query.endTime);
    const now = new Date();
    const defaultStart = startParam || now;
    const defaultEnd = endParam || new Date(defaultStart.getTime() + 2 * 60 * 60 * 1000);

    const startIso = defaultStart.toISOString();
    const endIso = defaultEnd.toISOString();

    const slots = db
      .prepare('SELECT * FROM parking_slots ORDER BY slot_code ASC')
      .all() as unknown as DbParkingSlot[];

    const activeBookings = db
      .prepare(`
        SELECT slot_id, reference_code, status, start_time, end_time, plate_number
        FROM reservations
        WHERE status = 'checked_in'
           OR (status = 'confirmed' AND start_time < ? AND end_time > ?)
      `)
      .all(endIso, startIso) as Array<{
      slot_id: number;
      reference_code: string;
      status: 'confirmed' | 'checked_in';
      start_time: string;
      end_time: string;
      plate_number: string;
    }>;

    const bookingBySlot = new Map<number, (typeof activeBookings)[number]>();
    for (const b of activeBookings) {
      const existing = bookingBySlot.get(b.slot_id);
      if (!existing || b.status === 'checked_in') {
        bookingBySlot.set(b.slot_id, b);
      }
    }

    const enriched = slots.map((slot) => {
      const active = bookingBySlot.get(slot.id);
      let availabilityStatus: 'available' | 'reserved' | 'occupied' | 'maintenance' = 'available';
      if (slot.status === 'maintenance') {
        availabilityStatus = 'maintenance';
      } else if (active) {
        availabilityStatus = active.status === 'checked_in' ? 'occupied' : 'reserved';
      }

      return {
        ...slot,
        availability_status: availabilityStatus,
        active_booking: active
          ? {
              reference_code: active.reference_code,
              status: active.status,
              start_time: active.start_time,
              end_time: active.end_time,
              plate_number: req.user?.role !== 'driver' ? active.plate_number : undefined,
            }
          : null,
      };
    });

    res.json({ slots: enriched, window: { startTime: startIso, endTime: endIso } });
  });

  app.post('/api/slots/check-availability', requireAuth, (req, res) => {
    const slotId = Number(req.body.slotId);
    const startDate = parseIsoTime(req.body.startTime);
    const endDate = parseIsoTime(req.body.endTime);
    const vehicleType = typeof req.body.vehicleType === 'string' ? req.body.vehicleType : 'Sedan';

    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ message: 'Please select a valid parking bay.' });
      return;
    }
    if (!startDate || !endDate || endDate <= startDate) {
      res.status(400).json({ message: 'Departure time must be after arrival time.' });
      return;
    }

    const result = evaluateSlotAvailability(
      slotId,
      startDate.toISOString(),
      endDate.toISOString(),
      vehicleType
    );

    if ('error' in result) {
      res.status(result.status).json({ message: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/slots', requireAuth, requireRole('admin'), (req, res) => {
    const slotCode =
      typeof req.body.slotCode === 'string' ? req.body.slotCode.trim().toUpperCase() : '';
    const zone = typeof req.body.zone === 'string' ? req.body.zone.trim() : '';
    const level = typeof req.body.level === 'string' ? req.body.level.trim() : 'Level 1';
    const slotType = req.body.slotType as SlotType;
    const hourlyRate = Number(req.body.hourlyRate);
    const status: SlotBaseStatus = req.body.status === 'maintenance' ? 'maintenance' : 'available';
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';

    if (!/^[A-Z0-9-]{2,10}$/.test(slotCode)) {
      res.status(400).json({ message: 'Bay code must be 2–10 alphanumeric/hyphen characters.' });
      return;
    }
    if (!zone) {
      res.status(400).json({ message: 'Zone is required.' });
      return;
    }
    if (!VALID_SLOT_TYPES.includes(slotType)) {
      res.status(400).json({ message: 'Invalid slot type.' });
      return;
    }
    if (!Number.isFinite(hourlyRate) || hourlyRate <= 0 || hourlyRate > 10000) {
      res.status(400).json({ message: 'Hourly rate must be a positive number.' });
      return;
    }

    if (db.prepare('SELECT id FROM parking_slots WHERE slot_code = ?').get(slotCode)) {
      res.status(409).json({ message: `Bay ${slotCode} already exists.` });
      return;
    }

    const now = new Date().toISOString();
    const insert = db
      .prepare(`
        INSERT INTO parking_slots (slot_code, zone, level, slot_type, hourly_rate, status, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(slotCode, zone, level, slotType, hourlyRate, status, notes, now);

    const created = db
      .prepare('SELECT * FROM parking_slots WHERE id = ?')
      .get(Number(insert.lastInsertRowid)) as unknown as DbParkingSlot;

    res.status(201).json({ slot: created });
  });

  app.put('/api/slots/:id', requireAuth, requireRole('admin'), (req, res) => {
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ message: 'Invalid slot ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM parking_slots WHERE id = ?')
      .get(slotId) as unknown as DbParkingSlot | undefined;
    if (!existing) {
      res.status(404).json({ message: 'Parking slot not found.' });
      return;
    }

    const slotCode =
      typeof req.body.slotCode === 'string' && req.body.slotCode.trim()
        ? req.body.slotCode.trim().toUpperCase()
        : existing.slot_code;
    const zone = typeof req.body.zone === 'string' && req.body.zone.trim() ? req.body.zone.trim() : existing.zone;
    const level = typeof req.body.level === 'string' && req.body.level.trim() ? req.body.level.trim() : existing.level;
    const slotType = VALID_SLOT_TYPES.includes(req.body.slotType as SlotType)
      ? (req.body.slotType as SlotType)
      : existing.slot_type;
    const hourlyRate = Number(req.body.hourlyRate);
    const nextRate = Number.isFinite(hourlyRate) && hourlyRate > 0 ? hourlyRate : existing.hourly_rate;
    const status: SlotBaseStatus =
      req.body.status === 'maintenance'
        ? 'maintenance'
        : req.body.status === 'available'
          ? 'available'
          : existing.status;
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : existing.notes;

    if (slotCode !== existing.slot_code) {
      const dup = db.prepare('SELECT id FROM parking_slots WHERE slot_code = ? AND id != ?').get(slotCode, slotId);
      if (dup) {
        res.status(409).json({ message: `Bay ${slotCode} already exists.` });
        return;
      }
    }

    db.prepare(`
      UPDATE parking_slots
      SET slot_code = ?, zone = ?, level = ?, slot_type = ?, hourly_rate = ?, status = ?, notes = ?
      WHERE id = ?
    `).run(slotCode, zone, level, slotType, nextRate, status, notes, slotId);

    const updated = db
      .prepare('SELECT * FROM parking_slots WHERE id = ?')
      .get(slotId) as unknown as DbParkingSlot;
    res.json({ slot: updated });
  });

  app.delete('/api/slots/:id', requireAuth, requireRole('admin'), (req, res) => {
    const slotId = Number(req.params.id);
    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ message: 'Invalid slot ID.' });
      return;
    }

    const activeCountRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM reservations WHERE slot_id = ? AND status IN ('confirmed', 'checked_in')")
      .get(slotId) as { cnt: number };

    if (activeCountRow.cnt > 0) {
      res.status(409).json({ message: 'Cannot delete a bay with active reservations or parked vehicles.' });
      return;
    }

    const historyRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM reservations WHERE slot_id = ?')
      .get(slotId) as { cnt: number };
    if (historyRow.cnt > 0) {
      res.status(409).json({
        message: 'This bay has past transaction records. Set it to Maintenance instead of deleting.',
      });
      return;
    }

    const result = db.prepare('DELETE FROM parking_slots WHERE id = ?').run(slotId);
    if (result.changes === 0) {
      res.status(404).json({ message: 'Parking slot not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // ── Driver & Shared Reservations ─────────────────────────────────────────────

  app.get('/api/reservations', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    if (req.user.role === 'driver') {
      const rows = db
        .prepare(`${RESERVATION_JOIN_SQL} WHERE r.user_id = ? AND r.is_walk_in = 0 ORDER BY r.created_at DESC`)
        .all(req.user.id);
      res.json({ reservations: rows });
      return;
    }

    const rows = db.prepare(`${RESERVATION_JOIN_SQL} ORDER BY r.created_at DESC`).all();
    res.json({ reservations: rows });
  });

  app.post('/api/reservations', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const slotId = Number(req.body.slotId);
    const startDate = parseIsoTime(req.body.startTime);
    const endDate = parseIsoTime(req.body.endTime);
    const vehicleType =
      typeof req.body.vehicleType === 'string' &&
      (VALID_VEHICLE_TYPES as readonly string[]).includes(req.body.vehicleType)
        ? req.body.vehicleType
        : '';
    const plateNumber =
      typeof req.body.plateNumber === 'string' ? normalizePlate(req.body.plateNumber) : '';
    const purpose = typeof req.body.purpose === 'string' ? req.body.purpose.trim().slice(0, 140) : '';

    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ message: 'Please select a valid parking bay.' });
      return;
    }
    if (!vehicleType) {
      res.status(400).json({ message: 'Please select a valid vehicle type.' });
      return;
    }
    if (!isValidPlate(plateNumber)) {
      res.status(400).json({ message: 'Plate number must be 3–12 alphanumeric characters.' });
      return;
    }
    if (!startDate || !endDate || endDate <= startDate) {
      res.status(400).json({ message: 'Departure time must be after arrival time.' });
      return;
    }

    const startIso = startDate.toISOString();
    const endIso = endDate.toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const check = evaluateSlotAvailability(slotId, startIso, endIso, vehicleType);
      if ('error' in check) {
        db.exec('ROLLBACK');
        res.status(check.status).json({ message: check.error });
        return;
      }
      if (!check.available) {
        db.exec('ROLLBACK');
        res.status(409).json({ message: check.reason || 'Selected bay is unavailable.' });
        return;
      }

      let refCode = generateCode('PG');
      while (db.prepare('SELECT id FROM reservations WHERE reference_code = ?').get(refCode)) {
        refCode = generateCode('PG');
      }

      const now = new Date().toISOString();
      const insert = db
        .prepare(`
          INSERT INTO reservations (
            reference_code, receipt_number, user_id, slot_id, is_walk_in, walk_in_name,
            vehicle_type, plate_number, start_time, end_time, check_in_time, check_out_time,
            duration_hours, total_fee, purpose, status, attendant_name, created_at, updated_at
          )
          VALUES (?, '', ?, ?, 0, '', ?, ?, ?, ?, '', '', ?, ?, ?, 'confirmed', '', ?, ?)
        `)
        .run(
          refCode,
          req.user.id,
          slotId,
          vehicleType,
          plateNumber,
          startIso,
          endIso,
          check.durationHours,
          check.totalFee,
          purpose,
          now,
          now
        );

      const created = db
        .prepare(`${RESERVATION_JOIN_SQL} WHERE r.id = ?`)
        .get(Number(insert.lastInsertRowid));

      db.exec('COMMIT');
      res.status(201).json({ reservation: created });
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Create reservation error:', err);
      res.status(500).json({ message: 'Unable to create reservation.' });
    }
  });

  app.patch('/api/reservations/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const reservationId = Number(req.params.id);
    if (!Number.isInteger(reservationId) || reservationId <= 0) {
      res.status(400).json({ message: 'Invalid reservation ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservationId) as unknown as DbReservation | undefined;

    if (!existing) {
      res.status(404).json({ message: 'Reservation not found.' });
      return;
    }

    if (req.user.role === 'driver' && existing.user_id !== req.user.id) {
      res.status(403).json({ message: 'You can only cancel your own reservations.' });
      return;
    }

    if (existing.status !== 'confirmed') {
      res.status(400).json({ message: 'Only confirmed upcoming reservations can be cancelled.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare("UPDATE reservations SET status = 'cancelled', updated_at = ? WHERE id = ?").run(
      now,
      reservationId
    );

    const updated = db.prepare(`${RESERVATION_JOIN_SQL} WHERE r.id = ?`).get(reservationId);
    res.json({ reservation: updated });
  });

  // ── Parking Attendant Gate Check-In / Check-Out ──────────────────────────────

  app.post('/api/gate/check-in', requireAuth, requireRole('attendant', 'admin'), (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const reservationId = req.body.reservationId ? Number(req.body.reservationId) : 0;
    const customTimeIn = parseIsoTime(req.body.timeIn);
    const checkInIso = (customTimeIn || new Date()).toISOString();

    // Case 1: Check in an existing confirmed reservation
    if (reservationId > 0) {
      const existing = db
        .prepare('SELECT * FROM reservations WHERE id = ?')
        .get(reservationId) as unknown as DbReservation | undefined;

      if (!existing) {
        res.status(404).json({ message: 'Reservation not found.' });
        return;
      }
      if (existing.status !== 'confirmed') {
        res.status(400).json({ message: `Reservation is already ${existing.status}.` });
        return;
      }

      const plateOverride =
        typeof req.body.plateNumber === 'string' && req.body.plateNumber.trim()
          ? normalizePlate(req.body.plateNumber)
          : existing.plate_number;

      if (!isValidPlate(plateOverride)) {
        res.status(400).json({ message: 'Invalid license plate format.' });
        return;
      }

      const occupiedSlot = db
        .prepare("SELECT id FROM reservations WHERE slot_id = ? AND status = 'checked_in' AND id != ?")
        .get(existing.slot_id, reservationId);
      if (occupiedSlot) {
        res.status(409).json({ message: 'This bay currently has another vehicle checked in.' });
        return;
      }

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE reservations
        SET status = 'checked_in',
            plate_number = ?,
            check_in_time = ?,
            attendant_name = ?,
            updated_at = ?
        WHERE id = ?
      `).run(plateOverride, checkInIso, req.user.full_name, now, reservationId);

      const updated = db.prepare(`${RESERVATION_JOIN_SQL} WHERE r.id = ?`).get(reservationId);
      res.json({ reservation: updated });
      return;
    }

    // Case 2: Walk-in Gate Check-In
    const slotId = Number(req.body.slotId);
    const plateNumber =
      typeof req.body.plateNumber === 'string' ? normalizePlate(req.body.plateNumber) : '';
    const vehicleType =
      typeof req.body.vehicleType === 'string' &&
      (VALID_VEHICLE_TYPES as readonly string[]).includes(req.body.vehicleType)
        ? req.body.vehicleType
        : 'Sedan';
    const walkInName =
      typeof req.body.driverName === 'string' && req.body.driverName.trim()
        ? req.body.driverName.trim().slice(0, 80)
        : 'Walk-In Driver';

    if (!Number.isInteger(slotId) || slotId <= 0) {
      res.status(400).json({ message: 'Please select a parking bay for walk-in check-in.' });
      return;
    }
    if (!isValidPlate(plateNumber)) {
      res.status(400).json({ message: 'Please enter a valid plate number (3–12 characters).' });
      return;
    }

    const endWindow = new Date(new Date(checkInIso).getTime() + 2 * 60 * 60 * 1000).toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const slot = db
        .prepare('SELECT * FROM parking_slots WHERE id = ?')
        .get(slotId) as unknown as DbParkingSlot | undefined;
      if (!slot) {
        db.exec('ROLLBACK');
        res.status(404).json({ message: 'Parking bay not found.' });
        return;
      }
      if (slot.status === 'maintenance') {
        db.exec('ROLLBACK');
        res.status(409).json({ message: `Bay ${slot.slot_code} is under maintenance.` });
        return;
      }

      const compatError = checkVehicleCompatibility(slot.slot_type, vehicleType);
      if (compatError) {
        db.exec('ROLLBACK');
        res.status(400).json({ message: compatError });
        return;
      }

      const activeOccupied = db
        .prepare("SELECT reference_code FROM reservations WHERE slot_id = ? AND status = 'checked_in' LIMIT 1")
        .get(slotId) as { reference_code: string } | undefined;

      if (activeOccupied) {
        db.exec('ROLLBACK');
        res.status(409).json({
          message: `Bay ${slot.slot_code} is currently occupied (${activeOccupied.reference_code}).`,
        });
        return;
      }

      let refCode = generateCode('PG');
      while (db.prepare('SELECT id FROM reservations WHERE reference_code = ?').get(refCode)) {
        refCode = generateCode('PG');
      }

      const now = new Date().toISOString();
      const insert = db
        .prepare(`
          INSERT INTO reservations (
            reference_code, receipt_number, user_id, slot_id, is_walk_in, walk_in_name,
            vehicle_type, plate_number, start_time, end_time, check_in_time, check_out_time,
            duration_hours, total_fee, purpose, status, attendant_name, created_at, updated_at
          )
          VALUES (?, '', ?, ?, 1, ?, ?, ?, ?, ?, ?, '', 1, ?, 'Walk-in Gate Entry', 'checked_in', ?, ?, ?)
        `)
        .run(
          refCode,
          req.user.id,
          slotId,
          walkInName,
          vehicleType,
          plateNumber,
          checkInIso,
          endWindow,
          checkInIso,
          slot.hourly_rate,
          req.user.full_name,
          now,
          now
        );

      const created = db
        .prepare(`${RESERVATION_JOIN_SQL} WHERE r.id = ?`)
        .get(Number(insert.lastInsertRowid));

      db.exec('COMMIT');
      res.status(201).json({ reservation: created });
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Walk-in check-in error:', err);
      res.status(500).json({ message: 'Unable to record vehicle check-in.' });
    }
  });

  app.post('/api/gate/check-out', requireAuth, requireRole('attendant', 'admin'), (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }

    const reservationId = Number(req.body.reservationId);
    const customOut = parseIsoTime(req.body.timeOut);
    if (!Number.isInteger(reservationId) || reservationId <= 0) {
      res.status(400).json({ message: 'Invalid reservation ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM reservations WHERE id = ?')
      .get(reservationId) as unknown as DbReservation | undefined;

    if (!existing) {
      res.status(404).json({ message: 'Parking record not found.' });
      return;
    }
    if (existing.status !== 'checked_in') {
      res.status(400).json({ message: 'Only currently checked-in vehicles can be checked out.' });
      return;
    }

    const slot = db
      .prepare('SELECT * FROM parking_slots WHERE id = ?')
      .get(existing.slot_id) as unknown as DbParkingSlot;

    const checkInDate = new Date(existing.check_in_time || existing.start_time);
    const checkOutDate = customOut || new Date();
    const elapsedMs = Math.max(0, checkOutDate.getTime() - checkInDate.getTime());
    const rawHours = Math.round((elapsedMs / (1000 * 60 * 60)) * 100) / 100;
    const billedHours = Math.max(1, rawHours);
    const computedFee = Math.round(billedHours * slot.hourly_rate * 100) / 100;

    let receiptNumber = generateCode('OR');
    while (db.prepare('SELECT id FROM reservations WHERE receipt_number = ?').get(receiptNumber)) {
      receiptNumber = generateCode('OR');
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE reservations
      SET status = 'completed',
          check_out_time = ?,
          duration_hours = ?,
          total_fee = ?,
          receipt_number = ?,
          attendant_name = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      checkOutDate.toISOString(),
      billedHours,
      computedFee,
      receiptNumber,
      req.user.full_name,
      now,
      reservationId
    );

    const updated = db.prepare(`${RESERVATION_JOIN_SQL} WHERE r.id = ?`).get(reservationId);
    res.json({ reservation: updated });
  });

  // ── Admin & Attendant Account Management ─────────────────────────────────────

  app.get('/api/admin/staff', requireAuth, requireRole('admin'), (_req, res) => {
    const staff = db
      .prepare(`
        SELECT id, full_name, email, role, phone, vehicle_type, plate_number, status, created_at
        FROM users
        WHERE role IN ('admin', 'attendant')
        ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at DESC
      `)
      .all();
    res.json({ staff });
  });

  app.post('/api/admin/staff', requireAuth, requireRole('admin'), (req, res) => {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
    const role = req.body.role === 'admin' ? 'admin' : 'attendant';

    if (fullName.length < 2) {
      res.status(400).json({ message: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ message: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ message: 'Password must be at least 8 characters.' });
      return;
    }

    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      res.status(409).json({ message: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const insert = db
      .prepare(`
        INSERT INTO users (full_name, email, password_hash, role, phone, vehicle_type, plate_number, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'Sedan', '', 'active', ?)
      `)
      .run(fullName, email, hashPassword(password), role, phone, now);

    const created = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(Number(insert.lastInsertRowid)) as unknown as DbUser;

    res.status(201).json({ staffMember: toSafeUser(created) });
  });

  app.patch('/api/admin/staff/:id/status', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const userId = Number(req.params.id);
    const nextStatus = req.body.status === 'suspended' ? 'suspended' : 'active';
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ message: 'Invalid account ID.' });
      return;
    }

    if (req.user && req.user.id === userId) {
      res.status(400).json({ message: 'You cannot suspend your own currently signed-in account.' });
      return;
    }

    const target = db
      .prepare("SELECT * FROM users WHERE id = ? AND role IN ('admin', 'attendant')")
      .get(userId) as unknown as DbUser | undefined;

    if (!target) {
      res.status(404).json({ message: 'Staff or administrator account not found.' });
      return;
    }

    if (target.role === 'admin' && nextStatus === 'suspended') {
      const activeAdminsRow = db
        .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND status = 'active'")
        .get() as { cnt: number };
      if (activeAdminsRow.cnt <= 1) {
        res.status(400).json({ message: 'At least one active administrator account is required.' });
        return;
      }
    }

    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, userId);

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as DbUser;
    res.json({ staffMember: toSafeUser(updated) });
  });

  app.get('/api/admin/reports', requireAuth, requireRole('admin'), (_req, res) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const dailyRow = db
      .prepare(`
        SELECT COALESCE(SUM(total_fee), 0) AS total, COUNT(*) AS cnt
        FROM reservations
        WHERE status = 'completed' AND check_out_time >= ?
      `)
      .get(startOfToday) as { total: number; cnt: number };

    const weeklyRow = db
      .prepare(`
        SELECT COALESCE(SUM(total_fee), 0) AS total, COUNT(*) AS cnt
        FROM reservations
        WHERE status = 'completed' AND check_out_time >= ?
      `)
      .get(sevenDaysAgo) as { total: number; cnt: number };

    const allCompletedRow = db
      .prepare(`
        SELECT COALESCE(SUM(total_fee), 0) AS total, COUNT(*) AS cnt
        FROM reservations
        WHERE status = 'completed'
      `)
      .get() as { total: number; cnt: number };

    const countsRow = db
      .prepare(`
        SELECT
          SUM(CASE WHEN status = 'checked_in' THEN 1 ELSE 0 END) AS parked_now,
          SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS upcoming_reserved
        FROM reservations
      `)
      .get() as { parked_now: number | null; upcoming_reserved: number | null };

    const slotStats = db
      .prepare(`
        SELECT
          COUNT(*) AS total_slots,
          SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS operational_slots
        FROM parking_slots
      `)
      .get() as { total_slots: number; operational_slots: number };

    const transactions = db
      .prepare(`${RESERVATION_JOIN_SQL} ORDER BY r.updated_at DESC`)
      .all();

    res.json({
      summary: {
        dailyIncome: dailyRow.total,
        dailyCount: dailyRow.cnt,
        weeklyIncome: weeklyRow.total,
        weeklyCount: weeklyRow.cnt,
        totalIncome: allCompletedRow.total,
        completedCount: allCompletedRow.cnt,
        parkedNow: countsRow.parked_now || 0,
        upcomingReserved: countsRow.upcoming_reserved || 0,
        totalSlots: slotStats.total_slots,
        operationalSlots: slotStats.operational_slots,
      },
      transactions,
    });
  });

  // ── Vite Middleware / Static Dist ────────────────────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ParkEase server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
