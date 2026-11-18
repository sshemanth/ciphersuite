import { WorkspaceHeading } from './WorkspaceUI';
import { Download, LogOut, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ALL_MODULE_KEYS, MODULE_REGISTRY } from '../config/moduleRegistry';
import { AuditLogItem, ModuleKey, UserProfile, UserRole } from '../types/bizsuite';
import { apiRequest } from '../utils/apiClient';
import { BizIntegrationsView } from './BizIntegrationsView';

interface BizTeamViewProps {
  currentUserId: string;
  companyId?: string;
  onSessionsRevoked?: () => void;
}

export function BizTeamView({ currentUserId, companyId, onSessionsRevoked }: BizTeamViewProps) {
  const [tab, setTab] = useState<'members' | 'audit' | 'channels' | 'spam' | 'passkeys'>('members');
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditFilter, setAuditFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [selectedModules, setSelectedModules] = useState<ModuleKey[]>([
    'crm',
    'analytics',
    'assistant',
  ]);

  const loadMembers = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ members: UserProfile[] }>('/api/team');
      setMembers(res.members);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await apiRequest<{ logs: AuditLogItem[] }>(
        `/api/audit-logs?module=${encodeURIComponent(auditFilter)}`
      );
      setAuditLogs(res.logs);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAuditLoading(false);
    }
  }, [auditFilter]);

  const handleExportAuditLogs = async () => {
    try {
      const response = await fetch(`/api/audit-logs/export?module=${encodeURIComponent(auditFilter)}`, {
        headers: {
          Accept: 'text/csv',
        },
      });
      if (!response.ok) {
        throw new Error('Failed to export audit logs');
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ciphersuite-audit-ledger-${auditFilter}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    void loadMembers();
  }, []);

  useEffect(() => {
    if (tab === 'audit') {
      void loadAuditLogs();
    }
  }, [tab, loadAuditLogs]);

  const toggleNewUserModule = (mod: ModuleKey) => {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ member: UserProfile }>('/api/team', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          password,
          role,
          allowedModules: selectedModules,
        }),
      });
      setMembers((prev) => [...prev, res.member]);
      setFullName('');
      setEmail('');
      setPassword('');
      setNotice(`Added ${res.member.fullName} with ${res.member.allowedModules.length} permitted modules.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleUpdateAccess = async (member: UserProfile, nextRole: UserRole, nextMods: ModuleKey[]) => {
    setError(null);
    try {
      await apiRequest(`/api/team/${member.id}`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole, allowedModules: nextMods }),
      });
      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id ? { ...m, role: nextRole, allowedModules: nextMods } : m
        )
      );
      setNotice(`Updated access permissions for ${member.fullName}.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (member: UserProfile) => {
    setError(null);
    try {
      await apiRequest(`/api/team/${member.id}`, { method: 'DELETE' });
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setNotice(`Removed ${member.fullName} from company workspace.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRevokeAllSessions = async () => {
    setError(null);
    try {
      await apiRequest('/api/auth/logout-all', { method: 'POST' });
      if (onSessionsRevoked) onSessionsRevoked();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="workspace-team workspace-page space-y-6">
      <WorkspaceHeading eyebrow="Workspace settings / Team" title="Good work starts with your people" description="Manage your team, give everyone the right access and keep track of workspace activity." actions={
        <button
          type="button"
          onClick={handleRevokeAllSessions}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-sm font-semibold text-red-700 transition-colors whitespace-nowrap shadow-2xs cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign out all sessions</span>
        </button>
      } />

      <div className="workspace-team-summary"><div><strong>{members.length}</strong><span>Team members</span></div><div><strong>{members.filter(member => member.role === 'admin').length}</strong><span>Administrators</span></div><div><strong>{members.filter(member => member.role === 'manager').length}</strong><span>Managers</span></div><p>One workspace. The right access for everyone.</p></div>
      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white/80 backdrop-blur-md rounded-xl border border-purple-100/60 shadow-xs w-fit">
        <button
          type="button"
          onClick={() => setTab('members')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-all cursor-pointer ${
            tab === 'members'
              ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
              : 'text-slate-600 hover:text-purple-900 hover:bg-purple-50/50 font-semibold'
          }`}
        >
          Team Members ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-all cursor-pointer ${
            tab === 'audit'
              ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
              : 'text-slate-600 hover:text-purple-900 hover:bg-purple-50/50 font-semibold'
          }`}
        >
          Audit log
        </button>
        <button
          type="button"
          onClick={() => setTab('channels')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-all cursor-pointer ${
            tab === 'channels'
              ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
              : 'text-slate-600 hover:text-purple-900 hover:bg-purple-50/50 font-semibold'
          }`}
        >
          Integrations &amp; Channels
        </button>
        <button
          type="button"
          onClick={() => setTab('spam')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-all cursor-pointer ${
            tab === 'spam'
              ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
              : 'text-slate-600 hover:text-purple-900 hover:bg-purple-50/50 font-semibold'
          }`}
        >
          Spam &amp; Domain Guard
        </button>
        <button
          type="button"
          onClick={() => setTab('passkeys')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-all cursor-pointer ${
            tab === 'passkeys'
              ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 text-white font-bold shadow-xs'
              : 'text-slate-600 hover:text-purple-900 hover:bg-purple-50/50 font-semibold'
          }`}
        >
          Passkeys &amp; Security
        </button>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="px-4 py-2.5 rounded border border-[#FECACA] bg-[#FEE2E2] text-sm font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {tab === 'members' ? (
        <>
          {/* Invite New Team Member */}
          <form onSubmit={handleInvite} className="glow-card p-5 space-y-4 rounded-2xl border border-white/80 shadow-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              Add a team member
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="team-name" className="block text-sm font-bold text-slate-900 mb-1">
                  Full name
                </label>
                <input
                  id="team-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Sora Takahashi"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 font-medium focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                />
              </div>
              <div>
                <label htmlFor="team-email" className="block text-sm font-bold text-slate-900 mb-1">
                  Work email
                </label>
                <input
                  id="team-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sora@company.com"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 font-medium focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                />
              </div>
              <div>
                <label htmlFor="team-password" className="block text-sm font-bold text-slate-900 mb-1">
                  Initial password
                </label>
                <input
                  id="team-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 font-medium focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                />
              </div>
              <div>
                <label htmlFor="team-role" className="block text-sm font-bold text-slate-900 mb-1">
                  Role
                </label>
                <select
                  id="team-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                >
                  <optgroup label="Internal Staff Roles">
                    <option value="staff">Staff (Internal)</option>
                    <option value="manager">Manager (Internal)</option>
                    <option value="admin">Administrator (Internal)</option>
                  </optgroup>
                  <optgroup label="Real Estate Stakeholder Roles">
                    <option value="broker">Real Estate Channel Partner / Broker (External Portal)</option>
                    <option value="buyer">Real Estate Allottee / Buyer (External Portal)</option>
                  </optgroup>
                  <optgroup label="Construction Stakeholder Roles">
                    <option value="site_engineer">Construction Site Engineer (Mobile DPR Portal)</option>
                    <option value="vendor_subcontractor">Construction Vendor / Subcontractor (External Portal)</option>
                    <option value="architect_consultant">Construction Architect / Consultant (RFI Portal)</option>
                  </optgroup>
                </select>
              </div>
            </div>

            <div>
              <span className="block font-mono text-sm font-bold text-slate-900 mb-2">
                Departments
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_MODULE_KEYS.map((key) => {
                  const checked = selectedModules.includes(key);
                  const label = MODULE_REGISTRY.find((m) => m.key === key)?.shortLabel ?? key;
                  return (
                    <label
                      key={key}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-sm cursor-pointer transition-colors ${
                        checked
                          ? 'bg-blue-50 border-blue-600 text-blue-900 font-bold'
                          : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400 font-medium'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNewUserModule(key)}
                        className="accent-[#0B1220]"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="btn-rainbow inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-sm font-bold shadow-xs hover:shadow-md cursor-pointer transition-all"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add team member</span>
              </button>
            </div>
          </form>

          {/* Members Directory */}
          <section className="glow-card rounded-2xl overflow-hidden border border-white/80 shadow-xs" aria-label="Company Team Directory">
            {loading ? (
              <div className="p-6 h-24 bg-[#EEF1F4] animate-pulse" />
            ) : (
              <div className="divide-y divide-slate-200">
                {members.map((member) => (
                  <div key={member.id} className="p-5 space-y-3 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-slate-950">
                          {member.fullName}{' '}
                          {member.id === currentUserId && (
                            <span className="font-mono text-sm text-sky-800 font-bold ml-1">(You)</span>
                          )}
                        </div>
                        <div className="font-mono text-sm text-slate-600 font-medium">{member.email}</div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <select
                          aria-label={`Role for ${member.fullName}`}
                          value={member.role}
                          onChange={(e) =>
                            handleUpdateAccess(
                              member,
                              e.target.value as UserRole,
                              member.allowedModules
                            )
                          }
                          className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 shadow-2xs"
                        >
                          <optgroup label="Internal Staff">
                            <option value="admin">Admin (Internal)</option>
                            <option value="manager">Manager (Internal)</option>
                            <option value="staff">Staff (Internal)</option>
                          </optgroup>
                          <optgroup label="Real Estate Portals">
                            <option value="broker">Broker / Channel Partner</option>
                            <option value="buyer">Buyer / Allottee</option>
                          </optgroup>
                          <optgroup label="Construction Portals">
                            <option value="site_engineer">Site Engineer</option>
                            <option value="vendor_subcontractor">Vendor / Subcontractor</option>
                            <option value="architect_consultant">Architect / Consultant</option>
                          </optgroup>
                        </select>
                        {member.id !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => handleDelete(member)}
                            aria-label={`Remove ${member.fullName}`}
                            className="w-8 h-8 rounded-lg border border-red-200 flex items-center justify-center text-red-700 hover:bg-red-50 cursor-pointer shadow-2xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {ALL_MODULE_KEYS.map((key) => {
                        const active = member.allowedModules.includes(key);
                        const label = MODULE_REGISTRY.find((m) => m.key === key)?.shortLabel ?? key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              const next = active
                                ? member.allowedModules.filter((m) => m !== key)
                                : [...member.allowedModules, key];
                              void handleUpdateAccess(member, member.role, next);
                            }}
                            aria-pressed={active}
                            className={`px-2 py-0.5 rounded-md text-sm font-mono border transition-colors cursor-pointer ${
                              active
                                ? 'bg-blue-50 border-blue-600 text-blue-900 font-bold'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 font-medium'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : tab === 'audit' ? (
        /* Audit log Tab */
        <section className="ep-card overflow-hidden bg-white border border-slate-300 shadow-xs" aria-label="Audit log">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldAlert className="w-4 h-4 text-sky-800" aria-hidden="true" />
              <span>Immutable Tenant Security &amp; Mutation Trail ({auditLogs.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="audit-module-filter" className="text-sm font-semibold text-slate-700">
                Filter scope:
              </label>
              <select
                id="audit-module-filter"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900"
              >
                <option value="all">All modules &amp; sign-in</option>
                <option value="security">Sign-in &amp; sessions</option>
                <option value="team">Team &amp; permissions</option>
                <option value="finance">Finance</option>
                <option value="crm">CRM &amp; Sales</option>
                <option value="inventory">Inventory</option>
                <option value="hr">HR</option>
                <option value="recruitment">Recruitment</option>
                <option value="automation">Automation</option>
              </select>
              <button
                type="button"
                onClick={handleExportAuditLogs}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 shadow-2xs hover:bg-slate-50 hover:border-slate-400 active:bg-slate-100 transition-all cursor-pointer"
                title="Download cryptographically sealed CSV audit ledger"
              >
                <Download size={13} className="text-[#445E78]" />
                Export Ledger (CSV)
              </button>
            </div>
          </div>

          {auditLoading ? (
            <div className="p-6 h-28 bg-slate-100 animate-pulse" />
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-700 font-medium">
              No audit events recorded for this filter yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b-2 border-slate-300">
                    <th className="py-2.5 px-4 font-mono text-sm font-bold text-slate-900 uppercase tracking-wider">Timestamp</th>
                    <th className="py-2.5 px-4 font-mono text-sm font-bold text-slate-900 uppercase tracking-wider">Actor</th>
                    <th className="py-2.5 px-4 font-mono text-sm font-bold text-slate-900 uppercase tracking-wider">Action</th>
                    <th className="py-2.5 px-4 font-mono text-sm font-bold text-slate-900 uppercase tracking-wider">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap tabular-nums font-medium">
                        {log.created_at}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="font-bold text-slate-950">{log.actor_name}</span>
                        <span className="font-mono text-sm text-slate-600 font-semibold ml-1.5">
                          {log.actor_role}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-blue-900 font-bold whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900 font-medium">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <BizIntegrationsView initialTab={tab} embedded={true} companyId={companyId} />
      )}
    </div>
  );
}
