import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Upload,
  Terminal,
  Bot,
  FileText,
  Bug,
  Camera,
  Clock,
  BarChart3,
  Shield,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAppContext } from '../../App';
import clsx from 'clsx';

interface SidebarProps {
  isConnected: boolean;
}

const navItems = [
  { label: 'Upload Center', path: '/', icon: Upload },
  { label: 'Live Console', path: '/console', icon: Terminal, requiresSession: true },
  { label: 'AI Agent Feed', path: '/agent', icon: Bot, requiresSession: true },
  { label: 'Test Reports', path: '/reports', icon: FileText },
  { label: 'Bug Dashboard', path: '/bugs', icon: Bug },
  { label: 'Screenshots', path: '/screenshots', icon: Camera, requiresSession: true },
  { label: 'History', path: '/history', icon: Clock },
  { label: 'Analytics', path: '/analytics', icon: BarChart3 },
];

export default function Sidebar({ isConnected }: SidebarProps) {
  const { activeSessionId } = useAppContext();
  const navigate = useNavigate();

  const getNavPath = (item: typeof navItems[0]) => {
    if (item.requiresSession && activeSessionId) {
      if (item.path === '/console') return `/console/${activeSessionId}`;
      if (item.path === '/agent') return `/agent/${activeSessionId}`;
      if (item.path === '/screenshots') return `/screenshots/${activeSessionId}`;
    }
    return item.path;
  };

  return (
    <motion.aside
      initial={{ x: -240 }}
      animate={{ x: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="w-60 flex-shrink-0 flex flex-col h-full glass-dark border-r border-cyan-500/10 z-20"
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-cyan-500/10">
        <motion.div
          animate={{ boxShadow: ['0 0 10px rgba(6,182,212,0.5)', '0 0 25px rgba(6,182,212,0.8)', '0 0 10px rgba(6,182,212,0.5)'] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center flex-shrink-0"
        >
          <Shield className="w-5 h-5 text-white" />
        </motion.div>
        <div>
          <div className="font-bold text-sm tracking-widest text-cyan-400 font-mono uppercase">
            Sentinel-X
          </div>
          <div className="text-xs text-slate-500 tracking-wide">AI Platform</div>
        </div>
      </div>

      {/* Active Session Badge */}
      {activeSessionId && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-4 mt-4 px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20"
        >
          <div className="flex items-center gap-2">
            <motion.div
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.5, repeat: Infinity }}
              className="w-2 h-2 rounded-full bg-cyan-400 flex-shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs text-cyan-400 font-mono font-medium truncate">
                {activeSessionId.slice(0, 12)}...
              </div>
              <div className="text-xs text-slate-500">Active Session</div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item, index) => {
          const Icon = item.icon;
          const path = getNavPath(item);
          const isDisabled = item.requiresSession && !activeSessionId;

          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              {isDisabled ? (
                <div
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-600 cursor-not-allowed select-none"
                  title="Start a test session first"
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="text-sm font-medium">{item.label}</span>
                  <div className="ml-auto w-1.5 h-1.5 rounded-full bg-slate-700" />
                </div>
              ) : (
                <NavLink
                  to={path}
                  end={item.path === '/'}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group',
                      isActive
                        ? 'bg-cyan-500/10 text-cyan-400 border-l-2 border-cyan-400 pl-[10px]'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={clsx('w-4 h-4 flex-shrink-0 transition-colors', isActive ? 'text-cyan-400' : 'group-hover:text-cyan-400')} />
                      <span className="text-sm font-medium">{item.label}</span>
                      {isActive && (
                        <motion.div
                          layoutId="nav-indicator"
                          className="ml-auto w-1.5 h-1.5 rounded-full bg-cyan-400"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              )}
            </motion.div>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="p-4 border-t border-cyan-500/10 space-y-3">
        {/* Quick action */}
        <button
          onClick={() => navigate('/')}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-medium hover:bg-cyan-500/20 transition-all duration-200 hover:glow-cyan"
        >
          <Zap className="w-4 h-4" />
          New Test Run
        </button>

        {/* Connection Status */}
        <div className="flex items-center gap-2 px-2">
          {isConnected ? (
            <>
              <motion.div
                animate={{ scale: [1, 1.3, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0"
              />
              <Wifi className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span className="text-xs text-emerald-400 font-mono">CONNECTED</span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 rounded-full bg-slate-600 flex-shrink-0" />
              <WifiOff className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
              <span className="text-xs text-slate-500 font-mono">OFFLINE</span>
            </>
          )}
          <div className="ml-auto text-xs text-slate-600 font-mono">v1.0.0</div>
        </div>
      </div>
    </motion.aside>
  );
}
