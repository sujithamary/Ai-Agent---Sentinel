import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Brain,
  Zap,
  CheckCircle2,
  XCircle,
  Info,
  AlertTriangle,
  Bug,
  Navigation,
  Cpu,
  Terminal,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import type { AgentStatus, LogEntry } from '../../types';
import clsx from 'clsx';

type FeedItem =
  | (AgentStatus & { _feedType: 'agent' })
  | (LogEntry & { _feedType: 'log' });

interface ActivityFeedProps {
  agentStatuses: AgentStatus[];
  logs?: LogEntry[];
  maxItems?: number;
  autoScroll?: boolean;
  className?: string;
  showLogs?: boolean;
}

const agentTypeConfig = {
  thinking: { icon: Brain, color: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-l-cyan-500', label: 'Thinking' },
  action: { icon: Zap, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-l-blue-500', label: 'Action' },
  success: { icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-l-emerald-500', label: 'Success' },
  error: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-l-red-500', label: 'Error' },
};

const logLevelConfig = {
  info: { icon: Info, color: 'text-cyan-400', border: 'border-l-cyan-700' },
  warn: { icon: AlertTriangle, color: 'text-yellow-400', border: 'border-l-yellow-600' },
  error: { icon: XCircle, color: 'text-red-400', border: 'border-l-red-600' },
  debug: { icon: Terminal, color: 'text-slate-500', border: 'border-l-slate-700' },
};

export default function ActivityFeed({
  agentStatuses,
  logs = [],
  maxItems = 100,
  autoScroll = true,
  className,
  showLogs = false,
}: ActivityFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const userScrolledRef = useRef(false);

  // Merge and sort items
  const feedItems: FeedItem[] = [
    ...agentStatuses.map((s) => ({ ...s, _feedType: 'agent' as const })),
    ...(showLogs ? logs.map((l) => ({ ...l, _feedType: 'log' as const })) : []),
  ]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-maxItems);

  // Auto-scroll
  useEffect(() => {
    if (!autoScroll || userScrolledRef.current) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [feedItems.length, autoScroll]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    userScrolledRef.current = !isAtBottom;
  };

  return (
    <div
      className={clsx(
        'flex flex-col overflow-hidden glass rounded-xl border border-cyan-500/15',
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/10 bg-slate-900/50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-widest">Activity Feed</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-600 font-mono">{feedItems.length} events</span>
          {feedItems.length > 0 && (
            <motion.div
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="w-2 h-2 rounded-full bg-cyan-400"
            />
          )}
        </div>
      </div>

      {/* Feed */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-0"
      >
        {feedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-12 text-center gap-3">
            <motion.div
              animate={{ opacity: [0.3, 0.7, 0.3] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center"
            >
              <Navigation className="w-5 h-5 text-slate-600" />
            </motion.div>
            <div>
              <p className="text-sm text-slate-600">No activity yet</p>
              <p className="text-xs text-slate-700 mt-1">Events will appear here in real-time</p>
            </div>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {feedItems.map((item, index) => {
              if (item._feedType === 'agent') {
                const cfg = agentTypeConfig[item.type];
                const Icon = cfg.icon;
                return (
                  <motion.div
                    key={`agent-${item.timestamp}-${index}`}
                    initial={{ opacity: 0, x: -12, height: 0 }}
                    animate={{ opacity: 1, x: 0, height: 'auto' }}
                    transition={{ duration: 0.25 }}
                    className={clsx(
                      'flex items-start gap-3 p-2.5 rounded-lg border-l-2 transition-colors',
                      cfg.bg,
                      cfg.border
                    )}
                  >
                    <Icon className={clsx('w-3.5 h-3.5 flex-shrink-0 mt-0.5', cfg.color)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className={clsx('text-xs font-mono font-bold', cfg.color)}>
                          {cfg.label}
                        </span>
                        <span className="text-xs text-slate-600 font-mono ml-auto">
                          {format(new Date(item.timestamp), 'HH:mm:ss')}
                        </span>
                      </div>
                      <p className={clsx('text-xs leading-relaxed break-words', cfg.color, 'opacity-90')}>
                        {item.message}
                      </p>
                    </div>
                  </motion.div>
                );
              } else {
                // Log entry
                const cfg = logLevelConfig[item.level];
                const Icon = cfg.icon;
                return (
                  <motion.div
                    key={`log-${item.id}-${index}`}
                    initial={{ opacity: 0, x: -12, height: 0 }}
                    animate={{ opacity: 1, x: 0, height: 'auto' }}
                    transition={{ duration: 0.2 }}
                    className={clsx(
                      'flex items-start gap-3 p-2 rounded-lg border-l-2 bg-slate-900/30',
                      cfg.border
                    )}
                  >
                    <Icon className={clsx('w-3 h-3 flex-shrink-0 mt-0.5', cfg.color)} />
                    <div className="flex-1 min-w-0">
                      <p className={clsx('text-xs font-mono break-words leading-relaxed', cfg.color, 'opacity-80')}>
                        {item.message}
                      </p>
                    </div>
                    <span className="text-xs text-slate-700 font-mono flex-shrink-0">
                      {format(new Date(item.timestamp), 'HH:mm:ss')}
                    </span>
                  </motion.div>
                );
              }
            })}
          </AnimatePresence>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
