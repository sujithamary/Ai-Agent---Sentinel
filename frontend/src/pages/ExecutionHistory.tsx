import React, { useContext, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Upload,
  Search,
  Brain,
  Rocket,
  ChevronRight,
  Trash2,
  Play,
  RefreshCcw,
  Database,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { useSessions } from '../hooks/useSessions';
import { startTesting } from '../api/client';
import Badge from '../components/UI/Badge';
import { AppContext } from '../App';
import type { Session, SessionStatus } from '../types';
import clsx from 'clsx';

const STATUS_ICONS: Record<SessionStatus, React.ElementType> = {
  uploading: Upload,
  analyzing: Brain,
  launching: Rocket,
  testing: Loader2,
  completed: CheckCircle2,
  failed: XCircle,
};

const STATUS_COLORS: Record<SessionStatus, string> = {
  uploading: 'text-blue-400',
  analyzing: 'text-purple-400',
  launching: 'text-yellow-400',
  testing: 'text-cyan-400',
  completed: 'text-emerald-400',
  failed: 'text-red-400',
};

function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function SessionTableRow({ session, onOpen, onDelete, onRerun, isActive }: {
  session: Session;
  onOpen: () => void;
  onDelete: () => void;
  onRerun: () => void;
  isActive: boolean;
}) {
  const Icon = STATUS_ICONS[session.status];
  const colorClass = STATUS_COLORS[session.status];

  return (
    <motion.tr
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      className={clsx(
        'border-b border-slate-800/50 hover:bg-white/5 transition-colors cursor-pointer group',
        isActive && 'bg-cyan-500/5'
      )}
      onClick={onOpen}
    >
      {/* Status */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <Icon className={clsx('w-4 h-4 flex-shrink-0', colorClass, session.status === 'testing' && 'animate-spin')} />
          <Badge variant={session.status} size="sm" pulse={session.status === 'testing' || session.status === 'analyzing'} />
        </div>
      </td>

      {/* Project */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {isActive && (
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 flex-shrink-0" />
          )}
          <div>
            <p className="text-sm font-medium text-slate-200">{session.projectName}</p>
            <p className="text-xs font-mono text-slate-600">{session.id.slice(0, 10)}...</p>
          </div>
        </div>
      </td>

      {/* Framework */}
      <td className="px-4 py-3">
        <span className="text-xs font-mono text-slate-400 bg-slate-800/60 px-2 py-1 rounded-md">
          {session.framework ?? '—'}
        </span>
      </td>

      {/* Tests */}
      <td className="px-4 py-3">
        {session.summary ? (
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="text-emerald-400">{session.summary.passed}</span>
            <span className="text-slate-700">/</span>
            <span className="text-slate-400">{session.summary.totalTests}</span>
            {session.summary.failed > 0 && (
              <>
                <span className="text-slate-700">·</span>
                <span className="text-red-400">{session.summary.failed} fail</span>
              </>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-700 font-mono">—</span>
        )}
      </td>

      {/* Bugs */}
      <td className="px-4 py-3">
        {session.summary ? (
          <div className="flex items-center gap-1.5">
            <span className={clsx('text-xs font-mono font-bold', session.summary.bugsFound > 0 ? 'text-red-400' : 'text-emerald-400')}>
              {session.summary.bugsFound}
            </span>
            {session.summary.criticalBugs > 0 && (
              <span className="text-xs font-mono text-red-600">
                ({session.summary.criticalBugs} critical)
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-700 font-mono">—</span>
        )}
      </td>

      {/* Duration */}
      <td className="px-4 py-3">
        <span className="text-xs font-mono text-slate-500">
          {session.summary ? formatDuration(session.summary.duration) : '—'}
        </span>
      </td>

      {/* Date */}
      <td className="px-4 py-3">
        <div>
          <p className="text-xs text-slate-400 font-mono">{format(new Date(session.createdAt), 'MMM d, yyyy')}</p>
          <p className="text-xs text-slate-600 font-mono">
            {formatDistanceToNow(new Date(session.createdAt), { addSuffix: true })}
          </p>
        </div>
      </td>

      {/* Actions */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className="p-1.5 rounded hover:bg-cyan-500/20 text-slate-500 hover:text-cyan-400 transition-colors"
            title="Open"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {(session.status === 'completed' || session.status === 'failed') && (
            <button
              onClick={(e) => { e.stopPropagation(); onRerun(); }}
              className="p-1.5 rounded hover:bg-blue-500/20 text-slate-500 hover:text-blue-400 transition-colors"
              title="Re-run"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="p-1.5 rounded hover:bg-red-500/20 text-slate-500 hover:text-red-400 transition-colors"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </motion.tr>
  );
}

export default function ExecutionHistory() {
  const navigate = useNavigate();
  const { activeSessionId, setActiveSessionId } = useContext(AppContext);
  const { sessions, loading, error, refresh, removeSession } = useSessions();

  const handleOpen = useCallback((session: Session) => {
    setActiveSessionId(session.id);
    navigate(`/console/${session.id}`);
  }, [setActiveSessionId, navigate]);

  const handleDelete = useCallback(async (id: string) => {
    if (!window.confirm('Delete this session?')) return;
    try {
      await removeSession(id);
    } catch {
      // Error handling done in hook
    }
  }, [removeSession]);

  const handleRerun = useCallback(async (session: Session) => {
    try {
      await startTesting(session.id);
      setActiveSessionId(session.id);
      navigate(`/console/${session.id}`);
    } catch (err) {
      console.error('Rerun failed', err);
    }
  }, [setActiveSessionId, navigate]);

  const completedCount = sessions.filter((s) => s.status === 'completed').length;
  const failedCount = sessions.filter((s) => s.status === 'failed').length;
  const activeCount = sessions.filter((s) => !['completed', 'failed'].includes(s.status)).length;
  const totalBugs = sessions.reduce((acc, s) => acc + (s.summary?.bugsFound ?? 0), 0);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Header stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Sessions', value: sessions.length, icon: Database, color: 'cyan' },
          { label: 'Completed', value: completedCount, icon: CheckCircle2, color: 'green' },
          { label: 'Active', value: activeCount, icon: Loader2, color: 'blue' },
          { label: 'Bugs Detected', value: totalBugs, icon: Search, color: totalBugs > 0 ? 'red' : 'green' },
        ].map((stat, i) => {
          const Icon = stat.icon;
          const colorMap: Record<string, string> = { cyan: 'text-cyan-400', green: 'text-emerald-400', blue: 'text-blue-400', red: 'text-red-400' };
          const bgMap: Record<string, string> = { cyan: 'bg-cyan-500/10 border-cyan-500/20', green: 'bg-emerald-500/10 border-emerald-500/20', blue: 'bg-blue-500/10 border-blue-500/20', red: 'bg-red-500/10 border-red-500/20' };
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass rounded-xl border border-cyan-500/15 p-4 flex items-center gap-3"
            >
              <div className={clsx('p-2 rounded-lg border', bgMap[stat.color])}>
                <Icon className={clsx('w-4 h-4', colorMap[stat.color])} />
              </div>
              <div>
                <div className={clsx('text-2xl font-bold font-mono', colorMap[stat.color])}>{stat.value}</div>
                <div className="text-xs text-slate-500">{stat.label}</div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Table */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="glass rounded-xl border border-cyan-500/15 overflow-hidden"
      >
        {/* Table header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/10 bg-slate-900/50">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-widest">
              Execution History
            </span>
          </div>
          <button
            onClick={refresh}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors"
          >
            <RefreshCcw className={clsx('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
        </div>

        {error && (
          <div className="px-4 py-3 bg-red-500/10 border-b border-red-500/20">
            <p className="text-xs text-red-400">{error}</p>
          </div>
        )}

        {loading && sessions.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <div className="flex items-center gap-3">
              <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
              <span className="text-sm text-slate-500">Loading sessions...</span>
            </div>
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-16 text-center">
            <Clock className="w-10 h-10 text-slate-700 mx-auto mb-3" />
            <p className="text-sm text-slate-600">No sessions yet</p>
            <p className="text-xs text-slate-700 mt-1">Upload a project to start testing</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Status', 'Project', 'Framework', 'Tests', 'Bugs', 'Duration', 'Date', ''].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-mono text-slate-600 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <SessionTableRow
                    key={session.id}
                    session={session}
                    isActive={session.id === activeSessionId}
                    onOpen={() => handleOpen(session)}
                    onDelete={() => handleDelete(session.id)}
                    onRerun={() => handleRerun(session)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
