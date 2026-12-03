import { ArrowDown, ArrowLeft, Database, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useParkingStore } from '../store/useParkingStore';

export function FlowchartPage() {
  const user = useParkingStore((s) => s.user);

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            ParkEase System Flowchart
          </h2>
          <p className="text-sm text-slate-600">
            PARKEASE: Faster, Clearer, and Organized Parking Management — Role-based workflow for Driver, Parking Attendant, and Administrator.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 no-print"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col items-center space-y-4">
          <div className="rounded-full bg-slate-900 px-6 py-2 text-xs font-semibold text-white">
            START · User Opens ParkEase
          </div>

          <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

          <div className="w-full max-w-md rounded-lg border border-slate-300 bg-white p-3.5 text-center">
            <p className="text-xs font-semibold text-slate-900">
              Login & Driver Registration (/login)
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Axios POST /api/auth/login → Bearer token stored in Zustand
            </p>
          </div>

          <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

          <div className="w-full max-w-md rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3 text-center">
            <p className="text-xs font-bold text-amber-900">
              DECISION: Role-Based Access Check (Driver / Attendant / Admin)
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-5 pt-2 lg:grid-cols-3">
            {/* Driver Branch */}
            <div className="flex flex-col items-center space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-bold text-emerald-700">1. DRIVER WORKFLOW</p>

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">View Parking Slots (/slots)</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Check available & occupied slots
                </p>
              </div>

              <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

              <div className="w-full rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-center">
                <p className="text-xs font-bold text-amber-900">
                  DECISION: Available? (/reserve)
                </p>
                <p className="mt-0.5 text-xs text-amber-800">
                  Compute estimated fee → Submit reservation
                </p>
              </div>

              <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">My History (/reservations)</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  View parking history & checkout confirmation
                </p>
              </div>
            </div>

            {/* Parking Attendant Branch */}
            <div className="flex flex-col items-center space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-bold text-amber-700">2. PARKING ATTENDANT</p>

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">Record Check-In (/gate)</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Enter plate number & time-in (Reserved or Walk-In)
                </p>
              </div>

              <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">Currently Parked List</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Monitor active parked vehicles in bays
                </p>
              </div>

              <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">Check-Out & Receipt</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Auto-compute parking fee → Print Official Receipt
                </p>
              </div>
            </div>

            {/* Admin Branch */}
            <div className="flex flex-col items-center space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-bold text-blue-700">3. PARKING ADMINISTRATOR</p>

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">
                  Income & Reports (/admin/reports)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Daily / weekly income summary & transaction reports
                </p>
              </div>

              <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">
                  Manage Slots (/admin/slots)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Add / edit / delete slots & monitor live status
                </p>
              </div>

              <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

              <div className="w-full rounded-lg border border-slate-300 bg-white p-3 text-center">
                <p className="text-xs font-semibold text-slate-900">
                  Manage Admins & Attendants (/admin/attendants)
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Create & manage multiple admin and attendant accounts
                </p>
              </div>
            </div>
          </div>

          <ArrowDown className="h-4 w-4 text-slate-400" aria-hidden="true" />

          <div className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-5 py-3 text-center text-xs text-white">
            <Database className="h-4 w-4 text-blue-400 shrink-0" />
            <span>
              React Hooks & Router → Zustand Global Store → Axios HTTP API → Express Backend → SQLite Database
            </span>
          </div>
        </div>
      </section>
    </div>
  );

  if (user) {
    return content;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6 lg:px-10 no-print">
        <Link
          to="/login"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          ParkEase
        </Link>
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Sign In</span>
        </Link>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{content}</main>
    </div>
  );
}
