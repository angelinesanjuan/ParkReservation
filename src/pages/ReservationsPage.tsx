import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Receipt, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { extractApiError } from '../api/client';
import { OfficialReceiptModal } from '../components/OfficialReceiptModal';
import { ReservationStatusLabel } from '../components/StatusText';
import { useParkingStore } from '../store/useParkingStore';
import type { Reservation } from '../types/parking';
import { formatCurrency, formatShortTime } from '../utils/format';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'confirmed', label: 'Reserved' },
  { id: 'checked_in', label: 'Parked' },
  { id: 'completed', label: 'Checked Out' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function ReservationsPage() {
  const navigate = useNavigate();
  const reservations = useParkingStore((s) => s.reservations);
  const loadingReservations = useParkingStore((s) => s.loadingReservations);
  const fetchReservations = useParkingStore((s) => s.fetchReservations);
  const cancelReservation = useParkingStore((s) => s.cancelReservation);
  const pushToast = useParkingStore((s) => s.pushToast);

  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [receiptRecord, setReceiptRecord] = useState<Reservation | null>(null);

  useEffect(() => {
    fetchReservations();
  }, [fetchReservations]);

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          r.reference_code.toLowerCase().includes(q) ||
          r.slot_code.toLowerCase().includes(q) ||
          r.plate_number.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reservations, statusFilter, search]);

  const handleCancel = async (id: number) => {
    setBusyId(id);
    try {
      await cancelReservation(id);
    } catch (err) {
      pushToast('error', extractApiError(err, 'Unable to cancel reservation.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">My Parking History</h2>
          <p className="text-sm text-slate-600">
            View active reservations, past parking sessions, and checkout confirmation receipts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/reserve')}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <CalendarPlus className="h-4 w-4" />
          <span>Reserve Slot</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, bay, plate..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {loadingReservations ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-11 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No parking history yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Reserve an available bay from Parking Slots to get started.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Bay & Plate</th>
                  <th className="px-4 py-3">Parking Window / Time</th>
                  <th className="px-4 py-3 text-right">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {item.reference_code}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-mono font-semibold text-slate-900">
                        {item.slot_code} · {item.plate_number}
                      </p>
                      <p className="text-slate-500">
                        {item.zone} · {item.vehicle_type}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="tabular-nums">
                        {item.status === 'completed'
                          ? `In: ${formatShortTime(item.check_in_time || item.start_time)}`
                          : formatShortTime(item.start_time)}
                      </p>
                      <p className="tabular-nums text-slate-500">
                        {item.status === 'completed'
                          ? `Out: ${formatShortTime(item.check_out_time || item.end_time)}`
                          : `to ${formatShortTime(item.end_time)}`}{' '}
                        ({item.duration_hours} hrs)
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.total_fee)}
                    </td>
                    <td className="px-4 py-3">
                      <ReservationStatusLabel status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleCancel(item.id)}
                          className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          Cancel
                        </button>
                      )}
                      {item.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => setReceiptRecord(item)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>Checkout Confirmation</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <OfficialReceiptModal
        record={receiptRecord}
        title="Checkout Confirmation"
        onClose={() => setReceiptRecord(null)}
      />
    </div>
  );
}
