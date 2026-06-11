import React from 'react';
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

interface CoverageData {
  dimension: string;
  coverage: number;
  fullMark?: number;
}

interface CoverageRadarProps {
  data?: CoverageData[];
  className?: string;
}

const DEFAULT_DATA: CoverageData[] = [
  { dimension: 'Navigation', coverage: 0, fullMark: 100 },
  { dimension: 'Forms', coverage: 0, fullMark: 100 },
  { dimension: 'Auth', coverage: 0, fullMark: 100 },
  { dimension: 'API', coverage: 0, fullMark: 100 },
  { dimension: 'Visual', coverage: 0, fullMark: 100 },
  { dimension: 'Accessibility', coverage: 0, fullMark: 100 },
];

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: CoverageData }>;
}

function CustomTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const entry = payload[0];
  return (
    <div className="glass rounded-lg border border-cyan-500/20 px-3 py-2">
      <p className="text-xs font-mono text-cyan-400 font-bold">{entry.payload.dimension}</p>
      <p className="text-xs font-mono text-slate-300 mt-0.5">
        Coverage: <span className="text-cyan-400 font-bold">{entry.value}%</span>
      </p>
    </div>
  );
}

export default function CoverageRadar({ data = DEFAULT_DATA, className }: CoverageRadarProps) {
  return (
    <ResponsiveContainer width="100%" height={220} className={className}>
      <RadarChart data={data} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
        <defs>
          <linearGradient id="radarGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.1} />
          </linearGradient>
        </defs>
        <PolarGrid
          stroke="rgba(6,182,212,0.1)"
          gridType="polygon"
        />
        <PolarAngleAxis
          dataKey="dimension"
          tick={{
            fill: '#64748b',
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
          }}
        />
        <PolarRadiusAxis
          angle={30}
          domain={[0, 100]}
          tick={{ fill: '#334155', fontSize: 8 }}
          axisLine={false}
          tickLine={false}
        />
        <Radar
          name="Coverage"
          dataKey="coverage"
          stroke="#06b6d4"
          fill="url(#radarGradient)"
          strokeWidth={2}
          dot={{ fill: '#06b6d4', r: 3, strokeWidth: 0 }}
        />
        <Tooltip content={<CustomTooltip />} />
      </RadarChart>
    </ResponsiveContainer>
  );
}
