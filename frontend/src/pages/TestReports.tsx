import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  CheckCircle2,
  XCircle,
  SkipForward,
  Clock,
  Download,
  ChevronDown,
  ChevronUp,
  Image,
  Search,
  Timer,
} from 'lucide-react';
import { format } from 'date-fns';
import Badge from '../components/UI/Badge';
import Card from '../components/UI/Card';
import MetricCard from '../components/UI/MetricCard';
import TestResultsChart from '../components/Charts/TestResultsChart';
import { assetUrl } from '../api/client';
import type { TestResult, ExecutionSummary } from '../types';
import clsx from 'clsx';

interface TestReportsProps {
  socketData: {
    testResults: TestResult[];
    executionSummary: ExecutionSummary | null;
    bugs: import('../types').Bug[];
  };
}

const STATUS_ICONS = {
  pass: CheckCircle2,
  fail: XCircle,
  skip: SkipForward,
  running: Clock,
};

const STATUS_COLORS = {
  pass: 'text-emerald-400',
  fail: 'text-red-400',
  skip: 'text-slate-500',
  running: 'text-cyan-400',
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  return (
    <motion.span
      key={value}
      initial={{ opacity: 0, y: -10, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4 }}
      className={className}
    >
      {value}
    </motion.span>
  );
}

function TestRow({ result, index }: { result: TestResult; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = STATUS_ICONS[result.status] ?? Clock;
  const colorClass = STATUS_COLORS[result.status] ?? 'text-slate-400';

  return (
    <>
      <motion.tr
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: index * 0.03 }}
        onClick={() => setExpanded((p) => !p)}
        className="border-b border-slate-800/50 hover:bg-white/5 cursor-pointer transition-colors"
      >
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <Icon className={clsx('w-4 h-4 flex-shrink-0', colorClass)} />
            <span className="text-sm text-slate-300 font-medium">{result.testName}</span>
          </div>
        </td>
        <td className="px-4 py-3">
          <span className="text-xs font-mono text-slate-500 bg-slate-800/60 px-2 py-1 rounded-md">
            {result.category ?? '—'}
          </span>
        </td>
        <td className="px-4 py-3">
          <Badge variant={result.status} size="sm" />
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1.5">
            <Timer className="w-3 h-3 text-slate-600" />
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {formatDuration(result.duration)}
            </span>
          </div>
        </td>
        <td className="px-4 py-3">
          {result.screenshot ? (
            <div className="w-10 h-7 rounded overflow-hidden border border-slate-700">
              <img src={assetUrl(result.screenshot)} alt="Screenshot" className="w-full h-full object-cover" />
            </div>
          ) : (
            <span className="text-xs text-slate-700 font-mono">—</span>
          )}
        </td>
        <td className="px-4 py-3">
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </td>
      </motion.tr>

      <AnimatePresence>
        {expanded && (
          <motion.tr
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            key={`${result.testId}-expanded`}
          >
            <td colSpan={6} className="bg-slate-900/40 px-4 py-3 border-b border-slate-800/50">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-mono text-slate-600 mb-1">Test ID</div>
                  <code className="text-xs text-slate-400">{result.testId}</code>
                  {result.error && (
                    <div className="mt-3">
                      <div className="text-xs font-mono text-red-500 mb-1">Error</div>
                      <pre className="text-xs text-red-400/80 bg-red-500/5 border border-red-500/15 rounded-lg p-3 overflow-auto max-h-32">
                        {result.error}
                      </pre>
                    </div>
                  )}
                </div>
                {result.screenshot && (
                  <div>
                    <div className="text-xs font-mono text-slate-600 mb-2 flex items-center gap-1.5">
                      <Image className="w-3 h-3" />
                      Screenshot
                    </div>
                    <img
                      src={assetUrl(result.screenshot)}
                      alt="Test screenshot"
                      className="rounded-lg border border-slate-700 max-h-32 object-cover"
                    />
                  </div>
                )}
              </div>
            </td>
          </motion.tr>
        )}
      </AnimatePresence>
    </>
  );
}

