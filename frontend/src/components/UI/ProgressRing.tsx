import React from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';

interface ProgressRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  color?: 'cyan' | 'green' | 'red' | 'blue' | 'purple';
  label?: string;
  sublabel?: string;
  animate?: boolean;
  className?: string;
}

const colorMap = {
  cyan: '#06b6d4',
  green: '#10b981',
  red: '#ef4444',
  blue: '#3b82f6',
  purple: '#8b5cf6',
};

const trackColorMap = {
  cyan: 'rgba(6,182,212,0.1)',
  green: 'rgba(16,185,129,0.1)',
  red: 'rgba(239,68,68,0.1)',
  blue: 'rgba(59,130,246,0.1)',
  purple: 'rgba(139,92,246,0.1)',
};

export default function ProgressRing({
  percentage,
  size = 80,
  strokeWidth = 6,
  color = 'cyan',
  label,
  sublabel,
  animate = true,
  className,
}: ProgressRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const clampedPct = Math.min(100, Math.max(0, percentage));
  const offset = circumference - (clampedPct / 100) * circumference;
  const strokeColor = colorMap[color];
  const trackColor = trackColorMap[color];

  return (
    <div className={clsx('relative inline-flex items-center justify-center', className)}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: 'rotate(-90deg)' }}
      >
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        {/* Progress */}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={animate ? { strokeDashoffset: circumference } : { strokeDashoffset: offset }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: 'easeInOut', delay: 0.2 }}
          style={{ filter: `drop-shadow(0 0 6px ${strokeColor}60)` }}
        />
      </svg>

      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label !== undefined ? (
          <>
            <motion.span
              initial={animate ? { opacity: 0 } : {}}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="text-sm font-bold font-mono"
              style={{ color: strokeColor }}
            >
              {label}
            </motion.span>
            {sublabel && (
              <span className="text-xs text-slate-500 mt-0.5">{sublabel}</span>
            )}
          </>
        ) : (
          <motion.span
            initial={animate ? { opacity: 0 } : {}}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="text-sm font-bold font-mono"
            style={{ color: strokeColor }}
          >
            {clampedPct}%
          </motion.span>
        )}
      </div>
    </div>
  );
}
