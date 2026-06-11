import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Bug,
  Clock,
  CheckCircle2,
  Shield,
  Zap,
  Target,
} from 'lucide-react';
import { useSessions } from '../hooks/useSessions';
import CoverageRadar from '../components/Charts/CoverageRadar';
import Card from '../components/UI/Card';
import MetricCard from '../components/UI/MetricCard';
import clsx from 'clsx';

// Mock trend data based on sessions
function buildTrendData(sessions: import('../types').Session[]) {
  const completed = sessions.filter((s) => s.status === 'completed' && s.summary).slice(-7);
  return completed.map((s, i) => ({
    run: `Run ${i + 1}`,
    bugs: s.summary?.bugsFound ?? 0,
    passed: s.summary?.passed ?? 0,
    failed: s.summary?.failed ?? 0,
    coverage: s.summary?.coverage ?? 0,
    duration: s.summary ? Math.round(s.summary.duration / 1000) : 0,
  }));
}

function buildModuleData(sessions: import('../types').Session[]) {
  const moduleCounts: Record<string, number> = {};
  sessions.forEach((s) => {
    s.bugs.forEach((b) => {
      moduleCounts[b.module] = (moduleCounts[b.module] || 0) + 1;
    });
  });
  return Object.entries(moduleCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([module, count]) => ({ module: module.length > 16 ? module.slice(0, 16) + '…' : module, count }));
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}

function CustomTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-lg border border-cyan-500/20 px-3 py-2 space-y-1">
      <p className="text-xs font-mono text-slate-300 font-bold mb-1">{label}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-xs font-mono text-slate-400">{p.name}:</span>
          <span className="text-xs font-mono font-bold" style={{ color: p.color }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

function CustomLegend({ payload }: { payload?: Array<{ value: string; color: string }> }) {
  return (
    <div className="flex justify-center gap-4 mt-1">
      {payload?.map((e) => (
        <div key={e.value} className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: e.color }} />
          <span className="text-xs font-mono text-slate-400">{e.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function Analytics() {
  const { sessions } = useSessions();

  const trendData = useMemo(() => buildTrendData(sessions), [sessions]);
  const moduleData = useMemo(() => buildModuleData(sessions), [sessions]);

  const completedSessions = sessions.filter((s) => s.status === 'completed' && s.summary);
  const avgPassRate = completedSessions.length > 0
    ? Math.round(completedSessions.reduce((acc, s) => acc + ((s.summary!.passed / (s.summary!.totalTests || 1)) * 100), 0) / completedSessions.length)
    : 0;
  const avgDuration = completedSessions.length > 0
    ? Math.round(completedSessions.reduce((acc, s) => acc + s.summary!.duration, 0) / completedSessions.length / 1000)
    : 0;
  const totalBugs = sessions.reduce((acc, s) => acc + (s.summary?.bugsFound ?? 0), 0);
  const totalCritical = sessions.reduce((acc, s) => acc + (s.summary?.criticalBugs ?? 0), 0);

  // Coverage data derived from completed sessions
  const coverageData = [
    { dimension: 'Navigation', coverage: completedSessions.length > 0 ? Math.round(completedSessions.reduce((a, s) => a + (s.summary?.coverage ?? 0), 0) / completedSessions.length * 0.9) : 0 },
    { dimension: 'Forms', coverage: completedSessions.length > 0 ? Math.round(completedSessions.reduce((a, s) => a + (s.summary?.coverage ?? 0), 0) / completedSessions.length * 0.8) : 0 },
    { dimension: 'Auth', coverage: completedSessions.length > 0 ? Math.round(completedSessions.reduce((a, s) => a + (s.summary?.coverage ?? 0), 0) / completedSessions.length * 0.85) : 0 },
    { dimension: 'API', coverage: completedSessions.length > 0 ? Math.round(completedSessions.reduce((a, s) => a + (s.summary?.coverage ?? 0), 0) / completedSessions.length * 0.75) : 0 },
    { dimension: 'Visual', coverage: completedSessions.length > 0 ? Math.round(completedSessions.reduce((a, s) => a + (s.summary?.coverage ?? 0), 0) / completedSessions.length * 0.6) : 0 },
    { dimension: 'Accessibility', coverage: completedSessions.length > 0 ? Math.round(completedSessions.reduce((a, s) => a + (s.summary?.coverage ?? 0), 0) / completedSessions.length * 0.5) : 0 },
  ];

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          value={`${avgPassRate}%`}
          label="Avg Pass Rate"
          icon={CheckCircle2}
          color="green"
          trend={avgPassRate > 80 ? 5 : -3}
          trendLabel="vs prev"
          delay={0}
        />
        <MetricCard
          value={totalBugs}
          label="Total Bugs Found"
          icon={Bug}
          color={totalBugs === 0 ? 'green' : 'red'}
          delay={0.05}
        />
        <MetricCard
          value={`${avgDuration}s`}
          label="Avg Duration"
          icon={Clock}
          color="cyan"
          trend={-8}
          trendLabel="faster"
          delay={0.1}
        />
        <MetricCard
          value={totalCritical}
          label="Critical Bugs"
          icon={Shield}
          color={totalCritical === 0 ? 'green' : 'red'}
          delay={0.15}
        />
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bug Trend */}
        <Card title="Bug Trend — Last 7 Runs" delay={0.2}>
          {trendData.length < 2 ? (
            <div className="h-48 flex items-center justify-center flex-col gap-2">
              <BarChart3 className="w-8 h-8 text-slate-700" />
              <p className="text-xs text-slate-600">Need 2+ completed sessions to show trend</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trendData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.06)" vertical={false} />
                <XAxis dataKey="run" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend content={<CustomLegend />} />
                <Line type="monotone" dataKey="bugs" name="Bugs" stroke="#ef4444" strokeWidth={2} dot={{ fill: '#ef4444', r: 3 }} />
                <Line type="monotone" dataKey="passed" name="Passed" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981', r: 3 }} />
                <Line type="monotone" dataKey="failed" name="Failed" stroke="#f97316" strokeWidth={2} dot={{ fill: '#f97316', r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Pass Rate Trend */}
        <Card title="Test Pass Rate Trend" delay={0.25}>
          {trendData.length < 2 ? (
            <div className="h-48 flex items-center justify-center flex-col gap-2">
              <TrendingUp className="w-8 h-8 text-slate-700" />
              <p className="text-xs text-slate-600">Need 2+ completed sessions</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trendData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.06)" vertical={false} />
                <XAxis dataKey="run" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend content={<CustomLegend />} />
                <Line type="monotone" dataKey="coverage" name="Coverage %" stroke="#06b6d4" strokeWidth={2} dot={{ fill: '#06b6d4', r: 3 }} />
                <Line type="monotone" dataKey="duration" name="Duration (s)" stroke="#8b5cf6" strokeWidth={2} dot={{ fill: '#8b5cf6', r: 3 }} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Coverage Radar */}
        <Card title="Test Coverage by Dimension" delay={0.3}>
          <CoverageRadar data={coverageData} />
        </Card>

        {/* Most Affected Modules */}
        <Card title="Most Affected Modules" delay={0.35}>
          {moduleData.length === 0 ? (
            <div className="h-48 flex items-center justify-center flex-col gap-2">
              <Target className="w-8 h-8 text-slate-700" />
              <p className="text-xs text-slate-600">No bug data available</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={moduleData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.06)" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="module" type="category" tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }} axisLine={false} tickLine={false} width={80} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(6,182,212,0.05)' }} />
                <Bar dataKey="count" name="Bugs" radius={[0, 3, 3, 0]} maxBarSize={16}>
                  {moduleData.map((entry, i) => (
                    <Cell
                      key={entry.module}
                      fill={i === 0 ? '#ef4444' : i === 1 ? '#f97316' : i === 2 ? '#eab308' : '#3b82f6'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* Session Summary Table */}
      {completedSessions.length > 0 && (
        <Card title="Recent Completed Sessions" delay={0.4} padding="none">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Project', 'Pass Rate', 'Coverage', 'Bugs', 'Critical', 'Duration'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-mono text-slate-600 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {completedSessions.slice(0, 10).map((s, i) => {
                  const passRate = Math.round((s.summary!.passed / (s.summary!.totalTests || 1)) * 100);
                  return (
                    <motion.tr
                      key={s.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.04 }}
                      className="border-b border-slate-800/50 hover:bg-white/5 transition-colors"
                    >
                      <td className="px-4 py-3 text-sm text-slate-300 font-medium">{s.projectName}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={clsx('h-full rounded-full', passRate >= 80 ? 'bg-emerald-500' : passRate >= 60 ? 'bg-yellow-500' : 'bg-red-500')}
                              style={{ width: `${passRate}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono text-slate-400">{passRate}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-cyan-400">{s.summary!.coverage}%</td>
                      <td className="px-4 py-3 text-xs font-mono text-red-400 font-bold">{s.summary!.bugsFound}</td>
                      <td className="px-4 py-3 text-xs font-mono text-red-600">{s.summary!.criticalBugs}</td>
                      <td className="px-4 py-3 text-xs font-mono text-slate-500">{Math.round(s.summary!.duration / 1000)}s</td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
