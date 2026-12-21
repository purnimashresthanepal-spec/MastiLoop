import React, { useState } from 'react';
import type { CountryDistributionRow, TimeSeriesPoint } from '../../utils/adminLogic';

interface SeriesChartProps {
  title: string;
  subtitle?: string;
  data: TimeSeriesPoint[];
  accentColor?: string;
  variant?: 'area' | 'bar';
  dark?: boolean;
  emptyMessage?: string;
}

export const AdminSeriesChart: React.FC<SeriesChartProps> = ({
  title,
  subtitle,
  data,
  accentColor = '#6C4CF1',
  variant = 'area',
  dark = false,
  emptyMessage = 'No recorded activity in this time range.',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const maxVal = Math.max(1, ...data.map((d) => d.count));

  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900 shadow-2xs';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-600';
  const gridStroke = dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)';

  const w = 520;
  const h = 180;
  const padL = 32;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const getX = (idx: number) =>
    data.length <= 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;
  const getY = (val: number) => padT + innerH - (val / maxVal) * innerH;

  const linePath = data
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.count).toFixed(1)}`)
    .join(' ');
  const areaPath =
    data.length > 0
      ? `${linePath} L ${getX(data.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const labelStride = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className={`rounded-2xl border p-5 ${cardCls}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && <p className={`mt-0.5 text-xs ${mutedCls}`}>{subtitle}</p>}
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums">
            {activePoint ? activePoint.count.toLocaleString() : total.toLocaleString()}
          </p>
          <p className={`text-[11px] font-medium ${mutedCls}`}>
            {activePoint ? activePoint.label : 'Total in range'}
          </p>
        </div>
      </div>

      {data.length === 0 || total === 0 ? (
        <div
          className={`flex h-44 items-center justify-center rounded-xl border border-dashed text-xs ${
            dark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'
          }`}
        >
          {emptyMessage}
        </div>
      ) : (
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="h-48 w-full"
            role="img"
            aria-label={title}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {[0, 0.5, 1].map((step) => {
              const y = padT + innerH - step * innerH;
              return (
                <g key={step}>
                  <line x1={padL} y1={y} x2={w - padR} y2={y} stroke={gridStroke} strokeDasharray="3 3" />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill={dark ? '#94A3B8' : '#64748B'}
                  >
                    {Math.round(step * maxVal)}
                  </text>
                </g>
              );
            })}

            {variant === 'area' ? (
              <>
                <path d={areaPath} fill={accentColor} fillOpacity={dark ? 0.22 : 0.14} />
                <path d={linePath} fill="none" stroke={accentColor} strokeWidth={2.2} strokeLinejoin="round" />
                {data.map((pt, i) => {
                  const cx = getX(i);
                  const cy = getY(pt.count);
                  const isHovered = hoverIdx === i;
                  return (
                    <g key={pt.dateKey}>
                      <rect
                        x={cx - Math.max(8, innerW / Math.max(data.length, 1) / 2)}
                        y={padT}
                        width={Math.max(16, innerW / Math.max(data.length, 1))}
                        height={innerH}
                        fill="transparent"
                        onMouseEnter={() => setHoverIdx(i)}
                      />
                      {(isHovered || data.length <= 14) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isHovered ? 4.5 : 2.5}
                          fill={isHovered ? accentColor : dark ? '#14151D' : '#FFFFFF'}
                          stroke={accentColor}
                          strokeWidth={2}
                        />
                      )}
                    </g>
                  );
                })}
              </>
            ) : (
              data.map((pt, i) => {
                const slot = innerW / Math.max(data.length, 1);
                const bw = Math.max(4, Math.min(28, slot * 0.62));
                const x = padL + i * slot + (slot - bw) / 2;
                const bh = (pt.count / maxVal) * innerH;
                const y = padT + innerH - bh;
                const isHovered = hoverIdx === i;
                return (
                  <rect
                    key={pt.dateKey}
                    x={x}
                    y={y}
                    width={bw}
                    height={Math.max(2, bh)}
                    rx={4}
                    fill={accentColor}
                    fillOpacity={isHovered ? 1 : 0.78}
                    onMouseEnter={() => setHoverIdx(i)}
                  />
                );
              })
            )}

            {data.map((pt, i) => {
              if (i % labelStride !== 0 && i !== data.length - 1) return null;
              const x =
                variant === 'bar'
                  ? padL + (i + 0.5) * (innerW / Math.max(data.length, 1))
                  : getX(i);
              return (
                <text
                  key={`lbl-${pt.dateKey}`}
                  x={x}
                  y={h - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill={dark ? '#94A3B8' : '#64748B'}
                >
                  {pt.label}
                </text>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};

interface CountryBarsProps {
  title: string;
  subtitle?: string;
  rows: CountryDistributionRow[];
  dark?: boolean;
}

export const AdminCountryBars: React.FC<CountryBarsProps> = ({
  title,
  subtitle,
  rows,
  dark = false,
}) => {
  const cardCls = dark
    ? 'border-white/10 bg-[#14151D] text-white'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const trackCls = dark ? 'bg-white/10' : 'bg-slate-100';

  return (
    <div className={`rounded-2xl border p-5 ${cardCls}`}>
      <div className="mb-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        {subtitle && <p className={`mt-0.5 text-xs ${mutedCls}`}>{subtitle}</p>}
      </div>
      {rows.length === 0 ? (
        <div
          className={`flex h-44 items-center justify-center rounded-xl border border-dashed text-xs ${
            dark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'
          }`}
        >
          No country data available yet.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.country} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium">{row.country}</span>
                <span className={`shrink-0 tabular-nums ${mutedCls}`}>
                  {row.count.toLocaleString()} ({row.percentage}%)
                </span>
              </div>
              <div className={`h-2 w-full overflow-hidden rounded-full ${trackCls}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#6C4CF1] to-[#22C7B8] transition-all"
                  style={{ width: `${Math.max(4, row.percentage)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
