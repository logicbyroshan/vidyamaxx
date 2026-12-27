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

// VFPieChart Component (Sharp Geometric 10x10 Square Waffle Box Chart — zero circles)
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

  // Build 100-tile sharp square matrix proportionally mapped to data segments
  const tiles: { color: string; title: string }[] = [];
  if (total > 0) {
    let allocated = 0;
    const segments = nonZero.map((entry, idx) => {
      const exact = (entry.value / total) * 100;
      const count = idx === nonZero.length - 1 ? Math.max(0, 100 - allocated) : Math.floor(exact);
      allocated += count;
      return {
        count,
        color: entry.color || defaultColors[idx % defaultColors.length],
        title: `${entry.name}: ${entry.value} (${Math.round(exact)}%)`,
      };
    });
    for (const seg of segments) {
      for (let i = 0; i < seg.count && tiles.length < 100; i += 1) {
        tiles.push({ color: seg.color, title: seg.title });
      }
    }
  }
  while (tiles.length < 100) {
    tiles.push({ color: '#e2e8f0', title: 'No Data' });
  }

  return (
    <div
      className={cn(
        "relative flex items-center justify-center aspect-square max-w-full shrink-0 rounded-[4px] border border-border/80 bg-white mx-auto p-1.5",
        className,
      )}
      style={typeof height === 'number' ? { width: height, height } : { height }}
    >
      <div className="grid grid-cols-10 grid-rows-10 gap-[2px] w-full h-full">
        {tiles.slice(0, 100).map((tile, idx) => (
          <div
            key={idx}
            title={tile.title}
            className="rounded-[1px] transition-opacity hover:opacity-80"
            style={{ backgroundColor: tile.color }}
          />
        ))}
      </div>
      {(centerValue !== undefined || centerLabel) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="bg-white/95 border border-border rounded-[3px] px-2 py-1 flex flex-col items-center justify-center text-center shadow-xs">
            {centerValue !== undefined && (
              <span className="text-xs font-bold font-mono tabular-nums text-foreground leading-none">
                {centerValue}
              </span>
            )}
            {centerLabel && (
              <span className="text-[9px] font-semibold text-muted-foreground mt-0.5 leading-none">
                {centerLabel}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
