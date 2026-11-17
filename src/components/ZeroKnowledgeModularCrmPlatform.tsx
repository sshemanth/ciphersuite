import { useState } from 'react';
import {
  ShieldCheck,
  Search,
  Bell,
  SlidersHorizontal,
  ChevronDown,
  Lock,
  Menu,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  DEPARTMENTS,
  DEPARTMENT_ORDER,
  type DepartmentId,
} from '../types/departmentGating';
import { CipherLogo } from './CipherLogo';
import { ExecutiveCommandDashboard } from './ExecutiveCommandDashboard';
import { SalesDepartmentView } from './SalesDepartmentView';
import { WorkspaceConfiguratorModal } from './WorkspaceConfiguratorModal';

export function ZeroKnowledgeModularCrmPlatform() {
  const {
    config,
    activeDepartment,
    setActiveDepartment,
    enableDepartment,
    setConfiguratorOpen,
  } = useWorkspace();

  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  const enabledDepartments = DEPARTMENT_ORDER.filter((id) =>
    config.enabledDepartments.includes(id)
  );

  const lockedDepartments = DEPARTMENT_ORDER.filter(
    (id) => !config.enabledDepartments.includes(id)
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex antialiased">
      {/* 1. LEFT NAVIGATION RAIL (240px Wide, Crisp Pure White #FFFFFF) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white border-r border-[#E2E8F0] flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
          mobileRailOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo & Workspace Title */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CipherLogo className="w-7 h-7" showText={false} />
              <div>
                <span className="font-bold text-sm tracking-tight text-slate-900 block leading-tight">
                  CipherSuite
                </span>
                <span className="text-[11px] font-medium text-slate-500 truncate block max-w-[130px]">
                  Northwind Logistics
                </span>
              </div>
            </div>
          </div>

          {/* Navigation Links Scrollable Area */}
          <div className="p-3 flex-1 overflow-y-auto space-y-6">
            {/* Active Departments Section */}
            <div>
              <div className="px-2 mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">
                  DEPARTMENTS
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {enabledDepartments.length} of 7
                </span>
              </div>

              <div className="space-y-1">
                {enabledDepartments.map((deptId) => {
                  const dept = DEPARTMENTS[deptId];
                  const Icon = dept.icon;
                  const isActive = activeDepartment === deptId;

                  return (
                    <button
                      key={deptId}
                      type="button"
                      onClick={() => {
                        setActiveDepartment(deptId);
                        setMobileRailOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#EFF6FF] text-[#2563EB] shadow-2xs'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-[#2563EB]' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{dept.label}</span>
                      </div>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gated / Locked Departments Section (Shown in 'lock' mode) */}
            {config.gatingMode === 'lock' && lockedDepartments.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="px-2 mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">
                    LOCKED
                  </span>
                  <Lock className="w-3 h-3 text-slate-400" />
                </div>

                <div className="space-y-1">
                  {lockedDepartments.map((deptId) => {
                    const dept = DEPARTMENTS[deptId];
                    const Icon = dept.icon;

                    return (
                      <div
                        key={deptId}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-slate-400 opacity-80 hover:opacity-100 transition-opacity"
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="truncate">{dept.label}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => enableDepartment(deptId)}
                          className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Enable
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Rail Footer */}
          <div className="p-3 border-t border-slate-100 space-y-1 bg-slate-50/50">
            <button
              type="button"
              onClick={() => setConfiguratorOpen(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-400" />
              <span>Workspace Configurator</span>
            </button>

            <div className="px-3 py-2 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>v4.12 Light UI</span>
              <span className="text-emerald-700 font-semibold">• E2EE</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile backdrop */}
      {mobileRailOpen && (
        <div
          className="fixed inset-0 bg-slate-900/20 backdrop-blur-2xs z-30 lg:hidden"
          onClick={() => setMobileRailOpen(false)}
        />
      )}

      {/* 2. MAIN APPLICATION CONTENT WRAPPER (Shifted 240px on Desktop) */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen">
        {/* Top Header Bar (64px Height, Frosted White Glass) */}
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileRailOpen(true)}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Open navigation drawer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Breadcrumb / Title & Sandbox Label */}
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-bold text-2xs uppercase tracking-wider">
                Preview Sandbox
              </span>
              <span>/</span>
              <span>Workspace</span>
              <span>/</span>
              <span className="text-slate-900 font-semibold">
                {DEPARTMENTS[activeDepartment]?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          {/* Middle: Global Search */}
          <div className="flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search deals, invoices, tickets... ⌘K"
                className="w-full h-9 pl-9 pr-4 rounded-xl border border-slate-200 bg-slate-50/60 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] transition-colors"
              />
            </div>
          </div>

          {/* Right Header Status Stack */}
          <div className="flex items-center gap-3">
            {/* Zero-Knowledge Vault Unlocked Badge */}
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono font-medium text-emerald-800 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Vault unlocked</span>
              <span className="text-emerald-500">•</span>
              <span className="text-emerald-700 font-bold">
                {config.encryptionStatus.keyFingerprint}
              </span>
            </div>

            <button
              type="button"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer relative"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] absolute top-2 right-2" />
            </button>

            {/* User Avatar */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#EFF6FF] border border-[#2563EB]/20 text-[#2563EB] font-bold text-xs flex items-center justify-center">
                PR
              </div>
              <div className="hidden xl:block text-left text-xs leading-tight">
                <span className="font-semibold text-slate-900 block">
                  Priya Raman
                </span>
                <span className="text-slate-500 text-[11px] block">
                  Head of Operations
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Dynamic View Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeDepartment === 'sales' ? (
            <SalesDepartmentView />
          ) : (
            <ExecutiveCommandDashboard />
          )}
        </main>
      </div>

      {/* 3. WORKSPACE CONFIGURATOR MODAL */}
      <WorkspaceConfiguratorModal />
    </div>
  );
}
