import { CheckCircle2, Printer, X } from 'lucide-react';
import type { Reservation } from '../types/parking';
import { formatCurrency, formatDateTime } from '../utils/format';

export function OfficialReceiptModal({
  record,
  title = 'Official Parking Receipt',
  onClose,
}: {
  record: Reservation | null;
  title?: string;
  onClose: () => void;
}) {
  if (!record) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <p className="font-display text-xs font-semibold text-blue-700">
              PARKEASE · Faster, Clearer, and Organized Parking Management
            </p>
            <h3 className="mt-1 font-display text-lg font-bold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 no-print"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Checkout Confirmed & Paid</span>
          </span>
          <span className="font-mono font-bold">
            {record.receipt_number || record.reference_code}
          </span>
        </div>

        <dl className="mt-4 space-y-2.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-slate-500">Booking Reference</dt>
            <dd className="font-mono font-medium text-slate-900">{record.reference_code}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Driver / Customer</dt>
            <dd className="font-medium text-slate-900">{record.driver_name}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Plate Number</dt>
            <dd className="font-mono font-semibold text-slate-900">
              {record.plate_number} ({record.vehicle_type})
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Parking Bay</dt>
            <dd className="font-mono font-medium text-slate-900">
              {record.slot_code} · {record.zone}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Time In</dt>
            <dd className="tabular-nums text-slate-900">
              {formatDateTime(record.check_in_time || record.start_time)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Time Out</dt>
            <dd className="tabular-nums text-slate-900">
              {formatDateTime(record.check_out_time || record.end_time)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Rate & Billed Duration</dt>
            <dd className="font-mono tabular-nums text-slate-900">
              {formatCurrency(record.hourly_rate)}/hr × {record.duration_hours} hrs
            </dd>
          </div>
          {record.attendant_name && (
            <div className="flex justify-between">
              <dt className="text-slate-500">Processed By</dt>
              <dd className="text-slate-900">{record.attendant_name}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-3">
            <dt className="text-sm font-semibold text-slate-900">Total Parking Fee</dt>
            <dd className="font-mono text-base font-bold tabular-nums text-slate-900">
              {formatCurrency(record.total_fee)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex items-center justify-end gap-3 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
