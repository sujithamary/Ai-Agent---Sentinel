import React from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { Bug } from '../../types';

interface BugSeverityChartProps {
  bugs: Bug[];
}

const SEVERITY_CONFIG = [
  { key: 'Critical', color: '#ef4444', glow: 'rgba(239,68,68,0.4)' },
  { key: 'High', color: '#f97316', glow: 'rgba(249,115,22,0.4)' },
  { key: 'Medium', color: '#eab308', glow: 'rgba(234,179,8,0.4)' },
  { key: 'Low', color: '#3b82f6', glow: 'rgba(59,130,246,0.4)' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: { color: string } }>;
}

function CustomTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const { name, value, payload: { color } } = payload[0];
  return (
    <div className="glass rounded-lg border border-cyan-500/20 px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-xs font-mono text-slate-300">{name}</span>
        <span className="text-xs font-bold font-mono ml-2" style={{ color }}>{value}</span>
      </div>
    </div>
  );
}

interface CustomLegendProps {
  payload?: Array<{ value: string; color: string }>;
}

function CustomLegend({ payload }: CustomLegendProps) {
  return (
    <div className="flex flex-wrap justify-center gap-3 mt-2">
      {payload?.map((entry) => (
        <div key={entry.value} className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: entry.color }} />
          <span className="text-xs font-mono text-slate-400">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

interface LabelProps {
  cx: number;
  cy: number;
  midAngle: number;
  innerRadius: number;
  outerRadius: number;
  percent: number;
  value: number;
}

function CustomLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent, value }: LabelProps) {
  if (percent < 0.08) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="white"
      textAnchor="middle"
      dominantBaseline="central"
      className="text-xs font-mono font-bold"
      fontSize={11}
    >
      {value}
    </text>
  );
}

export default function BugSeverityChart({ bugs = [] }: BugSeverityChartProps) {
  const data = SEVERITY_CONFIG.map((cfg) => ({
    name: cfg.key,
    value: (bugs ?? []).filter((b) => b.severity === cfg.key).length,
    color: cfg.color,
  })).filter((d) => d.value > 0);

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-center">
        <p className="text-sm text-slate-600">No bugs detected</p>
        <p className="text-xs text-slate-700 mt-1">Run a test session to see results</p>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <defs>
          {SEVERITY_CONFIG.map((cfg) => (
            <filter key={cfg.key} id={`glow-${cfg.key}`}>
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          ))}
        </defs>
        <Pie
          data={data}
          cx="50%"
          cy="45%"
          outerRadius={75}
          innerRadius={42}
          paddingAngle={3}
          dataKey="value"
          labelLine={false}
          label={CustomLabel}
        >
          {data.map((entry) => (
            <Cell
              key={entry.name}
              fill={entry.color}
              stroke={entry.color}
              strokeWidth={0}
              opacity={0.9}
            />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend content={<CustomLegend />} />
      </PieChart>
    </ResponsiveContainer>
  );
}
