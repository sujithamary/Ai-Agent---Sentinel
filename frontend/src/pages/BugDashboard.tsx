import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bug,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  AlertCircle,
  Info,
  Minus,
  Code,
  ListChecks,
  Lightbulb,
  Image,
  Terminal,
  Network,
  Clock,
  BarChart3,
} from 'lucide-react';
import { format } from 'date-fns';
import Badge from '../components/UI/Badge';
import Card from '../components/UI/Card';
import BugSeverityChart from '../components/Charts/BugSeverityChart';
import { assetUrl } from '../api/client';
import type { Bug as BugType, BugSeverity, TestResult } from '../types';
import clsx from 'clsx';

interface BugDashboardProps {
  socketData: {
    bugs: BugType[];
    testResults: TestResult[];
    executionSummary: import('../types').ExecutionSummary | null;
  };
}

const SEVERITY_ICONS = {
  Critical: AlertCircle,
  High: AlertTriangle,
  Medium: Info,
  Low: Minus,
};

const SEVERITY_COLORS = {
  Critical: 'text-red-400',
  High: 'text-orange-400',
  Medium: 'text-yellow-400',
  Low: 'text-blue-400',
};

const SEVERITY_BG = {
  Critical: 'bg-red-500/10 border-red-500/30',
  High: 'bg-orange-500/10 border-orange-500/30',
  Medium: 'bg-yellow-500/10 border-yellow-500/30',
  Low: 'bg-blue-500/10 border-blue-500/30',
};

const ALL_SEVERITIES: BugSeverity[] = ['Critical', 'High', 'Medium', 'Low'];

function ConfidenceBar({ value }: { value: number }) {
  // AI returns confidence as 0–100; guard against 0–1 float values too
  const pct = Math.round(value > 1 ? value : value * 100);
  const color = pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-orange-500' : pct >= 50 ? 'bg-yellow-500' : 'bg-blue-500';
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={clsx('h-full rounded-full', color)}
        />
      </div>
      <span className="text-xs font-mono text-slate-400 w-9 text-right">{pct}%</span>
    </div>
  );
}

