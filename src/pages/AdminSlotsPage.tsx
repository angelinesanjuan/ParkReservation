import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Wrench, X } from 'lucide-react';
import { extractApiError } from '../api/client';
import { SlotAvailabilityLabel } from '../components/StatusText';
import { useParkingStore } from '../store/useParkingStore';
import type { ParkingSlot, SlotBaseStatus, SlotType } from '../types/parking';
import { formatCurrency } from '../utils/format';

const ZONE_OPTIONS = ['Zone A · Covered', 'Zone B · Open-Air'];
const SLOT_TYPES: SlotType[] = ['Standard', 'EV Charging', 'PWD Accessible', 'Motorcycle'];

export function AdminSlotsPage() {
  const slots = useParkingStore((s) => s.slots);
  const loadingSlots = useParkingStore((s) => s.loadingSlots);
  const fetchSlots = useParkingStore((s) => s.fetchSlots);
  const createSlot = useParkingStore((s) => s.createSlot);
  const updateSlot = useParkingStore((s) => s.updateSlot);
  const deleteSlot = useParkingStore((s) => s.deleteSlot);
  const pushToast = useParkingStore((s) => s.pushToast);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingSlot, setEditingSlot] = useState<ParkingSlot | null>(null);
  const [slotCode, setSlotCode] = useState('');
  const [zone, setZone] = useState(ZONE_OPTIONS[0]);
  const [slotType, setSlotType] = useState<SlotType>('Standard');
  const [hourlyRate, setHourlyRate] = useState('50');
  const [status, setStatus] = useState<SlotBaseStatus>('available');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  const openCreate = () => {
    setModalMode('create');
    setEditingSlot(null);
    setSlotCode('');
    setZone(ZONE_OPTIONS[0]);
    setSlotType('Standard');
    setHourlyRate('50');
    setStatus('available');
    setFormError('');
  };

  const openEdit = (slot: ParkingSlot) => {
    setModalMode('edit');
    setEditingSlot(slot);
    setSlotCode(slot.slot_code);
    setZone(slot.zone);
    setSlotType(slot.slot_type);
    setHourlyRate(String(slot.hourly_rate));
    setStatus(slot.status);
    setFormError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!/^[A-Za-z0-9-]{2,10}$/.test(slotCode.trim())) {
      setFormError('Bay code must be 2–10 alphanumeric/hyphen characters (e.g., A-107).');
      return;
    }
    const rateNum = Number(hourlyRate);
    if (!Number.isFinite(rateNum) || rateNum <= 0) {
      setFormError('Hourly rate must be greater than 0.');
      return;
    }

    setSaving(true);
    try {
      if (modalMode === 'create') {
        await createSlot({
          slotCode: slotCode.trim().toUpperCase(),
          zone,
          level: zone.includes('Covered') ? 'Level 1' : 'Ground',
          slotType,
          hourlyRate: rateNum,
          status,
          notes: '',
        });
      } else if (modalMode === 'edit' && editingSlot) {
        await updateSlot(editingSlot.id, {
          slotCode: slotCode.trim().toUpperCase(),
          zone,
          level: zone.includes('Covered') ? 'Level 1' : 'Ground',
          slotType,
          hourlyRate: rateNum,
          status,
          notes: editingSlot.notes,
        });
      }
      setModalMode(null);
    } catch (err) {
      setFormError(extractApiError(err, 'Unable to save parking slot.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMaintenance = async (slot: ParkingSlot) => {
    const nextStatus: SlotBaseStatus = slot.status === 'maintenance' ? 'available' : 'maintenance';
    try {
      await updateSlot(slot.id, {
        zone: slot.zone,
        level: slot.level,
        slotType: slot.slot_type,
        hourlyRate: slot.hourly_rate,
        status: nextStatus,
        notes: slot.notes,
      });
    } catch (err) {
      pushToast('error', extractApiError(err, 'Unable to update bay status.'));
    }
  };

  const handleDelete = async (slot: ParkingSlot) => {
    try {
      await deleteSlot(slot.id);
    } catch (err) {
      pushToast('error', extractApiError(err, 'Cannot delete bay with transaction history.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Manage Parking Slots</h2>
          <p className="text-sm text-slate-600">
            Add, edit, toggle maintenance, or delete parking bays.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>Add Slot</span>
        </button>
      </div>

      {loadingSlots && slots.length === 0 ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Bay Code</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Hourly Rate</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {slots.map((slot) => (
                  <tr key={slot.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {slot.slot_code}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{slot.zone}</td>
                    <td className="px-4 py-3 text-xs text-slate-700">{slot.slot_type}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatCurrency(slot.hourly_rate)}
                    </td>
                    <td className="px-4 py-3">
                      <SlotAvailabilityLabel status={slot.availability_status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(slot)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleMaintenance(slot)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          <span>
                            {slot.status === 'maintenance' ? 'Set Available' : 'Maintenance'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(slot)}
                          aria-label={`Delete ${slot.slot_code}`}
                          className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {modalMode === 'create' ? 'Add New Parking Slot' : `Edit Slot ${editingSlot?.slot_code}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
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
                <label className="block text-xs font-medium text-slate-700">Bay Code</label>
                <input
                  type="text"
                  required
                  value={slotCode}
                  onChange={(e) => setSlotCode(e.target.value)}
                  placeholder="e.g., A-107"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Zone</label>
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {ZONE_OPTIONS.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Slot Type</label>
                  <select
                    value={slotType}
                    onChange={(e) => setSlotType(e.target.value as SlotType)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {SLOT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Rate / hr (₱)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SlotBaseStatus)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="available">Available</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? 'Saving...' : modalMode === 'create' ? 'Add Slot' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
