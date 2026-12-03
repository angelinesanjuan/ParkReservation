import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SlotAvailabilityLabel } from '../components/StatusText';
import { useParkingStore } from '../store/useParkingStore';
import { formatCurrency } from '../utils/format';

export function SlotsPage() {
  const navigate = useNavigate();
  const user = useParkingStore((s) => s.user);
  const slots = useParkingStore((s) => s.slots);
  const loadingSlots = useParkingStore((s) => s.loadingSlots);
  const windowStart = useParkingStore((s) => s.windowStart);
  const windowEnd = useParkingStore((s) => s.windowEnd);
  const setTimeWindow = useParkingStore((s) => s.setTimeWindow);
  const fetchSlots = useParkingStore((s) => s.fetchSlots);
  const pushToast = useParkingStore((s) => s.pushToast);

  const [localStart, setLocalStart] = useState(windowStart);
  const [localEnd, setLocalEnd] = useState(windowEnd);
  const [zoneFilter, setZoneFilter] = useState('All');

  useEffect(() => {
    fetchSlots(windowStart, windowEnd);
  }, [fetchSlots, windowStart, windowEnd]);

  const handleWindowCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (new Date(localEnd) <= new Date(localStart)) {
      pushToast('error', 'Departure time must be after arrival time.');
      return;
    }
    setTimeWindow(localStart, localEnd);
    fetchSlots(localStart, localEnd);
  };

  const zones = useMemo(() => {
    const set = new Set(slots.map((s) => s.zone));
    return ['All', ...Array.from(set)];
  }, [slots]);

  const filteredSlots = useMemo(() => {
    if (zoneFilter === 'All') return slots;
    return slots.filter((s) => s.zone === zoneFilter);
  }, [slots, zoneFilter]);

  const availableCount = slots.filter((s) => s.availability_status === 'available').length;
  const reservedOrBusy = slots.filter(
    (s) => s.availability_status === 'reserved' || s.availability_status === 'occupied'
  ).length;

  return (
    <div className="space-y-6">
      {/* Time Window Check */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Parking Bay Availability
            </h2>
            <p className="text-xs text-slate-500">
              {availableCount} available · {reservedOrBusy} reserved/occupied · {slots.length} total bays
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchSlots(windowStart, windowEnd)}
            disabled={loadingSlots}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingSlots ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleWindowCheck} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-4">
            <label htmlFor="slotStart" className="block text-xs font-medium text-slate-700">
              Arrival Time
            </label>
            <input
              id="slotStart"
              type="datetime-local"
              value={localStart}
              onChange={(e) => setLocalStart(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="slotEnd" className="block text-xs font-medium text-slate-700">
              Departure Time
            </label>
            <input
              id="slotEnd"
              type="datetime-local"
              value={localEnd}
              onChange={(e) => setLocalEnd(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <CalendarClock className="h-4 w-4" />
              <span>Check Availability</span>
            </button>
          </div>
        </form>
      </section>

      {/* Simple Zone Filter */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {zones.map((z) => (
          <button
            key={z}
            type="button"
            onClick={() => setZoneFilter(z)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              zoneFilter === z
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {z}
          </button>
        ))}
      </div>

      {/* Bay Grid */}
      {loadingSlots && slots.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filteredSlots.map((slot) => {
            const isAvailable = slot.availability_status === 'available';
            return (
              <div
                key={slot.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-bold text-slate-900">
                      {slot.slot_code}
                    </span>
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-700">
                      {formatCurrency(slot.hourly_rate)}/hr
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {slot.zone} · {slot.slot_type}
                  </p>
                  <div className="mt-3">
                    <SlotAvailabilityLabel status={slot.availability_status} />
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  {user?.role === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/admin/slots')}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Manage in Inventory
                    </button>
                  ) : user?.role === 'attendant' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/gate')}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Open Gate Check-In
                    </button>
                  ) : isAvailable ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/reserve?slotId=${slot.id}`)}
                      className="w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Reserve Bay
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full cursor-not-allowed rounded-md bg-slate-100 px-3 py-2 text-xs font-medium text-slate-400"
                    >
                      Unavailable
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
