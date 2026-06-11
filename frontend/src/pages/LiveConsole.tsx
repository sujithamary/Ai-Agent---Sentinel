import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Terminal,
  Upload,
  Search,
  Rocket,
  Navigation,
  FlaskConical,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  ChevronRight,
  Cpu,
  Play,
  Square,
  Image,
  ArrowDown,
} from 'lucide-react';
import { format } from 'date-fns';
import AgentThinking from '../components/Agent/AgentThinking';
import Badge from '../components/UI/Badge';
import ProgressRing from '../components/UI/ProgressRing';
import { startTesting, assetUrl } from '../api/client';
import type { LogEntry } from '../types';
import clsx from 'clsx';

interface LiveConsoleProps {
  socketData: {
    agentStatuses: import('../types').AgentStatus[];
    progress: import('../types').AgentProgress | null;
    testResults: import('../types').TestResult[];
    bugs: import('../types').Bug[];
    logs: LogEntry[];
    isConnected: boolean;
    isRoomJoined: boolean;
    currentSession: Partial<import('../types').Session> | null;
    discoveredRoutes: string[];
    frameworkInfo: import('../types').FrameworkInfo | null;
    executionSummary: import('../types').ExecutionSummary | null;
    clearLogs: () => void;
  };
}

const WORKFLOW_STEPS = [
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'analyze', label: 'Analyze', icon: Search },
  { id: 'launch', label: 'Launch', icon: Rocket },
  { id: 'discover', label: 'Discover', icon: Navigation },
  { id: 'test', label: 'Test', icon: FlaskConical },
  { id: 'report', label: 'Report', icon: FileText },
];

const LOG_ICONS = {
  info: Info,
  warn: AlertTriangle,
  error: XCircle,
  debug: Terminal,
};

const LOG_COLORS = {
  info: 'text-cyan-400',
  warn: 'text-yellow-400',
  error: 'text-red-400',
  debug: 'text-slate-500',
};

const LOG_BG = {
  info: '',
  warn: 'bg-yellow-500/5',
  error: 'bg-red-500/5',
  debug: '',
};

