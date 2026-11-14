import { useState } from 'react';
import { CapitalSeriesPoint, QuarterPeriod } from '../types/operations';
import { formatCurrency } from '../utils/financeLogic';

interface CapitalChartProps {
  quarter: QuarterPeriod;
  data: CapitalSeriesPoint[];
}

export function CapitalChart({ quarter, data }: CapitalChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [seriesMode, setSeriesMode] = useState<'all' | 'actual_vs_cap'>('all');

  const maxValue = Math.max(
    ...data.flatMap((d) => [d.allocated, d.actual, d.forecast]),
    1
  );
  const chartMax = Math.ceil(maxValue / 1_000_000) * 1_000_000;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(chartMax * t));

  const activePoint = hoveredIndex !== null ? data[hoveredIndex] : data[data.length - 1];
  const variancePct =
    activePoint.allocated > 0
      ? (((activePoint.actual - activePoint.allocated) / activePoint.allocated) * 100).toFixed(1)
      : '0.0';

  return (
    <section className="ep-card flex flex-col" aria-label="Capital Allocation vs Actual Spend">
      <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#111C2C] tracking-[-0.005em]">
            Capital Allocation vs. Actual Spend
          </h2>
          <p className="text-xs text-[#5A6578] mt-0.5">
            {quarter} monthly operating envelope and committed outflows
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded border border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => setSeriesMode('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              seriesMode === 'all'
                ? 'bg-white text-[#0F2A4A] shadow-xs'
                : 'text-[#5A6578] hover:text-[#111C2C]'
            }`}
          >
            With Forecast
          </button>
          <button
            type="button"
            onClick={() => setSeriesMode('actual_vs_cap')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              seriesMode === 'actual_vs_cap'
                ? 'bg-white text-[#0F2A4A] shadow-xs'
                : 'text-[#5A6578] hover:text-[#111C2C]'
            }`}
          >
            Cap vs. Actual
          </button>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-5">
        {/* Selected Month Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
              Period Focus
            </span>
            <span className="font-display text-base font-semibold text-[#111C2C]">
              {activePoint.period} {quarter.split(' ')[1]}
            </span>
          </div>
          <div>
            <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
              Allocated Cap
            </span>
            <span className="font-mono text-base font-semibold tabular-nums text-[#0F2A4A]">
              {formatCurrency(activePoint.allocated, true)}
            </span>
          </div>
          <div>
            <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
              Actual Spend
            </span>
            <span className="font-mono text-base font-semibold tabular-nums text-[#186777]">
              {formatCurrency(activePoint.actual, true)}
            </span>
          </div>
          <div>
            <span className="block font-mono text-[11px] uppercase tracking-[0.04em] text-[#5A6578]">
              Variance to Cap
            </span>
            <span
              className={`font-mono text-base font-semibold tabular-nums ${
                Number(variancePct) > 0 ? 'text-[#D97736]' : 'text-emerald-700'
              }`}
            >
              {variancePct}%
            </span>
          </div>
        </div>

        {/* SVG Bar Chart */}
        <div className="w-full">
          <svg
            viewBox="0 0 600 220"
            className="w-full h-[210px] overflow-visible"
            role="img"
            aria-label={`Bar chart comparing allocated capital and actual spend for ${quarter}`}
          >
            {/* Horizontal grid lines */}
            {ticks.map((tickValue, idx) => {
              const y = 185 - (tickValue / chartMax) * 160;
              return (
                <g key={idx}>
                  <line
                    x1="56"
                    y1={y}
                    x2="584"
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                    strokeDasharray={idx === 0 ? undefined : '3 3'}
                  />
                  <text
                    x="46"
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#5A6578] font-mono text-[10px]"
                  >
                    {tickValue === 0 ? '$0' : `$${(tickValue / 1_000_000).toFixed(1)}M`}
                  </text>
                </g>
              );
            })}

            {/* Month Groups */}
            {data.map((point, idx) => {
              const groupCenter = 148 + idx * 168;
              const barWidth = seriesMode === 'all' ? 32 : 42;
              const gap = 8;

              const allocHeight = (point.allocated / chartMax) * 160;
              const actualHeight = (point.actual / chartMax) * 160;
              const forecastHeight = (point.forecast / chartMax) * 160;

              const totalGroupWidth =
                seriesMode === 'all' ? barWidth * 3 + gap * 2 : barWidth * 2 + gap;
              const startX = groupCenter - totalGroupWidth / 2;
              const isHighlighted = hoveredIndex === idx;

              return (
                <g
                  key={point.period}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className="cursor-pointer"
                >
                  {/* Hover column backdrop */}
                  <rect
                    x={groupCenter - 72}
                    y="16"
                    width="144"
                    height="170"
                    rx="4"
                    fill={isHighlighted ? '#F0F3FF' : 'transparent'}
                  />

                  {/* Allocated Bar */}
                  <rect
                    x={startX}
                    y={185 - allocHeight}
                    width={barWidth}
                    height={allocHeight}
                    rx="3"
                    fill="#0F2A4A"
                  />

                  {/* Actual Bar */}
                  <rect
                    x={startX + barWidth + gap}
                    y={185 - actualHeight}
                    width={barWidth}
                    height={actualHeight}
                    rx="3"
                    fill="#186777"
                  />

                  {/* Forecast Bar */}
                  {seriesMode === 'all' && (
                    <rect
                      x={startX + (barWidth + gap) * 2}
                      y={185 - forecastHeight}
                      width={barWidth}
                      height={forecastHeight}
                      rx="3"
                      fill="#D97736"
                      opacity="0.88"
                    />
                  )}

                  <text
                    x={groupCenter}
                    y="206"
                    textAnchor="middle"
                    className={`font-mono text-[11px] font-medium ${
                      isHighlighted ? 'fill-[#0F2A4A]' : 'fill-[#5A6578]'
                    }`}
                  >
                    {point.period}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-6 text-xs text-[#43474E]">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#0F2A4A] inline-block" aria-hidden="true" />
            <span>Allocated Cap</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-[#186777] inline-block" aria-hidden="true" />
            <span>Actual Spend</span>
          </div>
          {seriesMode === 'all' && (
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#D97736] inline-block" aria-hidden="true" />
              <span>Forecast Target</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
