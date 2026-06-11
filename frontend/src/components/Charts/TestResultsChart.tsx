import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { TestResult } from '../../types';

interface TestResultsChartProps {
  results: TestResult[];
}

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}

function CustomTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-lg border border-cyan-500/20 px-3 py-2 space-y-1">
      <p className="text-xs font-mono text-slate-300 font-bold mb-1">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: p.color }} />
          <span className="text-xs font-mono text-slate-400">{p.name}:</span>
          <span className="text-xs font-mono font-bold" style={{ color: p.color }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

interface LegendProps {
  payload?: Array<{ value: string; color: string }>;
}

function CustomLegend({ payload }: LegendProps) {
  return (
    <div className="flex justify-center gap-4 mt-2">
      {payload?.map((entry) => (
        <div key={entry.value} className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: entry.color }} />
          <span className="text-xs font-mono text-slate-400 capitalize">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function TestResultsChart({ results }: TestResultsChartProps) {
  if (!results?.length) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-center">
        <p className="text-sm text-slate-600">No test results yet</p>
        <p className="text-xs text-slate-700 mt-1">Run a test session to see results</p>
      </div>
    );
  }

  // Group by category — filter out results with no category
  const categories = Array.from(
    new Set(results.map((r) => r.category).filter((c): c is string => typeof c === 'string' && c.length > 0))
  );

  // If no categorised results, fall back to a single "All" bucket
  const data = categories.length > 0
    ? categories.map((cat) => {
        const catResults = results.filter((r) => r.category === cat);
        return {
          category: cat.length > 12 ? cat.slice(0, 12) + '…' : cat,
          pass: catResults.filter((r) => r.status === 'pass').length,
          fail: catResults.filter((r) => r.status === 'fail').length,
          skip: catResults.filter((r) => r.status === 'skip').length,
        };
      })
    : [{
        category: 'All',
        pass: results.filter((r) => r.status === 'pass').length,
        fail: results.filter((r) => r.status === 'fail').length,
        skip: results.filter((r) => r.status === 'skip').length,
      }];

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 5 }} barGap={2}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.06)" vertical={false} />
        <XAxis
          dataKey="category"
          tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(6,182,212,0.05)' }} />
        <Legend content={<CustomLegend />} />
        <Bar dataKey="pass" name="Pass" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={24} />
        <Bar dataKey="fail" name="Fail" fill="#ef4444" radius={[3, 3, 0, 0]} maxBarSize={24} />
        <Bar dataKey="skip" name="Skip" fill="#64748b" radius={[3, 3, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ResponsiveContainer>
  );
}
