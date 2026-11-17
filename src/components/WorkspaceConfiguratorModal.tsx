import { useState } from 'react';
import {
  X,
  Lock,
  Check,
  ShieldCheck,
  Building2,
  ChevronRight,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  DEPARTMENTS,
  DEPARTMENT_ORDER,
  type DepartmentId,
  type GatingMode,
} from '../types/departmentGating';

interface WorkspaceConfiguratorModalProps {
  companyName?: string;
  companySlug?: string;
}

export function WorkspaceConfiguratorModal({ companyName, companySlug }: WorkspaceConfiguratorModalProps = {}) {
  const {
    config,
    configuratorOpen,
    setConfiguratorOpen,
    toggleDepartment,
    setGatingMode,
  } = useWorkspace();

  const [hoveredTile, setHoveredTile] = useState<DepartmentId | null>(null);

  if (!configuratorOpen) return null;

  const enabledCount = config.enabledDepartments.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="configurator-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/30 backdrop-blur-xs animate-in fade-in duration-200"
    >
      {/* Background click to close */}
      <div
        className="absolute inset-0"
        onClick={() => setConfiguratorOpen(false)}
        aria-hidden="true"
      />

      {/* Main 960px Modal Card with 3D Depth */}
      <div
        className="relative w-full max-w-[960px] glow-card rounded-3xl border border-white/90 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] z-10"
      >
        {/* Top Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between bg-white/70 backdrop-blur-xl">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-xs font-semibold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                {companySlug ? `WS-${companySlug.toUpperCase()}` : 'WS-DEMO-8841'}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-medium text-slate-600">
                {companyName || 'Enterprise Workspace (Preview)'}
              </span>
            </div>
            <h2 id="configurator-title" className="text-xl sm:text-2xl font-bold text-slate-900">
              Choose your departments
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Turn on only what your team uses. You can change this later in Settings.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono font-medium text-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Zero-knowledge vault ready</span>
            </span>

            <button
              type="button"
              onClick={() => setConfiguratorOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: Two Columns */}
        <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50/30">
          {/* Left Column: 7 Department Tiles (2/3 width) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-xs">
                DEPARTMENTS
              </span>
              <span className="text-slate-600 font-mono text-xs font-semibold">
                {enabledCount} of 7 selected
              </span>
            </div>

            {/* 3-column / 2-column grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {DEPARTMENT_ORDER.map((deptId) => {
                const dept = DEPARTMENTS[deptId];
                const isEnabled = config.enabledDepartments.includes(deptId);
                const Icon = dept.icon;
                const isHovered = hoveredTile === deptId;

                return (
                  <div
                    key={deptId}
                    onMouseEnter={() => setHoveredTile(deptId)}
                    onMouseLeave={() => setHoveredTile(null)}
                    onClick={() => toggleDepartment(deptId)}
                    className={`relative p-4 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col justify-between min-h-[148px] select-none ${
                      isEnabled
                        ? 'bg-white border-[#2563EB] shadow-sm'
                        : 'bg-white/80 border-slate-200 hover:border-slate-300'
                    }`}
                    style={{
                      transform: isHovered
                        ? 'translateY(-2px) scale(1.01)'
                        : 'translateY(0) scale(1)',
                      boxShadow: isEnabled
                        ? isHovered
                          ? '0 10px 24px -4px rgba(37, 99, 235, 0.12), 0 0 0 1px #2563EB'
                          : '0 4px 12px rgba(37, 99, 235, 0.08), 0 0 0 1px #2563EB'
                        : isHovered
                        ? '0 6px 16px rgba(15, 23, 42, 0.05)'
                        : '0 1px 3px rgba(15, 23, 42, 0.02)',
                    }}
                  >
                    {/* Top Row: Icon & Toggle */}
                    <div className="flex items-center justify-between">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                        style={{
                          backgroundColor: isEnabled ? dept.accentBg : '#F1F5F9',
                          color: isEnabled ? dept.color : '#64748B',
                        }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      {/* Tactile Toggle Switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        aria-label={`Toggle ${dept.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleDepartment(deptId);
                        }}
                        className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-all cursor-pointer ${
                          isEnabled ? 'bg-gradient-to-r from-pink-500 via-purple-600 to-indigo-600 shadow-xs' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${
                            isEnabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Middle: Name & Tagline */}
                    <div className="my-2">
                      <h3 className="font-semibold text-xs text-slate-900 leading-snug">
                        {dept.label}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                        {dept.tagline}
                      </p>
                    </div>

                    {/* Bottom Status Tag */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span
                        className={`font-mono text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          isEnabled
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isEnabled ? 'ON' : 'OFF'}
                      </span>

                      {isEnabled ? (
                        <Check className="w-3.5 h-3.5 text-[#2563EB]" />
                      ) : (
                        <Lock className="w-3 h-3 text-slate-400" />
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Need a department we don't list card */}
              <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-white/50 flex flex-col justify-between min-h-[148px]">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mb-2">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="font-semibold text-xs text-slate-800">
                    Need a department we don’t list?
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Tell us what your team does and we’ll suggest a setup.
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <span>Request Module</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Gating Switch & Live Sidebar Preview (1/3 width) */}
          <div className="lg:col-span-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1">
                When a department is off
              </label>
              <p className="text-xs text-slate-600 mb-2">
                Choose how inactive services appear in your workspace navigation rail.
              </p>

              {/* Segmented Control */}
              <div className="p-1 rounded-xl bg-slate-200/80 border border-slate-300 grid grid-cols-2 gap-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setGatingMode('hide')}
                  className={`py-1.5 px-2 rounded-lg transition-all text-center cursor-pointer ${
                    config.gatingMode === 'hide'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hide unselected
                </button>
                <button
                  type="button"
                  onClick={() => setGatingMode('lock')}
                  className={`py-1.5 px-2 rounded-lg transition-all text-center cursor-pointer ${
                    config.gatingMode === 'lock'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Lock unselected
                </button>
              </div>
            </div>

            {/* Sidebar Preview Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Building2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Northwind Logistics</span>
                </div>
                <span className="font-mono text-xs font-bold uppercase text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                  PREVIEW
                </span>
              </div>

              {/* Enabled Departments List in Preview */}
              <div className="space-y-1">
                {DEPARTMENT_ORDER.filter((id) =>
                  config.enabledDepartments.includes(id)
                ).map((id, index) => {
                  const dept = DEPARTMENTS[id];
                  const Icon = dept.icon;
                  const isActive = index === 0; // Highlight first as active

                  return (
                    <div
                      key={id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{dept.label}</span>
                    </div>
                  );
                })}
              </div>

              {/* Locked Departments in Preview (if 'lock' mode) */}
              {config.gatingMode === 'lock' && (
                <>
                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-xs font-mono uppercase font-bold tracking-wider text-slate-600 block px-2 mb-1">
                      LOCKED
                    </span>
                    <div className="space-y-1">
                      {DEPARTMENT_ORDER.filter(
                        (id) => !config.enabledDepartments.includes(id)
                      ).map((id) => {
                        const dept = DEPARTMENTS[id];
                        const Icon = dept.icon;

                        return (
                          <div
                            key={id}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-600"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{dept.label}</span>
                            </div>
                            <span className="text-xs font-semibold text-[#2563EB] flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" />
                              <span>Enable</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-600">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              <strong>{enabledCount} of 7</strong> departments enabled
            </span>
            <div className="hidden sm:flex gap-1 ml-2">
              {DEPARTMENT_ORDER.map((id) => (
                <div
                  key={id}
                  className={`w-3.5 h-1 rounded-full ${
                    config.enabledDepartments.includes(id)
                      ? 'bg-gradient-to-r from-pink-500 to-indigo-600'
                      : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfiguratorOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setConfiguratorOpen(false)}
              className="btn-rainbow px-5 py-2 rounded-xl text-xs font-bold shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>Save workspace</span>
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
