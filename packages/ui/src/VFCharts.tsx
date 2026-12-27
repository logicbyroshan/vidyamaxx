import {
  ResponsiveContainer,
  AreaChart as RechartsAreaChart,
  Area,
  BarChart as RechartsBarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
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

// VFPieChart Component (Donut with optional centered KPI value/label)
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
  innerRadius = 40,
  outerRadius = 64,
  centerValue,
  centerLabel,
}: VFPieChartProps) {
  const defaultColors = ['#c2410c', '#059669', '#2563eb', '#d97706', '#e11d48', '#475569'];
  const nonZero = data.filter((d) => d.value > 0);
  const chartData = nonZero.length > 0 ? nonZero : [{ name: 'No Data', value: 1, color: '#e2e8f0' }];

  return (
    <div
      className={cn(
        "relative flex items-center justify-center aspect-square max-w-full shrink-0 rounded-[4px] border border-border/70 bg-white mx-auto p-1",
        className,
      )}
      style={typeof height === 'number' ? { width: height, height } : { height }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <RechartsPieChart>
          {nonZero.length > 0 && <Tooltip content={<CustomTooltip />} cursor={false} />}
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            cornerRadius={0}
            paddingAngle={nonZero.length > 1 ? 2 : 0}
            dataKey="value"
            stroke={nonZero.length > 1 ? "hsl(var(--card))" : "none"}
            strokeWidth={nonZero.length > 1 ? 2 : 0}
          >
            {chartData.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={entry.color || defaultColors[index % defaultColors.length]}
              />
            ))}
          </Pie>
        </RechartsPieChart>
      </ResponsiveContainer>
      {(centerValue !== undefined || centerLabel) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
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
