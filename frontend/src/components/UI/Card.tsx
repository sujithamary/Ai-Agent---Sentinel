import React from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';

interface CardProps {
  children: React.ReactNode;
  title?: string;
  titleRight?: React.ReactNode;
  glow?: 'cyan' | 'green' | 'red' | 'blue' | 'none';
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  animate?: boolean;
  delay?: number;
  onClick?: () => void;
  hover?: boolean;
}

const glowStyles = {
  cyan: 'border-cyan-500/30 shadow-glow-cyan',
  green: 'border-emerald-500/30 shadow-glow-green',
  red: 'border-red-500/30 shadow-glow-red',
  blue: 'border-blue-500/30 shadow-glow-blue',
  none: 'border-cyan-500/10',
};

const paddingStyles = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export default function Card({
  children,
  title,
  titleRight,
  glow = 'none',
  className,
  padding = 'md',
  animate = true,
  delay = 0,
  onClick,
  hover = false,
}: CardProps) {
  const content = (
    <div
      className={clsx(
        'glass rounded-xl border',
        glowStyles[glow],
        hover && 'cursor-pointer hover:border-cyan-500/40 hover:bg-slate-900/80 transition-all duration-200',
        paddingStyles[padding],
        className
      )}
      onClick={onClick}
    >
      {(title || titleRight) && (
        <div className={clsx(
          'flex items-center justify-between',
          padding !== 'none' && children && 'mb-4'
        )}>
          {title && (
            <h3 className="text-sm font-semibold text-slate-300 tracking-wide uppercase">
              {title}
            </h3>
          )}
          {titleRight && (
            <div className="flex items-center gap-2">{titleRight}</div>
          )}
        </div>
      )}
      {children}
    </div>
  );

  if (!animate) return content;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
    >
      {content}
    </motion.div>
  );
}
