import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Zap, CheckCircle2, XCircle, Bot, Activity } from 'lucide-react';
import { format } from 'date-fns';
import type { AgentStatus } from '../../types';
import clsx from 'clsx';

interface AgentThinkingProps {
  statuses: AgentStatus[];
  className?: string;
}

const typeConfig = {
  thinking: {
    icon: Brain,
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/20',
    dot: 'bg-cyan-400',
    label: 'THINKING',
  },
  action: {
    icon: Zap,
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    dot: 'bg-blue-400',
    label: 'ACTION',
  },
  success: {
    icon: CheckCircle2,
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    dot: 'bg-emerald-400',
    label: 'SUCCESS',
  },
  error: {
    icon: XCircle,
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    dot: 'bg-red-400',
    label: 'ERROR',
  },
};

export default function AgentThinking({ statuses, className }: AgentThinkingProps) {
  const latest = statuses[statuses.length - 1];
  const recent = statuses.slice(-6, -1).reverse();
  const containerRef = useRef<HTMLDivElement>(null);

  const latestConfig = latest ? (typeConfig[latest.type] ?? typeConfig.action) : typeConfig.thinking;
  const LatestIcon = latestConfig.icon;

  return (
    <div className={clsx('glass rounded-xl border border-cyan-500/15 overflow-hidden', className)}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-cyan-500/10 bg-cyan-500/5">
        <motion.div
          animate={{ scale: [1, 1.15, 1], opacity: [0.8, 1, 0.8] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 flex items-center justify-center"
        >
          <Bot className="w-4 h-4 text-cyan-400" />
        </motion.div>
        <div>
          <div className="text-xs font-bold tracking-widest text-cyan-400 font-mono uppercase">
            Sentinel-X AI
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <motion.div
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.2, repeat: Infinity }}
              className="w-1.5 h-1.5 rounded-full bg-cyan-400"
            />
            <span className="text-xs text-slate-500 font-mono">Neural Engine Active</span>
          </div>
        </div>
        <div className="ml-auto">
          <Activity className="w-4 h-4 text-cyan-400/50" />
        </div>
      </div>

      {/* Current thought */}
      <div className={clsx('p-4 border-b border-cyan-500/10', latestConfig.bg)}>
        <div className="flex items-start gap-3">
          <div className={clsx('p-1.5 rounded-lg border mt-0.5 flex-shrink-0', latestConfig.bg, latestConfig.border)}>
            <LatestIcon className={clsx('w-3.5 h-3.5', latestConfig.color)} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className={clsx('text-xs font-mono font-bold tracking-widest', latestConfig.color)}>
                {latestConfig.label}
              </span>
              {latest && (
                <span className="text-xs text-slate-600 font-mono">
                  {format(new Date(latest.timestamp), 'HH:mm:ss')}
                </span>
              )}
            </div>
            <AnimatePresence mode="wait">
              {latest ? (
                <motion.p
                  key={latest.timestamp}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className={clsx('text-sm leading-relaxed', latestConfig.color)}
                >
                  {latest.message}
                  {latest.type === 'thinking' && (
                    <span className="inline-block w-2 h-4 bg-cyan-400 ml-1 opacity-70 cursor-blink align-middle" />
                  )}
                </motion.p>
              ) : (
                <motion.p
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-sm text-slate-600 italic"
                >
                  Awaiting session data...
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Recent history */}
      {recent.length > 0 && (
        <div className="p-3 space-y-1" ref={containerRef}>
          <div className="text-xs text-slate-600 font-mono mb-2 uppercase tracking-wider">Recent Activity</div>
          <AnimatePresence>
            {recent.map((status, i) => {
              const cfg = typeConfig[status.type] ?? typeConfig.action;
              const StatusIcon = cfg.icon;
              return (
                <motion.div
                  key={`${status.timestamp}-${i}`}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1 - i * 0.15, x: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center gap-2 py-1"
                >
                  <StatusIcon className={clsx('w-3 h-3 flex-shrink-0', cfg.color)} />
                  <span className="text-xs text-slate-500 font-mono truncate flex-1 min-w-0">
                    {status.message}
                  </span>
                  <span className="text-xs text-slate-700 font-mono flex-shrink-0">
                    {format(new Date(status.timestamp), 'HH:mm:ss')}
                  </span>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Empty state */}
      {statuses.length === 0 && (
        <div className="p-6 flex flex-col items-center gap-3 text-center">
          <motion.div
            animate={{ opacity: [0.3, 0.8, 0.3] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="w-12 h-12 rounded-full bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center"
          >
            <Brain className="w-6 h-6 text-cyan-400/50" />
          </motion.div>
          <div>
            <p className="text-sm text-slate-500">AI engine standing by</p>
            <p className="text-xs text-slate-600 mt-1">Start a test session to activate</p>
          </div>
        </div>
      )}
    </div>
  );
}
