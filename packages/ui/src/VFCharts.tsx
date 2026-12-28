import {
  ResponsiveContainer,
  AreaChart as RechartsAreaChart,
  Area,
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { cn } from './utils';

// Custom Enterprise Glassmorphic Tooltip Component
function CustomTooltip({ active, payload, label }: any) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card/95 border border-border p-2 rounded-[4px] shadow-md text-xs space-y-1 min-w-[120px]">
        {label && <p className="font-bold text-foreground pb-1 border-b border-border/60 mb-1">{label}</p>}
        {payload.map((entry: any, index: number) => (
          <div key={`item-${index}`} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-xs shrink-0" style={{ backgroundColor: entry.color || entry.fill }} />
              <span className="text-muted-foreground font-medium">{entry.name}:</span>
            </div>
            <span className="font-mono font-bold text-foreground">{entry.value}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
}

// VFAreaChart Component
export interface VFAreaChartProps {
  data: any[];
  xKey: string;
  dataKeys: { key: string; name: string; color?: string }[];
  height?: number;
  className?: string;
}

export function VFAreaChart({
  data,
  xKey,
  dataKeys,
  height = 240,
  className,
}: VFAreaChartProps) {
  const defaultColors = ['#c2410c', '#059669', '#2563eb', '#d97706', '#475569'];

  return (
    <div className={cn("w-full relative", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsAreaChart data={data} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
          <defs>
            {dataKeys.map((item, idx) => {
              const color = item.color || defaultColors[idx % defaultColors.length];
              return (
                <linearGradient key={item.key} id={`gradient-${item.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={color} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.0} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.4)" vertical={false} />
          <XAxis
            dataKey={xKey}
            stroke="hsl(var(--muted-foreground))"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="hsl(var(--muted-foreground))"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ stroke: 'hsl(var(--muted-foreground) / 0.3)', strokeWidth: 1, strokeDasharray: '3 3' }}
          />
          {dataKeys.map((item, idx) => {
            const color = item.color || defaultColors[idx % defaultColors.length];
            return (
              <Area
                key={item.key}
                type="monotone"
                dataKey={item.key}
                name={item.name}
                stroke={color}
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#gradient-${item.key})`}
              />
            );
          })}
        </RechartsAreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// VFBarChart Component
export interface VFBarChartProps {
  data: any[];
  xKey: string;
  dataKeys: { key: string; name: string; color?: string }[];
  height?: number | string;
  className?: string;
}

export function VFBarChart({
  data,
  xKey,
  dataKeys,
  height = 240,
  className,
}: VFBarChartProps) {
  const defaultColors = ['#c2410c', '#059669', '#2563eb', '#d97706', '#e11d48'];

  return (
    <div className={cn("w-full min-h-[140px] relative", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsBarChart data={data} margin={{ top: 6, right: 6, left: -14, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border) / 0.4)" vertical={false} />
          <XAxis
            dataKey={xKey}
            stroke="hsl(var(--muted-foreground))"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="hsl(var(--muted-foreground))"
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ fill: 'hsl(var(--muted) / 0.25)', radius: 6 }}
          />
          {dataKeys.map((item, idx) => {
            const color = item.color || defaultColors[idx % defaultColors.length];
            return (
              <Bar
                key={item.key}
                dataKey={item.key}
                name={item.name}
                fill={color}
                maxBarSize={38}
                radius={[2, 2, 0, 0]}
              />
            );
          })}
        </RechartsBarChart>
      </ResponsiveContainer>
    </div>
  );
}

// VFPieChart Component (Sharp Square Perimeter Progress Box — matches Dashboard & Statistics gauges)
export interface VFPieChartProps {
  data: { name: string; value: number; color?: string }[];
  height?: number | string;
  className?: string;
  innerRadius?: number;
  outerRadius?: number;
  centerValue?: string | number;
  centerLabel?: string;
}

export function VFPieChart({
  data,
  height = 180,
  className,
  centerValue,
  centerLabel,
}: VFPieChartProps) {
  const defaultColors = ['#c2410c', '#059669', '#2563eb', '#d97706', '#e11d48', '#475569'];
  const nonZero = data.filter((d) => d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  const viewSize = 100;
  const strokeWidth = 10;
  const half = strokeWidth / 2;
  const side = viewSize - strokeWidth;
  const gap = nonZero.length > 1 ? 0.8 : 0;

  let cursor = 0;
  const segments =
    total > 0
      ? nonZero.map((entry, idx) => {
          const pct = (entry.value / total) * 100;
          const visibleLen = Math.max(0.4, pct - gap);
          const seg = {
            key: `${entry.name}-${idx}`,
            color: entry.color || defaultColors[idx % defaultColors.length],
            dashArray: `${visibleLen} ${100 - visibleLen}`,
            dashOffset: -cursor,
            title: `${entry.name}: ${entry.value} (${Math.round(pct)}%)`,
          };
          cursor += pct;
          return seg;
        })
      : [];

  return (
    <div
      className={cn(
        "relative flex items-center justify-center aspect-square max-w-full shrink-0 mx-auto",
        className,
      )}
      style={typeof height === 'number' ? { width: height, height } : { height }}
    >
      <svg viewBox={`0 0 ${viewSize} ${viewSize}`} className="w-full h-full">
        <rect
          x={half}
          y={half}
          width={side}
          height={side}
          rx={3}
          fill="hsl(var(--card))"
          stroke="hsl(var(--border))"
          strokeWidth={strokeWidth}
        />
        {segments.map((seg) => (
          <rect
            key={seg.key}
            x={half}
            y={half}
            width={side}
            height={side}
            rx={3}
            fill="none"
            pathLength={100}
            stroke={seg.color}
            strokeWidth={strokeWidth}
            strokeDasharray={seg.dashArray}
            strokeDashoffset={seg.dashOffset}
            strokeLinecap="butt"
            className="transition-all duration-500"
          >
            <title>{seg.title}</title>
          </rect>
        ))}
      </svg>
      {(centerValue !== undefined || centerLabel) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          {centerValue !== undefined && (
            <span className="text-sm font-bold font-mono tabular-nums text-foreground leading-none">
              {centerValue}
            </span>
          )}
          {centerLabel && (
            <span className="text-[10px] font-medium text-muted-foreground mt-0.5 leading-none">
              {centerLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