export default function LiveConsole({ socketData }: LiveConsoleProps) {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const logContainerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [latestScreenshot, setLatestScreenshot] = useState<string | null>(null);
  const pipelineStartedRef = useRef(false);          // ref = instant guard, not subject to async state
  const prevSessionIdRef = useRef<string | null>(null);  // track previous sessionId for navigation reset
  const [pipelineStarted, setPipelineStarted] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Reset guard only when sessionId ACTUALLY changes (not on StrictMode re-mount)
  useEffect(() => {
    if (prevSessionIdRef.current === sessionId) return;
    prevSessionIdRef.current = sessionId ?? null;
    pipelineStartedRef.current = false;
    setPipelineStarted(false);
    setStartError(null);
    setLatestScreenshot(null);
    setAutoScroll(true);
  }, [sessionId]);

  const {
    agentStatuses,
    progress,
    testResults,
    bugs,
    logs,
    isConnected,
    isRoomJoined,
    currentSession,
    frameworkInfo,
    executionSummary,
    clearLogs,
  } = socketData;

  // Auto-start pipeline once socket room is confirmed joined (when navigated from UploadCenter)
  const autostart = searchParams.get('autostart') === 'true';

  // isRoomJoined MUST be in the dep array — this effect only fires once the room is ready
  useEffect(() => {
    if (!autostart || !sessionId || !isRoomJoined) return;
    if (pipelineStartedRef.current) return;   // ref check is instant — no double-fire in StrictMode
    pipelineStartedRef.current = true;
    setPipelineStarted(true);
    setSearchParams({}, { replace: true });
    startTesting(sessionId).catch((err) => {
      const msg = err?.response?.data?.error || err.message || 'Failed to start pipeline';
      setStartError(msg);
    });
  }, [autostart, sessionId, isRoomJoined, setSearchParams]);

  // Manual start handler (fallback / re-run)
  const handleManualStart = useCallback(async () => {
    if (!sessionId || pipelineStartedRef.current) return;
    pipelineStartedRef.current = true;
    setPipelineStarted(true);
    setStartError(null);
    try {
      await startTesting(sessionId);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err.message || 'Failed to start pipeline';
      setStartError(msg);
      pipelineStartedRef.current = false;
      setPipelineStarted(false);
    }
  }, [sessionId]);

  // Determine current workflow step
  const progressStep = progress ? Math.min(progress.step - 1, WORKFLOW_STEPS.length - 1) : -1;

  const passCount = testResults.filter((t) => t.status === 'pass').length;
  const failCount = testResults.filter((t) => t.status === 'fail').length;
  const runningCount = testResults.filter((t) => t.status === 'running').length;

  // Auto-scroll logs
  useEffect(() => {
    if (!autoScroll) return;
    const container = logContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleLogScroll = () => {
    const el = logContainerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setAutoScroll(isAtBottom);
  };

  // Latest screenshot from test results
  useEffect(() => {
    const withScreenshot = [...testResults].reverse().find((t) => t.screenshot);
    if (withScreenshot?.screenshot) setLatestScreenshot(withScreenshot.screenshot);
  }, [testResults]);

  return (
    <div className="h-full flex flex-col p-4 gap-4 overflow-hidden">
      {/* Workflow Steps */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-xl border border-cyan-500/15 p-3 flex-shrink-0"
      >
        <div className="flex items-center gap-1">
          {WORKFLOW_STEPS.map((step, i) => {
            const Icon = step.icon;
            const isDone = i < progressStep;
            const isCurrent = i === progressStep;
            const isPending = i > progressStep;

            return (
              <React.Fragment key={step.id}>
                <div className="flex flex-col items-center gap-1 flex-1">
                  <motion.div
                    animate={isCurrent ? {
                      boxShadow: ['0 0 8px rgba(6,182,212,0.4)', '0 0 20px rgba(6,182,212,0.7)', '0 0 8px rgba(6,182,212,0.4)'],
                    } : {}}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    className={clsx(
                      'w-8 h-8 rounded-lg flex items-center justify-center transition-all',
                      isDone ? 'bg-emerald-500/20 border border-emerald-500/40' :
                      isCurrent ? 'bg-cyan-500/20 border border-cyan-500/60' :
                      'bg-slate-800/60 border border-slate-700/50'
                    )}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Icon className={clsx(
                        'w-4 h-4',
                        isCurrent ? 'text-cyan-400' : 'text-slate-600'
                      )} />
                    )}
                  </motion.div>
                  <span className={clsx(
                    'text-xs font-mono hidden sm:block',
                    isDone ? 'text-emerald-500' :
                    isCurrent ? 'text-cyan-400' :
                    'text-slate-600'
                  )}>
                    {step.label}
                  </span>
                </div>
                {i < WORKFLOW_STEPS.length - 1 && (
                  <div className={clsx(
                    'flex-1 h-px mx-1 max-w-8 transition-colors',
                    i < progressStep ? 'bg-emerald-500/40' : 'bg-slate-700/50'
                  )} />
                )}
              </React.Fragment>
            );
          })}

          {/* Progress info */}
          {progress && (
            <div className="ml-4 flex items-center gap-3 flex-shrink-0">
              <ProgressRing
                percentage={progress.percentage}
                size={48}
                strokeWidth={4}
                color="cyan"
                animate={false}
              />
              <div>
                <div className="text-xs font-mono text-cyan-400">{progress.stepName}</div>
                <div className="text-xs text-slate-600 font-mono">{progress.step}/{progress.total}</div>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Main content */}
      <div className="flex gap-4 flex-1 min-h-0 overflow-hidden">
        {/* Left: Terminal */}
        <div className="flex-1 min-w-0 flex flex-col glass rounded-xl border border-cyan-500/15 overflow-hidden" style={{ flex: '0 0 60%', maxWidth: '60%' }}>
          {/* Terminal header */}
          <div className="flex items-center gap-3 px-4 py-2.5 border-b border-cyan-500/10 bg-gray-950/80 flex-shrink-0">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-500/70" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
              <div className="w-3 h-3 rounded-full bg-emerald-500/70" />
            </div>
            <div className="flex items-center gap-2 flex-1">
              <Terminal className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-xs font-mono text-cyan-400 font-bold tracking-widest">
                SENTINEL-X AI CONSOLE
              </span>
              <span className="text-xs font-mono text-slate-600">
                — {sessionId?.slice(0, 12)}...
              </span>
              <span className="inline-block w-2 h-3.5 bg-cyan-400 cursor-blink align-middle ml-1" />
            </div>
            <div className="flex items-center gap-2">
              <div className={clsx(
                'w-2 h-2 rounded-full',
                isConnected ? 'bg-emerald-400' : 'bg-red-500'
              )} />
              <span className="text-xs font-mono text-slate-500">
                {isConnected ? 'CONNECTED' : 'OFFLINE'}
              </span>
              {frameworkInfo && (
                <span className="text-xs font-mono text-slate-600">
                  {frameworkInfo.framework} {frameworkInfo.version}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={clearLogs}
                className="p-1 rounded hover:bg-slate-800 text-slate-600 hover:text-slate-400 transition-colors"
                title="Clear logs"
              >
                <Square className="w-3 h-3" />
              </button>
              {!autoScroll && (
                <button
                  onClick={() => {
                    setAutoScroll(true);
                    logContainerRef.current?.scrollTo({ top: logContainerRef.current.scrollHeight, behavior: 'smooth' });
                  }}
                  className="p-1 rounded bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-colors"
                  title="Scroll to bottom"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Log content */}
          <div
            ref={logContainerRef}
            onScroll={handleLogScroll}
            className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-0.5 bg-gray-950/60"
          >
            {/* Boot message */}
            <div className="text-cyan-500/60 mb-3">
              <span>{'>'} Sentinel-X AI Neural Engine v1.0.0</span><br />
              <span>{'>'} Session: {sessionId}</span><br />
              <span>{'>'} Status: {isConnected ? 'CONNECTED' : 'CONNECTING...'}</span><br />
              <span className="text-slate-700">{'─'.repeat(50)}</span>
            </div>

            {startError && (
              <div className="text-red-400 font-mono text-xs mb-3 p-2 rounded bg-red-500/10 border border-red-500/20">
                ✗ {startError}
              </div>
            )}

            {logs.length === 0 && (
              <div className="space-y-3">
                <div className="text-slate-600 italic text-xs">
                  {!isConnected
                    ? '> Connecting to backend...'
                    : !isRoomJoined
                    ? '> Joining session room...'
                    : pipelineStarted
                    ? '> Pipeline starting — first events incoming...'
                    : '> Ready. Waiting for pipeline start.'}
                </div>

                {/* Manual start button — always shown when not yet running */}
                {isRoomJoined && !pipelineStarted && (
                  <motion.button
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleManualStart}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-gray-950 font-bold text-xs font-mono shadow-glow-cyan hover:shadow-glow-cyan-lg transition-all"
                  >
                    <Play className="w-3.5 h-3.5" />
                    START TESTING
                  </motion.button>
                )}
              </div>
            )}

            <AnimatePresence initial={false}>
              {logs.map((log) => {
                const Icon = LOG_ICONS[log.level];
                return (
                  <motion.div
                    key={log.id}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.15 }}
                    className={clsx(
                      'flex items-start gap-2 py-0.5 px-1 rounded',
                      LOG_BG[log.level]
                    )}
                  >
                    <span className="text-slate-700 flex-shrink-0 tabular-nums">
                      {format(new Date(log.timestamp), 'HH:mm:ss.SSS')}
                    </span>
                    <Icon className={clsx('w-3 h-3 flex-shrink-0 mt-0.5', LOG_COLORS[log.level])} />
                    <span className={clsx('break-all leading-relaxed', LOG_COLORS[log.level])}>
                      {log.message}
                    </span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Right panel */}
        <div className="flex flex-col gap-4 overflow-y-auto" style={{ flex: '0 0 40%', maxWidth: '40%' }}>
          {/* Agent Thinking */}
          <AgentThinking statuses={agentStatuses} className="flex-shrink-0" />

          {/* Test Progress */}
          <div className="glass rounded-xl border border-cyan-500/15 p-4 flex-shrink-0">
            <div className="flex items-center gap-2 mb-3">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-widest">Test Progress</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <div className="text-xl font-bold font-mono text-emerald-400">{passCount}</div>
                <div className="text-xs text-emerald-600 font-mono">PASSED</div>
              </div>
              <div className="text-center p-2 rounded-lg bg-red-500/10 border border-red-500/20">
                <div className="text-xl font-bold font-mono text-red-400">{failCount}</div>
                <div className="text-xs text-red-600 font-mono">FAILED</div>
              </div>
              <div className="text-center p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
                <div className="text-xl font-bold font-mono text-cyan-400">{runningCount}</div>
                <div className="text-xs text-cyan-600 font-mono">RUNNING</div>
              </div>
            </div>

            {testResults.length > 0 && (
              <div className="mt-3 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full flex">
                  <motion.div
                    animate={{ width: `${(passCount / testResults.length) * 100}%` }}
                    className="bg-emerald-500 h-full"
                    transition={{ duration: 0.5 }}
                  />
                  <motion.div
                    animate={{ width: `${(failCount / testResults.length) * 100}%` }}
                    className="bg-red-500 h-full"
                    transition={{ duration: 0.5 }}
                  />
                </div>
              </div>
            )}

            {bugs.length > 0 && (
              <div className="mt-3 flex items-center gap-2 p-2 rounded-lg bg-red-500/10 border border-red-500/20">
                <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
                <span className="text-xs text-red-400 font-mono">
                  {bugs.length} bug{bugs.length !== 1 ? 's' : ''} detected
                  {bugs.filter((b) => b.severity === 'Critical').length > 0 && (
                    <span className="ml-1 font-bold">
                      ({bugs.filter((b) => b.severity === 'Critical').length} critical)
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Latest Screenshot */}
          {latestScreenshot && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass rounded-xl border border-cyan-500/15 overflow-hidden flex-shrink-0"
            >
              <div className="flex items-center gap-2 px-3 py-2 border-b border-cyan-500/10">
                <Image className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-xs font-mono text-slate-400">Latest Screenshot</span>
              </div>
              <img
                src={assetUrl(latestScreenshot) ?? undefined}
                alt="Latest test screenshot"
                className="w-full object-cover max-h-32 cursor-pointer hover:opacity-90 transition-opacity"
                onClick={() => navigate(`/screenshots/${sessionId}`)}
              />
            </motion.div>
          )}

          {/* Execution Summary */}
          {executionSummary && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-xl border border-emerald-500/30 p-4 flex-shrink-0"
            >
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-widest">
                  Execution Complete
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="text-slate-500">Total Tests</div>
                <div className="text-slate-300 text-right">{executionSummary.totalTests}</div>
                <div className="text-slate-500">Coverage</div>
                <div className="text-cyan-400 text-right">{executionSummary.coverage}%</div>
                <div className="text-slate-500">Duration</div>
                <div className="text-slate-300 text-right">{(executionSummary.duration / 1000).toFixed(1)}s</div>
                <div className="text-slate-500">Bugs Found</div>
                <div className="text-red-400 text-right font-bold">{executionSummary.bugsFound}</div>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => navigate('/bugs')}
                  className="flex-1 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-mono hover:bg-red-500/20 transition-colors"
                >
                  View Bugs
                </button>
                <button
                  onClick={() => navigate('/reports')}
                  className="flex-1 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-mono hover:bg-cyan-500/20 transition-colors"
                >
                  Reports
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
