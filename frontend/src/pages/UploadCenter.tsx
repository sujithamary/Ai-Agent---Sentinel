import React, { useState, useRef, useCallback, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  FileArchive,
  Shield,
  Zap,
  Bug,
  FileText,
  Camera,
  Brain,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  Server,
  Eye,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { format } from 'date-fns';
import { uploadProject } from '../api/client';
import { useSessions } from '../hooks/useSessions';
import Badge from '../components/UI/Badge';
import { AppContext } from '../App';
import clsx from 'clsx';
import type { Session } from '../types';

const FEATURES = [
  {
    icon: Brain,
    title: 'AI-Powered Analysis',
    description: 'Intelligent code scanning and framework detection with neural pattern recognition.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/20',
  },
  {
    icon: Zap,
    title: 'Autonomous Testing',
    description: 'Self-directed test execution across all discovered routes without manual configuration.',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
  },
  {
    icon: Bug,
    title: 'Bug Detection',
    description: 'Real-time anomaly detection with severity classification and reproduction steps.',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
  },
  {
    icon: Layers,
    title: 'Selenium Scripts',
    description: 'Auto-generated Selenium test scripts exportable for CI/CD pipeline integration.',
    color: 'text-purple-400',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/20',
  },
  {
    icon: Eye,
    title: 'Visual Testing',
    description: 'Screenshot capture at every test step with visual regression comparison.',
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/20',
  },
  {
    icon: FileText,
    title: 'Instant Reports',
    description: 'Comprehensive executive and technical reports generated automatically post-session.',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
  },
];

const FRAMEWORK_BADGES = ['React', 'Next.js', 'Vue', 'Angular', 'Vite', 'Nuxt'];

const statusIcons: Record<string, React.ElementType> = {
  completed: CheckCircle2,
  failed: XCircle,
  testing: Zap,
  analyzing: Brain,
  uploading: Upload,
  launching: Server,
};

const statusColors: Record<string, string> = {
  completed: 'text-emerald-400',
  failed: 'text-red-400',
  testing: 'text-cyan-400',
  analyzing: 'text-purple-400',
  uploading: 'text-blue-400',
  launching: 'text-yellow-400',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function SessionRow({ session, onClick }: { session: Session; onClick: () => void }) {
  const Icon = statusIcons[session.status] ?? Clock;
  const color = statusColors[session.status] ?? 'text-slate-400';

  return (
    <motion.button
      whileHover={{ x: 4 }}
      onClick={onClick}
      className="w-full flex items-center gap-4 px-4 py-3 rounded-lg hover:bg-white/5 transition-colors text-left"
    >
      <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center flex-shrink-0">
        <Icon className={clsx('w-4 h-4', color)} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-200 truncate">{session.projectName}</p>
        <p className="text-xs text-slate-500 font-mono">
          {session.framework ?? 'Unknown'} · {format(new Date(session.createdAt), 'MMM d, HH:mm')}
        </p>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        {session.summary && (
          <div className="text-right">
            <p className="text-xs font-mono text-slate-400">
              {session.summary.passed}/{session.summary.totalTests} passed
            </p>
            <p className="text-xs font-mono text-red-400">
              {session.summary.bugsFound} bugs
            </p>
          </div>
        )}
        <Badge variant={session.status} size="sm" />
        <ChevronRight className="w-4 h-4 text-slate-600" />
      </div>
    </motion.button>
  );
}

export default function UploadCenter() {
  const navigate = useNavigate();
  const { setActiveSessionId } = useContext(AppContext);
  const { sessions, loading: sessionsLoading } = useSessions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newSessionId, setNewSessionId] = useState<string | null>(null);

  const handleFile = useCallback((file: File) => {
    setSelectedFile(file);
    setUploadError(null);
    setUploadState('idle');
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleUpload = useCallback(async () => {
    if (!selectedFile) return;
    setUploadState('uploading');
    setUploadProgress(0);
    setUploadError(null);

    // Simulate progress
    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => Math.min(prev + Math.random() * 15, 90));
    }, 200);

    try {
      const result = await uploadProject(selectedFile);
      clearInterval(progressInterval);
      setUploadProgress(100);
      setNewSessionId(result.sessionId);
      setActiveSessionId(result.sessionId);

      setUploadState('success');

      // Navigate first — LiveConsole will join the socket room and THEN start the pipeline
      // so no socket events are missed due to race condition
      setTimeout(() => {
        navigate(`/console/${result.sessionId}?autostart=true`);
      }, 800);
    } catch (err) {
      clearInterval(progressInterval);
      setUploadState('error');
      setUploadProgress(0);
      setUploadError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    }
  }, [selectedFile, setActiveSessionId, navigate]);

  const recentSessions = sessions.slice(0, 5);

  return (
    <div className="min-h-full p-6 space-y-8">
      {/* Hero Section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center pt-4 pb-2"
      >
        <div className="flex items-center justify-center gap-3 mb-4">
          <motion.div
            animate={{ boxShadow: ['0 0 20px rgba(6,182,212,0.4)', '0 0 40px rgba(6,182,212,0.7)', '0 0 20px rgba(6,182,212,0.4)'] }}
            transition={{ duration: 2.5, repeat: Infinity }}
            className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center"
          >
            <Shield className="w-8 h-8 text-white" />
          </motion.div>
        </div>
        <h1 className="text-4xl font-black tracking-tight gradient-text mb-2">
          Sentinel-X AI
        </h1>
        <p className="text-lg text-slate-400 font-light">
          Autonomous Intelligence QA Platform
        </p>
        <p className="text-sm text-slate-600 mt-2 max-w-lg mx-auto">
          Upload your project and let AI autonomously discover routes, execute comprehensive tests, and generate actionable bug reports.
        </p>
      </motion.div>

      {/* Upload Zone */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="max-w-2xl mx-auto"
      >
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !selectedFile && fileInputRef.current?.click()}
          className={clsx(
            'relative rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden',
            isDragging
              ? 'border-cyan-400 bg-cyan-500/10 shadow-glow-cyan'
              : selectedFile
              ? 'border-cyan-500/40 bg-slate-900/60 cursor-default'
              : 'border-slate-700 hover:border-cyan-500/50 hover:bg-slate-900/40 bg-slate-900/20'
          )}
        >
          {/* Background glow effect */}
          {isDragging && (
            <div className="absolute inset-0 bg-cyan-500/5 pointer-events-none" />
          )}

          <div className="p-8 text-center">
            {!selectedFile ? (
              <>
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                  className="flex justify-center mb-4"
                >
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 flex items-center justify-center">
                    <Upload className="w-8 h-8 text-cyan-400" />
                  </div>
                </motion.div>

                <h3 className="text-lg font-semibold text-slate-200 mb-1">
                  {isDragging ? 'Drop your project here' : 'Drop your project here or click to browse'}
                </h3>
                <p className="text-sm text-slate-500 mb-5">
                  Supports .zip files and project folders — max 500MB
                </p>

                {/* Framework badges */}
                <div className="flex flex-wrap justify-center gap-2">
                  {FRAMEWORK_BADGES.map((fw) => (
                    <span
                      key={fw}
                      className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 text-xs font-mono text-slate-400"
                    >
                      {fw}
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {/* File info */}
                <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 text-left">
                  <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
                    <FileArchive className="w-6 h-6 text-cyan-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-200 truncate">{selectedFile.name}</p>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      {formatBytes(selectedFile.size)} · {selectedFile.type || 'application/zip'}
                    </p>
                  </div>
                  {uploadState === 'idle' && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedFile(null); }}
                      className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-500 hover:text-slate-300 transition-colors"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Progress bar */}
                {uploadState === 'uploading' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-cyan-400">Uploading project...</span>
                      <span className="text-slate-400">{Math.round(uploadProgress)}%</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full progress-gradient rounded-full"
                        animate={{ width: `${uploadProgress}%` }}
                        transition={{ duration: 0.3 }}
                      />
                    </div>
                  </div>
                )}

                {/* Success state */}
                {uploadState === 'success' && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-emerald-400">Upload successful!</p>
                      <p className="text-xs text-emerald-600">Redirecting to Live Console...</p>
                    </div>
                  </motion.div>
                )}

                {/* Error state */}
                {uploadState === 'error' && uploadError && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20"
                  >
                    <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-red-400">{uploadError}</p>
                  </motion.div>
                )}

                {/* Action buttons */}
                {uploadState === 'idle' && (
                  <div className="flex gap-3">
                    <button
                      onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                      className="flex-1 py-2.5 rounded-xl border border-slate-700 text-slate-400 text-sm hover:border-slate-500 hover:text-slate-200 transition-all"
                    >
                      Change File
                    </button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={(e) => { e.stopPropagation(); handleUpload(); }}
                      className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-gray-950 font-bold text-sm shadow-glow-cyan hover:shadow-glow-cyan-lg transition-all flex items-center justify-center gap-2"
                    >
                      <Zap className="w-4 h-4" />
                      Launch Test
                    </motion.button>
                  </div>
                )}

                {uploadState === 'error' && (
                  <button
                    onClick={(e) => { e.stopPropagation(); handleUpload(); }}
                    className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400 text-sm font-medium hover:bg-red-500/30 transition-all"
                  >
                    Retry Upload
                  </button>
                )}
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,.tar,.tar.gz,application/zip"
            className="hidden"
            onChange={handleFileInput}
          />
        </div>
      </motion.div>

      {/* Recent Sessions */}
      {(recentSessions.length > 0 || sessionsLoading) && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="max-w-2xl mx-auto"
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-widest">
              Recent Sessions
            </h2>
            <button
              onClick={() => navigate('/history')}
              className="text-xs text-cyan-500 hover:text-cyan-400 font-mono flex items-center gap-1"
            >
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="glass rounded-xl border border-cyan-500/10 overflow-hidden">
            {sessionsLoading && recentSessions.length === 0 ? (
              <div className="p-6 flex items-center justify-center">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                  className="w-5 h-5 border-2 border-cyan-500/30 border-t-cyan-500 rounded-full"
                />
              </div>
            ) : (
              <div className="divide-y divide-slate-800/50">
                {recentSessions.map((session) => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    onClick={() => {
                      setActiveSessionId(session.id);
                      navigate(`/console/${session.id}`);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Features Grid */}
      <div className="max-w-4xl mx-auto">
        <motion.h2
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="text-sm font-semibold text-slate-400 uppercase tracking-widest text-center mb-6"
        >
          Platform Capabilities
        </motion.h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((feature, i) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 + i * 0.08 }}
                whileHover={{ y: -4, scale: 1.01 }}
                className={clsx(
                  'glass rounded-xl border p-4 transition-all duration-200 hover:border-cyan-500/30',
                  feature.border
                )}
              >
                <div className={clsx('w-9 h-9 rounded-lg flex items-center justify-center mb-3', feature.bg, 'border', feature.border)}>
                  <Icon className={clsx('w-5 h-5', feature.color)} />
                </div>
                <h3 className="text-sm font-semibold text-slate-200 mb-1">{feature.title}</h3>
                <p className="text-xs text-slate-500 leading-relaxed">{feature.description}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
