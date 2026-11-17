import { useState } from 'react';
import {
  TrendingUp,
  Receipt,
  Users,
  Boxes,
  Lock,
  ArrowUpRight,
  ShieldCheck,
  Search,
  SlidersHorizontal,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  DEPARTMENTS,
  DEPARTMENT_ORDER,
  type DepartmentId,
} from '../types/departmentGating';

export function ExecutiveCommandDashboard() {
  const {
    config,
    setActiveDepartment,
    enableDepartment,
    setConfiguratorOpen,
  } = useWorkspace();

  const [hoveredKpi, setHoveredKpi] = useState<DepartmentId | null>(null);

  const enabledDepartments = DEPARTMENT_ORDER.filter((id) =>
    config.enabledDepartments.includes(id)
  );

  const lockedDepartments = DEPARTMENT_ORDER.filter(
    (id) => !config.enabledDepartments.includes(id)
  );

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Good morning, Priya
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tuesday 17 November · {enabledDepartments.length} active departments in Northwind Logistics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setConfiguratorOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <span>Configure Departments</span>
          </button>
        </div>
      </div>

      {/* Floating 3D-Elevated KPI Cards Row */}
      <div
        className={`grid gap-4 ${
          enabledDepartments.length <= 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : enabledDepartments.length === 3
            ? 'grid-cols-1 sm:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {enabledDepartments.map((deptId) => {
          const dept = DEPARTMENTS[deptId];
          const Icon = dept.icon;
          const isHovered = hoveredKpi === deptId;

          return (
            <div
              key={deptId}
              onMouseEnter={() => setHoveredKpi(deptId)}
              onMouseLeave={() => setHoveredKpi(null)}
              onClick={() => setActiveDepartment(deptId)}
              className="relative p-5 rounded-2xl bg-white border border-slate-200 transition-all duration-200 cursor-pointer flex flex-col justify-between"
              style={{
                transform: isHovered
                  ? 'translateY(-3px) scale(1.01)'
                  : 'translateY(0) scale(1)',
                boxShadow: isHovered
                  ? '0 12px 28px -6px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(37, 99, 235, 0.2)'
                  : '0 4px 16px rgba(15, 23, 42, 0.03)',
              }}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    {dept.label}
                  </span>
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: dept.accentBg, color: dept.color }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div className="flex items-baseline justify-between mt-1">
                  <div className="text-2xl font-bold font-display text-slate-900 tracking-tight">
                    {dept.kpiValue || '—'}
                  </div>
                  {dept.kpiChange && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                      <span>{dept.kpiChange}</span>
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-500 mt-1 font-medium">
                  {dept.kpiLabel}
                </p>
              </div>

              {/* Sparkline Visual Simulation */}
              <div className="pt-4 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                <span>View workspace</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Two-Column Chart & Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Cols: Revenue & Collections Chart Card */}
        <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Revenue vs Collections
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Last 6 months across all active departments
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                  <span>Invoiced (A$)</span>
                </span>
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
                  <span>Collected (A$)</span>
                </span>
              </div>
            </div>

            {/* Simulated Clean Chart Canvas */}
            <div className="py-6 space-y-4">
              <div className="h-44 w-full flex items-end justify-between gap-3 px-2 pt-4">
                {[
                  { month: 'Jun', invoiced: 210, collected: 195 },
                  { month: 'Jul', invoiced: 260, collected: 240 },
                  { month: 'Aug', invoiced: 245, collected: 238 },
                  { month: 'Sep', invoiced: 310, collected: 290 },
                  { month: 'Oct', invoiced: 365, collected: 340 },
                  { month: 'Nov', invoiced: 412, collected: 388 },
                ].map((item) => (
                  <div
                    key={item.month}
                    className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                  >
                    <div className="w-full flex items-end justify-center gap-1.5 h-36">
                      <div
                        className="w-4 sm:w-6 bg-[#2563EB]/80 hover:bg-[#2563EB] rounded-t-sm transition-all"
                        style={{ height: `${(item.invoiced / 450) * 100}%` }}
                        title={`Invoiced: A$${item.invoiced}k`}
                      />
                      <div
                        className="w-4 sm:w-6 bg-[#059669]/80 hover:bg-[#059669] rounded-t-sm transition-all"
                        style={{ height: `${(item.collected / 450) * 100}%` }}
                        title={`Collected: A$${item.collected}k`}
                      />
                    </div>
                    <span className="text-[11px] font-mono font-medium text-slate-500">
                      {item.month}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Metric Summary Footer */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-4 text-center">
            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                REALIZED INFLOW
              </span>
              <span className="font-bold text-sm sm:text-base text-slate-900 font-display">
                A$1,624,300
              </span>
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                COLLECTION RATE
              </span>
              <span className="font-bold text-sm sm:text-base text-emerald-600 font-display">
                94.2%
              </span>
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                OVERDUE BALANCE
              </span>
              <span className="font-bold text-sm sm:text-base text-amber-600 font-display">
                A$38,900
              </span>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: Recent Cross-Department Activity */}
        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h3 className="font-bold text-sm text-slate-900">Recent Activity</h3>
              <span className="text-[10px] font-mono font-semibold uppercase text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                Today
              </span>
            </div>

            <div className="space-y-3">
              {[
                {
                  title: 'Invoice INV-2026-0418 paid',
                  sub: 'Harbour Freight Co · A$18,400',
                  time: '12m ago',
                  tag: 'Finance',
                },
                {
                  title: 'Deal moved to Negotiation',
                  sub: 'Coastal Cold Chain · A$96,000',
                  time: '45m ago',
                  tag: 'Sales',
                },
                {
                  title: 'Ticket #4821 escalated',
                  sub: 'Brightline Retail · Response due 2h',
                  time: '1h ago',
                  tag: 'Support',
                },
                {
                  title: 'Stock below reorder point',
                  sub: 'Pallet wrap 500mm · Warehouse 2',
                  time: '2h ago',
                  tag: 'Operations',
                },
                {
                  title: 'Quote Q-1182 sent',
                  sub: 'Meridian Mining Services',
                  time: '3h ago',
                  tag: 'Sales',
                },
              ].map((item, index) => (
                <div
                  key={index}
                  className="p-2.5 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {item.title}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-2">
                      {item.time}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[11px] text-slate-500 truncate">
                      {item.sub}
                    </span>
                    <span className="text-[9px] font-mono uppercase tracking-wider text-slate-400">
                      {item.tag}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 mt-3 text-center">
            <button
              type="button"
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              View all activity
            </button>
          </div>
        </div>
      </div>

      {/* Locked Departments Strip (if in 'lock' mode and there are locked depts) */}
      {config.gatingMode === 'lock' && lockedDepartments.length > 0 && (
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Locked departments
              </h3>
              <p className="text-xs text-slate-500">
                {lockedDepartments.length} departments off · admins can enable them in single click
              </p>
            </div>
            <span className="font-mono text-xs text-slate-400">
              Workspace Access Control
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lockedDepartments.map((deptId) => {
              const dept = DEPARTMENTS[deptId];
              const Icon = dept.icon;

              return (
                <div
                  key={deptId}
                  className="relative p-5 rounded-2xl bg-white/70 border border-slate-200/90 backdrop-blur-xs flex flex-col justify-between min-h-[150px] shadow-2xs"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="p-1 rounded-md bg-amber-50 text-amber-700">
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    </div>

                    <h4 className="font-semibold text-sm text-slate-800">
                      {dept.label}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {dept.description}
                    </p>
                  </div>

                  <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-mono text-slate-400">
                      Gated Module
                    </span>
                    <button
                      type="button"
                      onClick={() => enableDepartment(deptId)}
                      className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <span>Enable module</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
