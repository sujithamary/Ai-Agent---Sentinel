import React from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bot,
  Navigation,
  TestTube2,
  Bug,
  BarChart3,
  Brain,
  Lightbulb,
  Target,
  Layers,
  ChevronRight,
  Globe,
} from 'lucide-react';
import ActivityFeed from '../components/Agent/ActivityFeed';
import MetricCard from '../components/UI/MetricCard';
import type { AgentStatus, LogEntry, TestResult, Bug as BugType } from '../types';

interface AIAgentFeedProps {
  socketData: {
    agentStatuses: AgentStatus[];
    progress: import('../types').AgentProgress | null;
    testResults: TestResult[];
    bugs: BugType[];
    logs: LogEntry[];
    isConnected: boolean;
    currentSession: Partial<import('../types').Session> | null;
    discoveredRoutes: string[];
    frameworkInfo: import('../types').FrameworkInfo | null;
    executionSummary: import('../types').ExecutionSummary | null;
    clearLogs: () => void;
  };
}

export default function AIAgentFeed({ socketData }: AIAgentFeedProps) {
  const { sessionId } = useParams<{ sessionId: string }>();
  const {
    agentStatuses,
    testResults,
    bugs,
    logs,
    discoveredRoutes,
    frameworkInfo,
    executionSummary,
  } = socketData;

  const passCount = testResults.filter((t) => t.status === 'pass').length;
  const failCount = testResults.filter((t) => t.status === 'fail').length;
  const passRate = testResults.length > 0 ? Math.round((passCount / testResults.length) * 100) : 0;

  // Latest agent context
  const latestThinking = [...agentStatuses].reverse().find((s) => s.type === 'thinking');
  const latestAction = [...agentStatuses].reverse().find((s) => s.type === 'action');
  const successCount = agentStatuses.filter((s) => s.type === 'success').length;
  const errorCount = agentStatuses.filter((s) => s.type === 'error').length;

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Top Metrics */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <MetricCard
          value={testResults.length}
          label="Tests Run"
          icon={TestTube2}
          color="cyan"
          delay={0}
        />
        <MetricCard
          value={bugs.length}
          label="Bugs Found"
          icon={Bug}
          color={bugs.length > 0 ? 'red' : 'green'}
          delay={0.05}
        />
        <MetricCard
          value={discoveredRoutes.length}
          label="Routes Discovered"
          icon={Navigation}
          color="blue"
          delay={0.1}
        />
        <MetricCard
          value={executionSummary ? `${executionSummary.coverage}%` : `${passRate}%`}
          label="Test Coverage"
          icon={BarChart3}
          color="purple"
          delay={0.15}
        />
      </motion.div>

      {/* Main content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Activity Feed - takes 2 cols */}
        <div className="lg:col-span-2 flex flex-col" style={{ minHeight: '500px' }}>
          <ActivityFeed
            agentStatuses={agentStatuses}
            logs={logs}
            showLogs
            className="flex-1"
          />
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          {/* AI Reasoning Panel */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="glass rounded-xl border border-cyan-500/15 overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-cyan-500/10 bg-slate-900/50">
              <Brain className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-widest">
                AI Reasoning
              </span>
            </div>
            <div className="p-4 space-y-4">
              {/* Current Hypothesis */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Lightbulb className="w-3.5 h-3.5 text-yellow-400" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Current Hypothesis</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/60 rounded-lg p-3 border border-slate-800">
                  {latestThinking?.message ?? 'No active hypothesis. Start a test session to observe AI reasoning.'}
                </p>
              </div>

              {/* Last Action */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Target className="w-3.5 h-3.5 text-blue-400" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Last Action</span>
                </div>
                <p className="text-xs text-blue-400 leading-relaxed bg-blue-500/5 rounded-lg p-3 border border-blue-500/15">
                  {latestAction?.message ?? 'No actions executed yet.'}
                </p>
              </div>

              {/* Context */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Layers className="w-3.5 h-3.5 text-purple-400" />
                  <span className="text-xs font-mono text-slate-500 uppercase tracking-wider">Context</span>
                </div>
                <div className="space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Framework</span>
                    <span className="text-slate-300">{frameworkInfo?.framework ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Pkg Manager</span>
                    <span className="text-slate-300">{frameworkInfo?.packageManager ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Successes</span>
                    <span className="text-emerald-400">{successCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Errors</span>
                    <span className="text-red-400">{errorCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Session</span>
                    <span className="text-slate-400">{sessionId?.slice(0, 10)}...</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Route Discovery Panel */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="glass rounded-xl border border-cyan-500/15 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/10 bg-slate-900/50">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-widest">
                  Route Discovery
                </span>
              </div>
              <span className="text-xs font-mono text-slate-600">
                {discoveredRoutes.length} found
              </span>
            </div>
            <div className="p-3 space-y-1.5 max-h-56 overflow-y-auto">
              {discoveredRoutes.length === 0 ? (
                <div className="text-center py-6">
                  <Navigation className="w-8 h-8 text-slate-700 mx-auto mb-2" />
                  <p className="text-xs text-slate-600">No routes discovered yet</p>
                </div>
              ) : (
                discoveredRoutes.map((route, i) => (
                  <motion.div
                    key={route}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-cyan-500/5 border border-cyan-500/10 hover:border-cyan-500/25 transition-colors group"
                  >
                    <ChevronRight className="w-3 h-3 text-cyan-600 group-hover:text-cyan-400 transition-colors" />
                    <span className="text-xs font-mono text-cyan-400 truncate">{route}</span>
                  </motion.div>
                ))
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
