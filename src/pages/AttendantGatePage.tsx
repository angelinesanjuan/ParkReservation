import { useEffect, useMemo, useState } from 'react';
import { CarFront, LogIn, LogOut, Receipt } from 'lucide-react';
import { extractApiError } from '../api/client';
import { OfficialReceiptModal } from '../components/OfficialReceiptModal';
import { ReservationStatusLabel } from '../components/StatusText';
import { useParkingStore } from '../store/useParkingStore';
import type { Reservation, VehicleType } from '../types/parking';
import { formatCurrency, formatShortTime } from '../utils/format';

const VEHICLE_TYPES: VehicleType[] = [
  'Sedan',
  'SUV',
  'Pickup',
  'Electric Vehicle',
  'Motorcycle',
];

export function AttendantGatePage() {
  const slots = useParkingStore((s) => s.slots);
  const reservations = useParkingStore((s) => s.reservations);
  const fetchSlots = useParkingStore((s) => s.fetchSlots);
  const fetchReservations = useParkingStore((s) => s.fetchReservations);
  const gateCheckIn = useParkingStore((s) => s.gateCheckIn);
  const gateCheckOut = useParkingStore((s) => s.gateCheckOut);
  const pushToast = useParkingStore((s) => s.pushToast);

  const [checkInMode, setCheckInMode] = useState<'reserved' | 'walkin'>('walkin');
  const [selectedReservationId, setSelectedReservationId] = useState<number>(0);
  const [walkInSlotId, setWalkInSlotId] = useState<number>(0);
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Sedan');
  const [driverName, setDriverName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyOutId, setBusyOutId] = useState<number | null>(null);
  const [receiptRecord, setReceiptRecord] = useState<Reservation | null>(null);

  useEffect(() => {
    fetchSlots();
    fetchReservations();
  }, [fetchSlots, fetchReservations]);

  const availableSlots = useMemo(
    () => slots.filter((s) => s.availability_status === 'available' || s.availability_status === 'reserved'),
    [slots]
  );

  const reservedQueue = useMemo(
    () => reservations.filter((r) => r.status === 'confirmed'),
    [reservations]
  );

  const parkedVehicles = useMemo(
    () => reservations.filter((r) => r.status === 'checked_in'),
    [reservations]
  );

  const recentCompleted = useMemo(
    () => reservations.filter((r) => r.status === 'completed').slice(0, 8),
    [reservations]
  );

  useEffect(() => {
    if (walkInSlotId === 0 && availableSlots.length > 0) {
      const firstOpen = availableSlots.find((s) => s.availability_status === 'available') || availableSlots[0];
      if (firstOpen) setWalkInSlotId(firstOpen.id);
    }
  }, [availableSlots, walkInSlotId]);

  useEffect(() => {
    if (selectedReservationId === 0 && reservedQueue.length > 0) {
      setSelectedReservationId(reservedQueue[0].id);
    }
  }, [reservedQueue, selectedReservationId]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (checkInMode === 'reserved') {
        if (!selectedReservationId) {
          pushToast('error', 'Select a reserved booking to check in.');
          setSubmitting(false);
          return;
        }
        await gateCheckIn({
          reservationId: selectedReservationId,
          plateNumber: plateNumber.trim() ? plateNumber.trim().toUpperCase() : undefined,
        });
        setPlateNumber('');
      } else {
        if (!walkInSlotId) {
          pushToast('error', 'Select a parking bay.');
          setSubmitting(false);
          return;
        }
        if (!/^[A-Za-z0-9 -]{3,12}$/.test(plateNumber.trim())) {
          pushToast('error', 'Enter a valid plate number (3–12 characters).');
          setSubmitting(false);
          return;
        }
        await gateCheckIn({
          slotId: walkInSlotId,
          plateNumber: plateNumber.trim().toUpperCase(),
          vehicleType,
          driverName: driverName.trim() || 'Walk-In Driver',
        });
        setPlateNumber('');
        setDriverName('');
      }
    } catch (err) {
      pushToast('error', extractApiError(err, 'Check-in failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async (reservationId: number) => {
    setBusyOutId(reservationId);
    try {
      const completed = await gateCheckOut(reservationId);
      setReceiptRecord(completed);
    } catch (err) {
      pushToast('error', extractApiError(err, 'Check-out failed.'));
    } finally {
      setBusyOutId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          Attendant Gate Check-In & Check-Out
        </h2>
        <p className="text-sm text-slate-600">
          Record vehicle arrivals, monitor currently parked vehicles, compute checkout fees, and print official receipts.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Check-In Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Record Vehicle Check-In
            </h3>
          </div>

          <div className="mt-4 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setCheckInMode('walkin')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                checkInMode === 'walkin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Walk-In Vehicle
            </button>
            <button
              type="button"
              onClick={() => setCheckInMode('reserved')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                checkInMode === 'reserved'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reserved Driver ({reservedQueue.length})
            </button>
          </div>

          <form onSubmit={handleCheckIn} className="mt-4 space-y-3.5">
            {checkInMode === 'reserved' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Select Confirmed Reservation
                  </label>
                  <select
                    value={selectedReservationId}
                    onChange={(e) => setSelectedReservationId(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  >
                    {reservedQueue.length === 0 ? (
                      <option value={0}>No upcoming reservations</option>
                    ) : (
                      reservedQueue.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.reference_code} — {r.slot_code} · {r.plate_number} ({r.driver_name})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Verify / Override Plate Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    placeholder="Leave blank to keep booked plate"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Parking Bay</label>
                  <select
                    value={walkInSlotId}
                    onChange={(e) => setWalkInSlotId(Number(e.target.value))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  >
                    {slots
                      .filter((s) => s.availability_status === 'available')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.slot_code} — {s.zone} ({s.slot_type} · {formatCurrency(s.hourly_rate)}/hr)
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Plate Number
                    </label>
                    <input
                      type="text"
                      required
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value)}
                      placeholder="ABC 1234"
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Vehicle Type
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {VEHICLE_TYPES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Driver Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Walk-In Driver"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting || (checkInMode === 'reserved' && reservedQueue.length === 0)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              <span>{submitting ? 'Recording...' : 'Record Check-In (Time In: Now)'}</span>
            </button>
          </form>
        </section>

        {/* Currently Parked Vehicles */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Currently Parked Vehicles ({parkedVehicles.length})
              </h3>
              <p className="text-xs text-slate-500">
                Click Check Out to automatically compute the parking fee and issue an Official Receipt.
              </p>
            </div>
            <CarFront className="h-5 w-5 text-blue-600" />
          </div>

          {parkedVehicles.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No vehicles currently checked in</p>
              <p className="mt-1 text-xs text-slate-500">
                Checked-in drivers and walk-in vehicles will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-200">
              {parkedVehicles.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {item.slot_code}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {item.plate_number}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <ReservationStatusLabel status={item.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {item.driver_name} · Time In: {formatShortTime(item.check_in_time || item.start_time)} ·{' '}
                      {formatCurrency(item.hourly_rate)}/hr
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyOutId === item.id}
                    onClick={() => handleCheckOut(item.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{busyOutId === item.id ? 'Computing...' : 'Check Out & Compute Fee'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Completed Checkouts */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Recent Completed Check-Outs & Receipts
          </h3>
        </div>
        {recentCompleted.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            Completed checkouts will appear here with printable official receipts.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Receipt No.</th>
                  <th className="px-4 py-3">Bay & Plate</th>
                  <th className="px-4 py-3">Time In / Out</th>
                  <th className="px-4 py-3 text-right">Final Fee</th>
                  <th className="px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {recentCompleted.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {item.receipt_number || item.reference_code}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-mono font-semibold text-slate-900">
                        {item.slot_code} · {item.plate_number}
                      </span>
                      <span className="block text-slate-500">{item.driver_name}</span>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                      {formatShortTime(item.check_in_time)} → {formatShortTime(item.check_out_time)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-emerald-700">
                      {formatCurrency(item.total_fee)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setReceiptRecord(item)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        <span>Official Receipt</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <OfficialReceiptModal
        record={receiptRecord}
        title="Official Parking Receipt"
        onClose={() => setReceiptRecord(null)}
      />
    </div>
  );
}
