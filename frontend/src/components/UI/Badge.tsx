import React from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import type { BugSeverity, TestStatus, SessionStatus } from '../../types';

type BadgeVariant = BugSeverity | TestStatus | SessionStatus | 'info' | 'warn' | 'error' | 'debug' | 'default';

interface BadgeProps {
  variant: BadgeVariant;
  children?: React.ReactNode;
  label?: string;
  pulse?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const variantStyles: Record<string, string> = {
  // Severity
  Critical: 'bg-red-500/15 text-red-400 border-red-500/40',
  High: 'bg-orange-500/15 text-orange-400 border-orange-500/40',
  Medium: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/40',
  Low: 'bg-blue-500/15 text-blue-400 border-blue-500/40',
  // Test status
  pass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
  fail: 'bg-red-500/15 text-red-400 border-red-500/40',
  skip: 'bg-slate-500/15 text-slate-400 border-slate-500/40',
  running: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40',
  // Session status
  uploading: 'bg-blue-500/15 text-blue-400 border-blue-500/40',
  analyzing: 'bg-purple-500/15 text-purple-400 border-purple-500/40',
  launching: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/40',
  testing: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40',
  completed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
  failed: 'bg-red-500/15 text-red-400 border-red-500/40',
  // Log levels
  info: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40',
  warn: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/40',
  error: 'bg-red-500/15 text-red-400 border-red-500/40',
  debug: 'bg-slate-500/15 text-slate-400 border-slate-500/40',
  default: 'bg-slate-500/15 text-slate-400 border-slate-500/40',
};

const pulseColors: Record<string, string> = {
  Critical: 'bg-red-400',
  High: 'bg-orange-400',
  Medium: 'bg-yellow-400',
  Low: 'bg-blue-400',
  pass: 'bg-emerald-400',
  fail: 'bg-red-400',
  running: 'bg-cyan-400',
  testing: 'bg-cyan-400',
  analyzing: 'bg-purple-400',
};

const sizeStyles = {
  sm: 'text-xs px-1.5 py-0.5 gap-1',
  md: 'text-xs px-2 py-1 gap-1.5',
  lg: 'text-sm px-3 py-1.5 gap-2',
};

export default function Badge({
  variant,
  children,
  label,
  pulse = false,
  size = 'md',
  className,
}: BadgeProps) {
  const styles = variantStyles[variant] ?? variantStyles.default;
  const dotColor = pulseColors[variant];
  const text = children ?? label ?? variant;

  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border font-mono font-medium uppercase tracking-wider',
        styles,
        sizeStyles[size],
        className
      )}
    >
      {pulse && dotColor && (
        <span className="relative flex h-1.5 w-1.5 flex-shrink-0">
          <motion.span
            animate={{ scale: [1, 2, 1], opacity: [0.8, 0, 0.8] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className={clsx('absolute inline-flex h-full w-full rounded-full opacity-75', dotColor)}
          />
          <span className={clsx('relative inline-flex rounded-full h-1.5 w-1.5', dotColor)} />
        </span>
      )}
      {text}
    </span>
  );
}