function BugCard({ bug }: { bug: BugType }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = SEVERITY_ICONS[bug.severity];
  const colorClass = SEVERITY_COLORS[bug.severity];
  const bgClass = SEVERITY_BG[bug.severity];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={clsx('glass rounded-xl border overflow-hidden transition-all duration-200', bgClass)}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded((p) => !p)}
        className="w-full flex items-start gap-4 p-4 text-left hover:bg-white/5 transition-colors"
      >
        <div className={clsx('p-2 rounded-lg flex-shrink-0 mt-0.5', bgClass.split(' ')[0], 'border', bgClass.split(' ')[1])}>
          <Icon className={clsx('w-4 h-4', colorClass)} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge variant={bug.severity} size="sm" />
            <span className="text-xs font-mono text-slate-600">{bug.id}</span>
            <span className="text-xs font-mono text-slate-600">·</span>
            <span className="text-xs font-mono text-slate-500">{bug.category}</span>
          </div>
          <p className="text-sm font-semibold text-slate-200 mb-1 truncate">{bug.description}</p>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Code className="w-3 h-3" />
              {bug.module}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {format(new Date(bug.timestamp), 'HH:mm:ss')}
            </span>
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span>Confidence</span>
              <div className="flex-1 max-w-24">
                <ConfidenceBar value={bug.confidence} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex-shrink-0 ml-2">
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </div>
      </button>

      {/* Expanded details */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="border-t border-white/5 overflow-hidden"
          >
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Repro Steps */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Reproduction Steps</span>
                </div>
                <ol className="space-y-1">
                  {bug.reproSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                      <span className="text-cyan-600 font-mono flex-shrink-0">{i + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Expected vs Actual */}
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-mono text-slate-500 uppercase tracking-wider mb-1">Expected</div>
                  <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2 leading-relaxed">
                    {bug.expected}
                  </p>
                </div>
                <div>
                  <div className="text-xs font-mono text-slate-500 uppercase tracking-wider mb-1">Actual</div>
                  <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-2 leading-relaxed">
                    {bug.actual}
                  </p>
                </div>
              </div>

              {/* Hypothesis */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Lightbulb className="w-3.5 h-3.5 text-yellow-400" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">AI Hypothesis</span>
                </div>
                <p className="text-xs text-yellow-300/80 bg-yellow-500/5 border border-yellow-500/15 rounded-lg p-3 leading-relaxed">
                  {bug.hypothesis}
                </p>
              </div>

              {/* Suggestion */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Lightbulb className="w-3.5 h-3.5 text-blue-400" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Suggested Fix</span>
                </div>
                <p className="text-xs text-blue-300/80 bg-blue-500/5 border border-blue-500/15 rounded-lg p-3 leading-relaxed">
                  {bug.suggestion}
                </p>
              </div>

              {/* Console Logs */}
              {bug.consoleLogs.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Terminal className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Console Logs</span>
                  </div>
                  <div className="bg-gray-950 rounded-lg p-2 space-y-1 max-h-24 overflow-y-auto">
                    {bug.consoleLogs.map((log, i) => (
                      <div key={i} className="text-xs font-mono text-slate-500">{log}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Network Errors */}
              {bug.networkErrors.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Network className="w-3.5 h-3.5 text-red-400" />
                    <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Network Errors</span>
                  </div>
                  <div className="bg-gray-950 rounded-lg p-2 space-y-1 max-h-24 overflow-y-auto">
                    {bug.networkErrors.map((err, i) => (
                      <div key={i} className="text-xs font-mono text-red-500">{err}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Screenshot */}
              {bug.screenshot && (
                <div className="md:col-span-2">
                  <div className="flex items-center gap-1.5 mb-2">
                    <Image className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Screenshot</span>
                  </div>
                  <img
                    src={assetUrl(bug.screenshot)}
                    alt="Bug screenshot"
                    className="rounded-lg w-full max-h-48 object-cover border border-slate-700"
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function BugDashboard({ socketData }: BugDashboardProps) {
  const { bugs } = socketData;
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<BugSeverity | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const categories = useMemo(() => {
    const cats = Array.from(new Set(bugs.map((b) => b.category)));
    return ['All', ...cats];
  }, [bugs]);

  const filteredBugs = useMemo(() => {
    return bugs.filter((bug) => {
      if (severityFilter !== 'All' && bug.severity !== severityFilter) return false;
      if (categoryFilter !== 'All' && bug.category !== categoryFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          bug.description.toLowerCase().includes(q) ||
          bug.module.toLowerCase().includes(q) ||
          bug.category.toLowerCase().includes(q) ||
          bug.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bugs, severityFilter, categoryFilter, searchQuery]);

  const counts = useMemo(() => ({
    Critical: bugs.filter((b) => b.severity === 'Critical').length,
    High: bugs.filter((b) => b.severity === 'High').length,
    Medium: bugs.filter((b) => b.severity === 'Medium').length,
    Low: bugs.filter((b) => b.severity === 'Low').length,
  }), [bugs]);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Summary Stats */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div
          className={clsx(
            'glass rounded-xl border p-4 text-center cursor-pointer transition-all',
            severityFilter === 'All' ? 'border-cyan-500/40 bg-cyan-500/10' : 'border-cyan-500/15 hover:border-cyan-500/30'
          )}
          onClick={() => setSeverityFilter('All')}
        >
          <div className="text-2xl font-bold font-mono text-slate-200">{bugs.length}</div>
          <div className="text-xs text-slate-500 font-mono mt-0.5">TOTAL</div>
        </div>
        {ALL_SEVERITIES.map((sev) => {
          const Icon = SEVERITY_ICONS[sev];
          const colorClass = SEVERITY_COLORS[sev];
          const bgBorderClass = SEVERITY_BG[sev];
          return (
            <div
              key={sev}
              className={clsx(
                'glass rounded-xl border p-4 text-center cursor-pointer transition-all',
                severityFilter === sev ? bgBorderClass : 'border-slate-700/30 hover:border-slate-600/50'
              )}
              onClick={() => setSeverityFilter(sev)}
            >
              <div className={clsx('text-2xl font-bold font-mono', colorClass)}>{counts[sev]}</div>
              <div className="text-xs text-slate-500 font-mono mt-0.5 flex items-center justify-center gap-1">
                <Icon className="w-3 h-3" />
                {sev.toUpperCase()}
              </div>
            </div>
          );
        })}
      </motion.div>

      {/* Content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Bug list */}
        <div className="lg:col-span-2 space-y-3">
          {/* Filters */}
          <div className="flex gap-2 flex-wrap">
            <div className="flex-1 relative min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <input
                type="text"
                placeholder="Search bugs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-900/60 border border-slate-700/50 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-300 placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 font-mono"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-slate-900/60 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-slate-400 focus:outline-none focus:border-cyan-500/50 font-mono"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Results count */}
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-600" />
            <span className="text-xs text-slate-600 font-mono">
              Showing {filteredBugs.length} of {bugs.length} bugs
            </span>
          </div>

          {/* Bug cards */}
          <div className="space-y-3">
            {filteredBugs.length === 0 ? (
              <div className="glass rounded-xl border border-cyan-500/10 p-12 text-center">
                <Bug className="w-10 h-10 text-slate-700 mx-auto mb-3" />
                <p className="text-sm text-slate-600">
                  {bugs.length === 0 ? 'No bugs detected yet' : 'No bugs match your filters'}
                </p>
                <p className="text-xs text-slate-700 mt-1">
                  {bugs.length === 0 ? 'Run a test session to discover bugs' : 'Try adjusting your search criteria'}
                </p>
              </div>
            ) : (
              <AnimatePresence>
                {filteredBugs.map((bug, i) => (
                  <motion.div
                    key={bug.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                  >
                    <BugCard bug={bug} />
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* Bug Severity Chart */}
          <Card title="Severity Distribution" glow="none" delay={0.2}>
            <BugSeverityChart bugs={bugs} />
          </Card>

          {/* Top modules */}
          {bugs.length > 0 && (
            <Card title="Affected Modules" delay={0.3}>
              <div className="space-y-2">
                {Object.entries(
                  bugs.reduce<Record<string, number>>((acc, b) => {
                    acc[b.module] = (acc[b.module] || 0) + 1;
                    return acc;
                  }, {})
                )
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 6)
                  .map(([module, count]) => (
                    <div key={module} className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-400 truncate flex-1">{module}</span>
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 rounded-full bg-cyan-500/30 overflow-hidden" style={{ width: '60px' }}>
                          <div
                            className="h-full bg-cyan-500 rounded-full"
                            style={{ width: `${(count / bugs.length) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono text-cyan-400 w-5 text-right">{count}</span>
                      </div>
                    </div>
                  ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