export default function TestReports({ socketData }: TestReportsProps) {
  const { testResults, executionSummary } = socketData;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const passCount = testResults.filter((t) => t.status === 'pass').length;
  const failCount = testResults.filter((t) => t.status === 'fail').length;
  const skipCount = testResults.filter((t) => t.status === 'skip').length;

  const filteredResults = useMemo(() => {
    return testResults.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return r.testName.toLowerCase().includes(q) || (r.category ?? '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [testResults, statusFilter, searchQuery]);

  const handleExportJSON = () => {
    const data = JSON.stringify({ testResults, summary: executionSummary }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-x-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHTML = () => {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Sentinel-X Test Report</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #020617; color: #e2e8f0; padding: 32px; }
    h1 { color: #06b6d4; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th { background: #0f172a; color: #94a3b8; padding: 8px 12px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
    td { padding: 8px 12px; border-bottom: 1px solid #1e293b; font-size: 13px; }
    .pass { color: #10b981; }
    .fail { color: #ef4444; }
    .skip { color: #64748b; }
  </style>
</head>
<body>
  <h1>Sentinel-X AI — Test Report</h1>
  <p>Generated: ${format(new Date(), 'PPpp')}</p>
  <p>Total: ${testResults.length} | Passed: ${passCount} | Failed: ${failCount} | Skipped: ${skipCount}</p>
  <table>
    <thead><tr><th>Test Name</th><th>Category</th><th>Status</th><th>Duration</th></tr></thead>
    <tbody>
      ${testResults.map((r) => `<tr><td>${r.testName}</td><td>${r.category ?? '—'}</td><td class="${r.status}">${r.status.toUpperCase()}</td><td>${formatDuration(r.duration)}</td></tr>`).join('')}
    </tbody>
  </table>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-x-report-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          value={<AnimatedNumber value={testResults.length} />}
          label="Total Tests"
          icon={FileText}
          color="cyan"
          delay={0}
        />
        <MetricCard
          value={<AnimatedNumber value={passCount} />}
          label="Passed"
          icon={CheckCircle2}
          color="green"
          delay={0.05}
        />
        <MetricCard
          value={<AnimatedNumber value={failCount} />}
          label="Failed"
          icon={XCircle}
          color="red"
          delay={0.1}
        />
        <MetricCard
          value={<AnimatedNumber value={skipCount} />}
          label="Skipped"
          icon={SkipForward}
          color="blue"
          delay={0.15}
        />
      </div>

      {/* Chart */}
      <Card title="Results by Category" delay={0.2}>
        <TestResultsChart results={testResults ?? []} />
      </Card>

      {/* Table */}
      <Card
        padding="none"
        delay={0.3}
        title="Test Results"
        titleRight={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-slate-900/60 border border-slate-700/50 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-300 placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 font-mono w-36"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-900/60 border border-slate-700/50 rounded-lg px-2 py-1.5 text-xs text-slate-400 focus:outline-none focus:border-cyan-500/50 font-mono"
            >
              <option value="all">All Status</option>
              <option value="pass">Pass</option>
              <option value="fail">Fail</option>
              <option value="skip">Skip</option>
            </select>
            <button
              onClick={handleExportJSON}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-400 text-xs hover:border-cyan-500/50 hover:text-cyan-400 transition-all font-mono"
            >
              <Download className="w-3 h-3" />
              JSON
            </button>
            <button
              onClick={handleExportHTML}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-400 text-xs hover:border-cyan-500/50 hover:text-cyan-400 transition-all font-mono"
            >
              <Download className="w-3 h-3" />
              HTML
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="px-4 py-3 text-left text-xs font-mono text-slate-500 uppercase tracking-wider">Test Name</th>
                <th className="px-4 py-3 text-left text-xs font-mono text-slate-500 uppercase tracking-wider">Category</th>
                <th className="px-4 py-3 text-left text-xs font-mono text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-left text-xs font-mono text-slate-500 uppercase tracking-wider">Duration</th>
                <th className="px-4 py-3 text-left text-xs font-mono text-slate-500 uppercase tracking-wider">Screenshot</th>
                <th className="px-4 py-3 w-8" />
              </tr>
            </thead>
            <tbody>
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <FileText className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                    <p className="text-sm text-slate-600">
                      {testResults.length === 0 ? 'No test results yet' : 'No results match your filters'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredResults.map((result, i) => (
                  <TestRow key={result.testId} result={result} index={i} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
