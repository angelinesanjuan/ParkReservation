import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, ShieldAlert, X } from 'lucide-react';
import { extractApiError } from '../api/client';
import { useParkingStore } from '../store/useParkingStore';

export function AdminAttendantsPage() {
  const currentUser = useParkingStore((s) => s.user);
  const staff = useParkingStore((s) => s.staff);
  const loadingStaff = useParkingStore((s) => s.loadingStaff);
  const fetchStaff = useParkingStore((s) => s.fetchStaff);
  const createStaff = useParkingStore((s) => s.createStaff);
  const toggleStaffStatus = useParkingStore((s) => s.toggleStaffStatus);
  const pushToast = useParkingStore((s) => s.pushToast);

  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'attendant'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [role, setRole] = useState<'attendant' | 'admin'>('attendant');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const filteredStaff = useMemo(() => {
    if (roleFilter === 'all') return staff;
    return staff.filter((member) => member.role === roleFilter);
  }, [staff, roleFilter]);

  const adminCount = staff.filter((s) => s.role === 'admin').length;
  const attendantCount = staff.filter((s) => s.role === 'attendant').length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }

    setSaving(true);
    try {
      await createStaff({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        role,
      });
      setShowAdd(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setPhone('');
      setRole('attendant');
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to create account.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: number, currentStatus: 'active' | 'suspended') => {
    setBusyId(id);
    try {
      await toggleStaffStatus(id, currentStatus === 'active' ? 'suspended' : 'active');
    } catch (err) {
      pushToast('error', extractApiError(err, 'Unable to update account status.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Manage Administrators & Attendants
          </h2>
          <p className="text-sm text-slate-600">
            Add multiple Administrator accounts or Parking Attendant accounts and manage their active status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowAdd(true);
            setFormError('');
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>Add Admin / Attendant</span>
        </button>
      </div>

      {/* Role Filter */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        <button
          type="button"
          onClick={() => setRoleFilter('all')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            roleFilter === 'all'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setRoleFilter('admin')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            roleFilter === 'admin'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Administrators ({adminCount})
        </button>
        <button
          type="button"
          onClick={() => setRoleFilter('attendant')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            roleFilter === 'attendant'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Parking Attendants ({attendantCount})
        </button>
      </div>

      {loadingStaff && staff.length === 0 ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-11 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No matching accounts</p>
          <p className="mt-1 text-xs text-slate-500">
            Click Add Admin / Attendant to create a new staff or co-administrator account.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredStaff.map((member) => {
                  const isSelf = currentUser?.id === member.id;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs font-medium text-slate-900">
                        {member.full_name}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {member.role === 'admin' ? 'Administrator' : 'Parking Attendant'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{member.email}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{member.phone || '—'}</td>
                      <td className="px-4 py-3">
                        {member.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>Suspended</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isSelf ? (
                          <span className="text-xs text-slate-400">Current Session</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === member.id}
                            onClick={() => handleToggle(member.id, member.status)}
                            className={`rounded border px-2.5 py-1 text-xs font-medium disabled:opacity-60 ${
                              member.status === 'active'
                                ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
                                : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {member.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Add Administrator or Attendant
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {formError}
              </p>
            )}

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Account Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'admin' | 'attendant')}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="attendant">Parking Attendant</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Carlo Mendoza"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === 'admin' ? 'coadmin@parkease.local' : 'attendant@parkease.local'}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Set account password"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Mobile Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0917 555 0199"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving
                  ? 'Creating...'
                  : role === 'admin'
                    ? 'Create Administrator'
                    : 'Create Attendant'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
