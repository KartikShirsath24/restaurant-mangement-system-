import { useMemo, useState } from 'react';
import { Check, Minus, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import {
  STAFF_ROLES,
  STAFF_SHIFTS,
  STAFF_STATUSES,
} from '../types/cafe';
import type {
  StaffMember,
  StaffRole,
  StaffShift,
  StaffStatus,
} from '../types/cafe';
import { formatCurrency, validateStaffMemberInput } from '../utils/cafeLogic';
import { Modal } from './Modal';

interface StaffViewProps {
  staff: StaffMember[];
  onSaveMember: (
    data: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteMember: (staffId: string) => Promise<void>;
  modalOpen: boolean;
  onSetModalOpen: (open: boolean) => void;
}

const STATUS_LABEL: Record<StaffStatus, string> = {
  active: 'Active',
  on_leave: 'On Leave',
  inactive: 'Inactive',
};

const STATUS_CLASS: Record<StaffStatus, string> = {
  active: 'text-[#1F5E43]',
  on_leave: 'text-[#B45309]',
  inactive: 'text-[#665B53]',
};

const PERMISSIONS_MATRIX: {
  capability: string;
  Owner: boolean;
  Manager: boolean;
  Barista: boolean;
  Chef: boolean;
  Server: boolean;
  Cashier: boolean;
}[] = [
  { capability: 'View sales dashboard & GST reports', Owner: true, Manager: true, Barista: false, Chef: false, Server: false, Cashier: true },
  { capability: 'Advance kitchen & order queue', Owner: true, Manager: true, Barista: true, Chef: true, Server: true, Cashier: true },
  { capability: 'Create / edit menu items', Owner: true, Manager: true, Barista: false, Chef: false, Server: false, Cashier: false },
  { capability: 'Manage tables & generate QRs', Owner: true, Manager: true, Barista: false, Chef: false, Server: false, Cashier: true },
  { capability: 'Adjust inventory stock counts', Owner: true, Manager: true, Barista: true, Chef: true, Server: false, Cashier: false },
  { capability: 'Edit staff roster & pay rates', Owner: true, Manager: false, Barista: false, Chef: false, Server: false, Cashier: false },
];

export function StaffView({
  staff,
  onSaveMember,
  onDeleteMember,
  modalOpen,
  onSetModalOpen,
}: StaffViewProps) {
  const [activeTab, setActiveTab] = useState<'roster' | 'permissions'>('roster');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all');
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<StaffRole>('Barista');
  const [shift, setShift] = useState<StaffShift>('Morning');
  const [status, setStatus] = useState<StaffStatus>('active');
  const [hourlyRate, setHourlyRate] = useState('150');
  const [hireDate, setHireDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const openCreateModal = () => {
    setEditingMember(null);
    setName('');
    setEmail('');
    setPhone('');
    setRole('Barista');
    setShift('Morning');
    setStatus('active');
    setHourlyRate('150');
    setHireDate(new Date().toISOString().slice(0, 10));
    setFormErrors({});
    onSetModalOpen(true);
  };

  const openEditModal = (member: StaffMember) => {
    setEditingMember(member);
    setName(member.name);
    setEmail(member.email);
    setPhone(member.phone ?? '');
    setRole(member.role);
    setShift(member.shift);
    setStatus(member.status);
    setHourlyRate(String(member.hourlyRate));
    setHireDate(member.hireDate);
    setFormErrors({});
    onSetModalOpen(true);
  };

  const resetAndCloseModal = () => {
    setEditingMember(null);
    setName('');
    setEmail('');
    setPhone('');
    setRole('Barista');
    setShift('Morning');
    setStatus('active');
    setHourlyRate('150');
    setHireDate(new Date().toISOString().slice(0, 10));
    setFormErrors({});
    onSetModalOpen(false);
  };

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staff.filter((member) => {
      if (roleFilter !== 'all' && member.role !== roleFilter) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.role.toLowerCase().includes(q)
      );
    });
  }, [staff, searchQuery, roleFilter]);

  const activeCount = staff.filter((s) => s.status === 'active').length;
  const onLeaveCount = staff.filter((s) => s.status === 'on_leave').length;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const payload: Omit<StaffMember, 'id' | 'createdAt' | 'updatedAt'> = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || undefined,
      role,
      shift,
      status,
      hourlyRate: Number.parseFloat(hourlyRate),
      hireDate: hireDate.trim(),
    };

    const validation = validateStaffMemberInput(payload);
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }

    setFormErrors({});
    setSubmitting(true);
    try {
      await onSaveMember(payload, editingMember?.id);
      resetAndCloseModal();
    } catch (err) {
      setFormErrors({ form: err instanceof Error ? err.message : 'Unable to save team member.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Total Team Members</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F1916] font-mono tabular-nums mt-2">
            {staff.length}
          </p>
        </div>
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">Active on Roster</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#1F5E43] font-mono tabular-nums mt-2">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-[#E6DDD0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#665B53]">On Leave</p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#B45309] font-mono tabular-nums mt-2">
            {onLeaveCount}
          </p>
        </div>
      </section>

      {/* Tabs & Content */}
      <section className="bg-white border border-[#E6DDD0] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E6DDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#F3ECE1] rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('roster')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'roster'
                  ? 'bg-white text-[#1F1916] shadow-xs'
                  : 'text-[#665B53] hover:text-[#1F1916]'
              }`}
            >
              Team Roster
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('permissions')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'permissions'
                  ? 'bg-white text-[#1F1916] shadow-xs'
                  : 'text-[#665B53] hover:text-[#1F1916]'
              }`}
            >
              Role Permissions
            </button>
          </div>

          {activeTab === 'roster' && staff.length > 0 && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#665B53] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search staff..."
                  aria-label="Search staff roster"
                  className="w-full sm:w-52 pl-9 pr-3 py-2 text-sm bg-[#FAF7F2] border border-[#E6DDD0] rounded-lg focus:outline-none focus:border-[#B45309]"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | StaffRole)}
                aria-label="Filter by role"
                className="px-3 py-2 text-sm bg-white border border-[#E6DDD0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                <option value="all">All Roles</option>
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {activeTab === 'roster' ? (
          staff.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 rounded-xl bg-[#F3ECE1] text-[#B45309] flex items-center justify-center mx-auto mb-4">
                <Users className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-[#1F1916]">Add your cafe &amp; kitchen team</h3>
              <p className="text-sm text-[#665B53] mt-1.5 max-w-md mx-auto">
                Keep track of managers, chefs, baristas, servers, and cashiers along with shifts, contact numbers, and hourly pay rates.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add First Team Member
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6DDD0] text-xs font-medium text-[#665B53] bg-[#FBF8F3]">
                    <th className="py-3 px-5 whitespace-nowrap">Team Member</th>
                    <th className="py-3 px-4 whitespace-nowrap">Role &amp; Shift</th>
                    <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Rate / Hr</th>
                    <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E8DC] text-sm">
                  {filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-5 text-center text-[#665B53]">
                        No team members match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStaff.map((member) => {
                      const initials = member.name
                        .split(/\s+/)
                        .map((p) => p[0] ?? '')
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();
                      return (
                        <tr key={member.id} className="hover:bg-[#FBF8F3] transition-colors">
                          <td className="py-3.5 px-5 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[#F3ECE1] text-[#1F1916] flex items-center justify-center text-xs font-semibold shrink-0">
                                {initials}
                              </div>
                              <div>
                                <div className="font-medium text-[#1F1916]">{member.name}</div>
                                <div className="text-xs text-[#665B53] font-mono tabular-nums">
                                  Since {member.hireDate}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <div className="text-[#1F1916] font-medium">{member.role}</div>
                            <div className="text-xs text-[#665B53]">{member.shift} shift</div>
                          </td>
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <div className="text-[#1F1916]">{member.email}</div>
                            <div className="text-xs text-[#665B53] font-mono">
                              {member.phone || 'No phone listed'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <span className={`text-xs font-medium ${STATUS_CLASS[member.status]}`}>
                              {STATUS_LABEL[member.status]}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                            {formatCurrency(member.hourlyRate)}
                          </td>
                          <td className="py-3.5 px-5 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(member)}
                                aria-label={`Edit ${member.name}`}
                                className="p-2 text-[#665B53] hover:text-[#1F1916] hover:bg-[#F3ECE1] rounded-lg cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(member)}
                                aria-label={`Remove ${member.name}`}
                                className="p-2 text-[#665B53] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6DDD0] text-xs font-medium text-[#665B53] bg-[#FBF8F3]">
                  <th className="py-3 px-5 min-w-[220px]">Workspace Capability</th>
                  {STAFF_ROLES.map((r) => (
                    <th key={r} className="py-3 px-4 text-center whitespace-nowrap">
                      {r}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E8DC] text-sm">
                {PERMISSIONS_MATRIX.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-3.5 px-5 text-[#1F1916] font-medium">{row.capability}</td>
                    {STAFF_ROLES.map((r) => (
                      <td key={r} className="py-3.5 px-4 text-center">
                        {row[r] ? (
                          <Check className="w-4 h-4 text-[#1F5E43] mx-auto" aria-label="Allowed" />
                        ) : (
                          <Minus className="w-4 h-4 text-[#CFC5B8] mx-auto" aria-label="Restricted" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Staff Modal */}
      <Modal
        open={modalOpen}
        onClose={resetAndCloseModal}
        title={editingMember ? `Edit ${editingMember.name}` : 'Add Team Member'}
        description="Assign roles, shift schedules, and contact details."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formErrors.form && (
            <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/25 text-xs text-[#991B1B]">
              {formErrors.form}
            </div>
          )}

          <div>
            <label htmlFor="staff-name" className="block text-xs font-medium text-[#1F1916] mb-1.5">
              Full Name
            </label>
            <input
              id="staff-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="e.g. Rohan Kulkarni"
              className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
            />
            {formErrors.name && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="staff-email" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Email Address
              </label>
              <input
                id="staff-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={120}
                placeholder="rohan@yourcafe.in"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.email && <p className="text-xs text-[#B91C1C] mt-1">{formErrors.email}</p>}
            </div>

            <div>
              <label htmlFor="staff-phone" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Mobile No. (optional)
              </label>
              <input
                id="staff-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={30}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="staff-role" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Role
              </label>
              <select
                id="staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-shift" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Shift
              </label>
              <select
                id="staff-shift"
                value={shift}
                onChange={(e) => setShift(e.target.value as StaffShift)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {STAFF_SHIFTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-status" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Status
              </label>
              <select
                id="staff-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as StaffStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              >
                {STAFF_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="staff-rate" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Hourly Rate (₹ INR)
              </label>
              <input
                id="staff-rate"
                type="number"
                step="5"
                min="0"
                max="5000"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.hourlyRate && (
                <p className="text-xs text-[#B91C1C] mt-1">{formErrors.hourlyRate}</p>
              )}
            </div>
            <div>
              <label htmlFor="staff-hire-date" className="block text-xs font-medium text-[#1F1916] mb-1.5">
                Joining Date
              </label>
              <input
                id="staff-hire-date"
                type="date"
                value={hireDate}
                onChange={(e) => setHireDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D8CEC0] rounded-lg focus:outline-none focus:border-[#B45309]"
              />
              {formErrors.hireDate && (
                <p className="text-xs text-[#B91C1C] mt-1">{formErrors.hireDate}</p>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[#E6DDD0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetAndCloseModal}
              className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-[#B45309] text-white text-sm font-medium rounded-lg hover:bg-[#92400E] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving...' : editingMember ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove team member"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} (${deleteTarget.role}) from the staff roster?`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 text-sm font-medium text-[#665B53] hover:text-[#1F1916] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (deleteTarget) {
                void onDeleteMember(deleteTarget.id).then(() => setDeleteTarget(null));
              }
            }}
            className="px-4 py-2 bg-[#B91C1C] text-white text-sm font-medium rounded-lg hover:bg-[#991B1B] cursor-pointer"
          >
            Remove
          </button>
        </div>
      </Modal>
    </div>
  );
}
