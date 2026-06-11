import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Upload, Activity, Bell, ChevronRight, Circle } from 'lucide-react';
import { format } from 'date-fns';
import { useAppContext } from '../../App';
import clsx from 'clsx';

const routeTitles: Record<string, string> = {
  '/': 'Upload Center',
  '/console': 'Live Console',
  '/agent': 'AI Agent Feed',
  '/reports': 'Test Reports',
  '/bugs': 'Bug Dashboard',
  '/screenshots': 'Screenshots',
  '/history': 'Execution History',
  '/analytics': 'Analytics',
};

function getPageTitle(pathname: string): string {
  // Exact match first
  if (routeTitles[pathname]) return routeTitles[pathname];
  // Prefix match for dynamic routes
  for (const [key, val] of Object.entries(routeTitles)) {
    if (key !== '/' && pathname.startsWith(key)) return val;
  }
  return 'Sentinel-X AI';
}

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const { activeSessionId } = useAppContext();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const title = getPageTitle(location.pathname);
  const hasActiveSession = Boolean(activeSessionId);

  const breadcrumbs = location.pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => {
      // Shorten UUIDs
      if (seg.length > 16 && seg.includes('-')) return seg.slice(0, 8) + '...';
      return seg.charAt(0).toUpperCase() + seg.slice(1);
    });

  return (
    <header className="h-14 flex items-center px-6 gap-4 glass-dark border-b border-cyan-500/10 z-20 flex-shrink-0">
      {/* Page title + breadcrumb */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <h1 className="text-base font-semibold text-white truncate">{title}</h1>
        {breadcrumbs.length > 0 && (
          <div className="flex items-center gap-1 text-slate-500 text-xs font-mono overflow-hidden">
            <ChevronRight className="w-3 h-3 flex-shrink-0" />
            {breadcrumbs.map((crumb, i) => (
              <React.Fragment key={i}>
                {i > 0 && <ChevronRight className="w-3 h-3 flex-shrink-0" />}
                <span className="truncate">{crumb}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Right section */}
      <div className="flex items-center gap-3 flex-shrink-0">
        {/* Active session indicator */}
        {hasActiveSession ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20"
          >
            <motion.div
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="w-1.5 h-1.5 rounded-full bg-cyan-400"
            />
            <span className="text-xs font-mono text-cyan-400">SESSION ACTIVE</span>
          </motion.div>
        ) : (
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/50 border border-slate-700/50">
            <Circle className="w-1.5 h-1.5 text-slate-500" />
            <span className="text-xs font-mono text-slate-500">IDLE</span>
          </div>
        )}

        {/* Status badge */}
        <div className={clsx(
          'flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-bold tracking-wider',
          hasActiveSession
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            : 'bg-slate-800/50 text-slate-500 border border-slate-700/30'
        )}>
          <Activity className="w-3 h-3" />
          {hasActiveSession ? 'ACTIVE' : 'READY'}
        </div>

        {/* Live clock */}
        <div className="text-xs font-mono text-slate-500 tabular-nums">
          {format(now, 'HH:mm:ss')}
        </div>

        {/* Notification bell */}
        <button className="relative p-1.5 rounded-lg hover:bg-white/5 text-slate-400 hover:text-slate-200 transition-colors">
          <Bell className="w-4 h-4" />
        </button>

        {/* New test button */}
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-gray-950 text-xs font-bold tracking-wide transition-all duration-200 hover:shadow-glow-cyan"
        >
          <Upload className="w-3.5 h-3.5" />
          New Test
        </button>
      </div>
    </header>
  );
}
