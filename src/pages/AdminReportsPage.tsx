import { useEffect, useMemo, useState } from 'react';
import { Printer, Receipt, Search } from 'lucide-react';
import { OfficialReceiptModal } from '../components/OfficialReceiptModal';
import { ReservationStatusLabel } from '../components/StatusText';
import { useParkingStore } from '../store/useParkingStore';
import type { Reservation } from '../types/parking';
import { formatCurrency, formatShortTime } from '../utils/format';

const STATUS_TABS = [
  { id: 'all', label: 'All Transactions' },
  { id: 'completed', label: 'Completed' },
  { id: 'checked_in', label: 'Currently Parked' },
  { id: 'confirmed', label: 'Reserved' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function AdminReportsPage() {
  const reports = useParkingStore((s) => s.reports);
  const loadingReports = useParkingStore((s) => s.loadingReports);
  const fetchReports = useParkingStore((s) => s.fetchReports);

  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [receiptRecord, setReceiptRecord] = useState<Reservation | null>(null);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const filtered = useMemo(() => {
    const list = reports?.transactions || [];
    return list.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.reference_code.toLowerCase().includes(q) ||
          item.receipt_number.toLowerCase().includes(q) ||
          item.plate_number.toLowerCase().includes(q) ||
          item.slot_code.toLowerCase().includes(q) ||
          item.driver_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reports, statusFilter, search]);

  const summary = reports?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Daily & Weekly Income Summary and Reports
          </h2>
          <p className="text-sm text-slate-600">
            Monitor facility earnings, active vehicle occupancy, and complete parking transaction history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 no-print"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print Report</span>
        </button>
      </div>

      {/* 4-Column Income & Status KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Daily Income (Today)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {summary ? formatCurrency(summary.dailyIncome) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary ? `${summary.dailyCount} completed checkouts today` : 'Loading...'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Weekly Income (Last 7 Days)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-blue-700">
            {summary ? formatCurrency(summary.weeklyIncome) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary ? `${summary.weeklyCount} completed transactions` : 'Loading...'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Total All-Time Income</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary ? formatCurrency(summary.totalIncome) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary ? `${summary.completedCount} total paid checkouts` : 'Loading...'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Live Occupancy</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary ? `${summary.parkedNow} parked` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary
              ? `${summary.upcomingReserved} reserved · ${summary.operationalSlots}/${summary.totalSlots} slots active`
              : 'Loading...'}
          </p>
        </div>
      </section>

      {/* Filter & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between no-print">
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
            placeholder="Search receipt, plate, driver..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Transaction Report Table */}
      {loadingReports && !reports ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-11 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No parking transactions yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Reservations, check-ins, and completed checkouts will appear in this report.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ref / Receipt</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Bay & Plate</th>
                  <th className="px-4 py-3">Time In / Out</th>
                  <th className="px-4 py-3 text-right">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right no-print">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                      <p className="font-semibold">{item.receipt_number || item.reference_code}</p>
                      {item.receipt_number && (
                        <p className="text-slate-500">{item.reference_code}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-900">{item.driver_name}</p>
                      <p className="text-slate-500">{item.attendant_name ? `Gate: ${item.attendant_name}` : item.driver_email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-mono font-semibold text-slate-900">
                        {item.slot_code} · {item.plate_number}
                      </p>
                      <p className="text-slate-500">{item.zone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-700">
                      <p>In: {formatShortTime(item.check_in_time || item.start_time)}</p>
                      <p className="text-slate-500">
                        Out: {formatShortTime(item.check_out_time || item.end_time)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.total_fee)}
                    </td>
                    <td className="px-4 py-3">
                      <ReservationStatusLabel status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-right no-print">
                      {item.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => setReceiptRecord(item)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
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
        title="Official Parking Receipt"
        onClose={() => setReceiptRecord(null)}
      />
    </div>
  );
}
