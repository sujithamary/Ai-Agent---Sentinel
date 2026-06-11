import React from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Minus, LucideIcon } from 'lucide-react';
import clsx from 'clsx';

interface MetricCardProps {
  value: string | number | React.ReactNode;
  label: string;
  icon?: LucideIcon;
  trend?: number; // positive = up, negative = down
  trendLabel?: string;
  color?: 'cyan' | 'green' | 'red' | 'blue' | 'purple' | 'orange';
  glow?: boolean;
  animate?: boolean;
  delay?: number;
  className?: string;
  sublabel?: string;
}

const colorConfig = {
  cyan: {
    text: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/20',
    icon: 'text-cyan-400',
    shadow: 'shadow-glow-cyan',
  },
  green: {
    text: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    icon: 'text-emerald-400',
    shadow: 'shadow-glow-green',
  },
  red: {
    text: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    icon: 'text-red-400',
    shadow: 'shadow-glow-red',
  },
  blue: {
    text: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
    icon: 'text-blue-400',
    shadow: 'shadow-glow-blue',
  },
  purple: {
    text: 'text-purple-400',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/20',
    icon: 'text-purple-400',
    shadow: '',
  },
  orange: {
    text: 'text-orange-400',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/20',
    icon: 'text-orange-400',
    shadow: '',
  },
};

export default function MetricCard({
  value,
  label,
  icon: Icon,
  trend,
  trendLabel,
  color = 'cyan',
  glow = false,
  animate = true,
  delay = 0,
  className,
  sublabel,
}: MetricCardProps) {
  const cfg = colorConfig[color];
  const hasTrend = trend !== undefined;

  return (
    <motion.div
      initial={animate ? { opacity: 0, y: 16 } : {}}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
      className={clsx(
        'glass rounded-xl border p-4 flex flex-col gap-3',
        cfg.border,
        glow && cfg.shadow,
        className
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-500 font-medium uppercase tracking-wider truncate">{label}</p>
          {sublabel && (
            <p className="text-xs text-slate-600 mt-0.5">{sublabel}</p>
          )}
        </div>
        {Icon && (
          <div className={clsx('p-2 rounded-lg', cfg.bg, 'flex-shrink-0 ml-2')}>
            <Icon className={clsx('w-4 h-4', cfg.icon)} />
          </div>
        )}
      </div>

      {/* Value */}
      <div className={clsx('text-3xl font-bold font-mono tabular-nums', cfg.text)}>
        {animate ? (
          <motion.span
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: delay + 0.2 }}
          >
            {value}
          </motion.span>
        ) : (
          value
        )}
      </div>

      {/* Trend */}
      {hasTrend && (
        <div className="flex items-center gap-1.5">
          {trend! > 0 ? (
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          ) : trend! < 0 ? (
            <TrendingDown className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <Minus className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span
            className={clsx(
              'text-xs font-medium',
              trend! > 0 ? 'text-emerald-400' : trend! < 0 ? 'text-red-400' : 'text-slate-500'
            )}
          >
            {trend! > 0 ? '+' : ''}{trend}%
          </span>
          {trendLabel && (
            <span className="text-xs text-slate-600">{trendLabel}</span>
          )}
        </div>
      )}
    </motion.div>
  );
}
