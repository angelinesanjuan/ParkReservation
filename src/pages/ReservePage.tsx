import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { extractApiError, slotsApi } from '../api/client';
import { useParkingStore } from '../store/useParkingStore';
import type { AvailabilityCheckResponse, VehicleType } from '../types/parking';
import { formatCurrency } from '../utils/format';

const VEHICLE_TYPES: VehicleType[] = [
  'Sedan',
  'SUV',
  'Pickup',
  'Electric Vehicle',
  'Motorcycle',
];

export function ReservePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const user = useParkingStore((s) => s.user);
  const slots = useParkingStore((s) => s.slots);
  const windowStart = useParkingStore((s) => s.windowStart);
  const windowEnd = useParkingStore((s) => s.windowEnd);
  const fetchSlots = useParkingStore((s) => s.fetchSlots);
  const createReservation = useParkingStore((s) => s.createReservation);
  const setTimeWindow = useParkingStore((s) => s.setTimeWindow);

  const initialSlotId = Number(searchParams.get('slotId')) || 0;

  const [slotId, setSlotId] = useState<number>(initialSlotId);
  const [startTime, setStartTime] = useState(windowStart);
  const [endTime, setEndTime] = useState(windowEnd);
  const [vehicleType, setVehicleType] = useState<string>(user?.vehicle_type || 'Sedan');
  const [plateNumber, setPlateNumber] = useState<string>(user?.plate_number || '');
  const [purpose, setPurpose] = useState('');

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityCheckResponse | null>(null);
  const [checkError, setCheckError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (slots.length === 0) {
      fetchSlots(windowStart, windowEnd);
    }
  }, [slots.length, fetchSlots, windowStart, windowEnd]);

  useEffect(() => {
    if (slotId === 0 && slots.length > 0) {
      const firstAvail = slots.find((s) => s.availability_status === 'available') || slots[0];
      if (firstAvail) setSlotId(firstAvail.id);
    }
  }, [slots, slotId]);

  useEffect(() => {
    if (!slotId || !startTime || !endTime) return;
    if (new Date(endTime) <= new Date(startTime)) {
      setAvailability(null);
      setCheckError('Departure time must be after arrival time.');
      return;
    }

    let cancelled = false;
    setChecking(true);
    setCheckError('');
    slotsApi
      .checkAvailability({
        slotId,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        vehicleType,
      })
      .then((res) => {
        if (!cancelled) setAvailability(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setAvailability(null);
          setCheckError(extractApiError(err, 'Unable to verify availability.'));
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slotId, startTime, endTime, vehicleType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const cleanPlate = plateNumber.trim().toUpperCase();
    if (!/^[A-Z0-9 -]{3,12}$/.test(cleanPlate)) {
      setSubmitError('Please enter a valid plate number (3–12 alphanumeric characters).');
      return;
    }
    if (!availability?.available) {
      setSubmitError(availability?.reason || checkError || 'Selected bay is unavailable.');
      return;
    }

    setSubmitting(true);
    try {
      setTimeWindow(startTime, endTime);
      await createReservation({
        slotId,
        vehicleType,
        plateNumber: cleanPlate,
        startTime,
        endTime,
        purpose: purpose.trim(),
      });
      navigate('/reservations');
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to submit reservation.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <Link
          to="/slots"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Parking Slots</span>
        </Link>
        <h2 className="mt-2 font-display text-xl font-bold text-slate-900">Book a Parking Slot</h2>
        <p className="text-sm text-slate-600">
          Choose a bay, set your parking window, and verify availability before submitting.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="baySelect" className="block text-xs font-medium text-slate-700">
              Parking Bay
            </label>
            <select
              id="baySelect"
              value={slotId}
              onChange={(e) => setSlotId(Number(e.target.value))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            >
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.slot_code} — {slot.zone} ({slot.slot_type} · {formatCurrency(slot.hourly_rate)}/hr)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="resStart" className="block text-xs font-medium text-slate-700">
              Arrival Time
            </label>
            <input
              id="resStart"
              type="datetime-local"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="resEnd" className="block text-xs font-medium text-slate-700">
              Departure Time
            </label>
            <input
              id="resEnd"
              type="datetime-local"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="resVehicle" className="block text-xs font-medium text-slate-700">
              Vehicle Type
            </label>
            <select
              id="resVehicle"
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            >
              {VEHICLE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="resPlate" className="block text-xs font-medium text-slate-700">
              Plate Number
            </label>
            <input
              id="resPlate"
              type="text"
              required
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              placeholder="ABC 1234"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm uppercase focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="resPurpose" className="block text-xs font-medium text-slate-700">
              Notes (Optional)
            </label>
            <input
              id="resPurpose"
              type="text"
              maxLength={140}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g., Morning laboratory session"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Availability & Fee Decision Result */}
        <div className="border-t border-slate-200 pt-4">
          {checking ? (
            <p className="text-xs text-slate-500">Checking bay availability...</p>
          ) : checkError ? (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{checkError}</span>
            </div>
          ) : availability ? (
            availability.available ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    <strong>Bay {availability.slot.slot_code} is available</strong> ·{' '}
                    {availability.durationHours} hrs
                  </span>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums">
                  Total Fee: {formatCurrency(availability.totalFee)}
                </span>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{availability.reason}</span>
              </div>
            )
          ) : null}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || checking || !availability?.available}
            className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Reservation'}
          </button>
        </div>
      </form>
    </div>
  );
}
