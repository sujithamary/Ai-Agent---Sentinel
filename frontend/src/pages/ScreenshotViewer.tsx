import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Columns,
  Grid3X3,
  Download,
  Clock,
  Globe,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { format } from 'date-fns';
import { getSessionScreenshots, assetUrl } from '../api/client';
import clsx from 'clsx';

// session.screenshots is an array of { filename, path, testName } objects (or legacy strings)
type ScreenshotItem = string | { filename?: string; path?: string; testName?: string };

interface ScreenshotMeta {
  url: string;
  timestamp: string;
  pageUrl?: string;
  label?: string;
  index: number;
}

function parseScreenshotMeta(item: ScreenshotItem, index: number): ScreenshotMeta {
  // Normalise: both legacy string paths and new object shape produce a full URL
  const relativePath = typeof item === 'string' ? item : (item.path ?? item.filename ?? '');
  const url = assetUrl(relativePath) ?? relativePath;
  const label = typeof item === 'object' ? (item.filename ?? `Screenshot ${index + 1}`) : `Screenshot ${index + 1}`;
  const pageUrl = typeof item === 'object' && item.testName ? item.testName : undefined;
  return {
    url,
    timestamp: new Date(Date.now() - index * 8000).toISOString(),
    pageUrl,
    label,
    index,
  };
}

export default function ScreenshotViewer() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [screenshots, setScreenshots] = useState<ScreenshotMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [gridCols, setGridCols] = useState<2 | 3>(3);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSelected, setCompareSelected] = useState<number[]>([]);

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);
    getSessionScreenshots(sessionId)
      .then((urls) => {
        setScreenshots(urls.map((url, i) => parseScreenshotMeta(url, i)));
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load screenshots');
        setLoading(false);
      });
  }, [sessionId]);

  const openLightbox = useCallback((index: number) => {
    if (compareMode) {
      setCompareSelected((prev) => {
        if (prev.includes(index)) return prev.filter((i) => i !== index);
        if (prev.length >= 2) return [prev[1], index];
        return [...prev, index];
      });
      return;
    }
    setLightboxIndex(index);
  }, [compareMode]);

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);

  const prevImage = useCallback(() => {
    setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)));
  }, []);

  const nextImage = useCallback(() => {
    setLightboxIndex((i) => (i === null ? null : Math.min(screenshots.length - 1, i + 1)));
  }, [screenshots.length]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'ArrowLeft') prevImage();
      if (e.key === 'ArrowRight') nextImage();
      if (e.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, prevImage, nextImage, closeLightbox]);

  const handleDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.click();
  };

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <Camera className="w-5 h-5 text-cyan-400" />
          <div>
            <h2 className="text-sm font-bold text-slate-200">Screenshot Gallery</h2>
            <p className="text-xs text-slate-500 font-mono">{screenshots.length} captures · {sessionId?.slice(0, 10)}...</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Compare mode toggle */}
          <button
            onClick={() => { setCompareMode((p) => !p); setCompareSelected([]); }}
            className={clsx(
              'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition-all',
              compareMode
                ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-400'
                : 'border-slate-700 text-slate-500 hover:border-slate-600 hover:text-slate-300'
            )}
          >
            {compareMode ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
            Compare
          </button>

          {/* Grid toggle */}
          <button
            onClick={() => setGridCols(gridCols === 3 ? 2 : 3)}
            className="p-1.5 rounded-lg border border-slate-700 text-slate-500 hover:text-slate-300 hover:border-slate-600 transition-colors"
          >
            {gridCols === 3 ? <Grid3X3 className="w-4 h-4" /> : <Columns className="w-4 h-4" />}
          </button>
        </div>
      </motion.div>

      {/* Compare mode banner */}
      <AnimatePresence>
        {compareMode && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="glass rounded-xl border border-cyan-500/30 p-3 flex items-center gap-3"
          >
            <Columns className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <p className="text-xs text-cyan-400">
              Select 2 screenshots to compare. {compareSelected.length === 0 ? 'Click any screenshot to select.' : `${compareSelected.length}/2 selected.`}
            </p>
            {compareSelected.length === 2 && (
              <span className="ml-auto text-xs text-cyan-300 font-mono">
                Comparing #{compareSelected[0] + 1} and #{compareSelected[1] + 1}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compare view */}
      {compareMode && compareSelected.length === 2 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid grid-cols-2 gap-4"
        >
          {compareSelected.map((idx) => {
            const s = screenshots[idx];
            return (
              <div key={idx} className="glass rounded-xl border border-cyan-500/20 overflow-hidden">
                <div className="px-3 py-2 border-b border-cyan-500/10 flex items-center gap-2">
                  <span className="text-xs font-mono text-cyan-400">#{idx + 1}</span>
                  <span className="text-xs text-slate-500 font-mono truncate">{s?.pageUrl}</span>
                </div>
                <img src={s?.url} alt={`Screenshot ${idx + 1}`} className="w-full object-cover max-h-64" />
              </div>
            );
          })}
        </motion.div>
      )}

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            className="w-8 h-8 border-2 border-cyan-500/30 border-t-cyan-500 rounded-full"
          />
        </div>
      ) : error ? (
        <div className="glass rounded-xl border border-red-500/20 p-8 text-center">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      ) : screenshots.length === 0 ? (
        <div className="glass rounded-xl border border-cyan-500/10 p-16 text-center">
          <Camera className="w-12 h-12 text-slate-700 mx-auto mb-4" />
          <p className="text-sm text-slate-600">No screenshots captured yet</p>
          <p className="text-xs text-slate-700 mt-1">Screenshots will appear here during testing</p>
        </div>
      ) : (
        <div className={clsx('grid gap-4', gridCols === 3 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2')}>
          {screenshots.map((s, i) => (
            <motion.div
              key={s.url}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.06 }}
              onClick={() => openLightbox(i)}
              className={clsx(
                'glass rounded-xl border overflow-hidden cursor-pointer group transition-all duration-200',
                compareMode && compareSelected.includes(i)
                  ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                  : 'border-cyan-500/10 hover:border-cyan-500/40 hover:shadow-glow-cyan'
              )}
            >
              {/* Image */}
              <div className="relative overflow-hidden bg-slate-900 aspect-video">
                <img
                  src={s.url}
                  alt={s.label}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
                {/* Hover overlay */}
                <div className="absolute inset-0 bg-cyan-500/0 group-hover:bg-cyan-500/10 transition-colors flex items-center justify-center">
                  <ZoomIn className="w-8 h-8 text-white opacity-0 group-hover:opacity-70 transition-opacity" />
                </div>
                {/* Index badge */}
                <div className="absolute top-2 left-2 bg-gray-950/80 rounded-md px-1.5 py-0.5 text-xs font-mono text-slate-400">
                  #{i + 1}
                </div>
              </div>

              {/* Metadata */}
              <div className="p-3 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Globe className="w-3 h-3 text-slate-600 flex-shrink-0" />
                  <span className="text-xs font-mono text-slate-500 truncate">{s.pageUrl ?? '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-slate-600" />
                    <span className="text-xs text-slate-600 font-mono">
                      {format(new Date(s.timestamp), 'HH:mm:ss')}
                    </span>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDownload(s.url, `screenshot-${i + 1}.png`); }}
                    className="p-1 rounded hover:bg-slate-700 text-slate-600 hover:text-slate-300 transition-colors"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      <AnimatePresence>
        {lightboxIndex !== null && screenshots[lightboxIndex] && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gray-950/95 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={closeLightbox}
          >
            <motion.div
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="glass rounded-2xl border border-cyan-500/20 overflow-hidden max-w-4xl w-full max-h-[90vh] flex flex-col"
            >
              {/* Lightbox header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/10 flex-shrink-0">
                <div className="flex items-center gap-3">
                  <Camera className="w-4 h-4 text-cyan-400" />
                  <span className="text-sm font-mono text-slate-300">
                    Screenshot {lightboxIndex + 1} of {screenshots.length}
                  </span>
                  <span className="text-xs font-mono text-slate-600">
                    {screenshots[lightboxIndex].pageUrl}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDownload(screenshots[lightboxIndex].url, `screenshot-${lightboxIndex + 1}.png`)}
                    className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={closeLightbox}
                    className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Image */}
              <div className="flex-1 overflow-hidden relative min-h-0">
                <img
                  src={screenshots[lightboxIndex].url}
                  alt={`Screenshot ${lightboxIndex + 1}`}
                  className="w-full h-full object-contain"
                />

                {/* Navigation arrows */}
                {lightboxIndex > 0 && (
                  <button
                    onClick={prevImage}
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-xl glass border border-cyan-500/20 text-slate-300 hover:text-cyan-400 transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}
                {lightboxIndex < screenshots.length - 1 && (
                  <button
                    onClick={nextImage}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-xl glass border border-cyan-500/20 text-slate-300 hover:text-cyan-400 transition-colors"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 border-t border-cyan-500/10 flex items-center gap-4 flex-shrink-0">
                <Clock className="w-3.5 h-3.5 text-slate-600" />
                <span className="text-xs font-mono text-slate-500">
                  {format(new Date(screenshots[lightboxIndex].timestamp), 'PPpp')}
                </span>
                {/* Thumbnail strip */}
                <div className="ml-auto flex gap-1.5 overflow-x-auto">
                  {screenshots.slice(Math.max(0, lightboxIndex - 2), lightboxIndex + 3).map((s, i) => {
                    const actualIdx = Math.max(0, lightboxIndex - 2) + i;
                    return (
                      <button
                        key={actualIdx}
                        onClick={() => setLightboxIndex(actualIdx)}
                        className={clsx(
                          'w-10 h-7 rounded overflow-hidden border flex-shrink-0 transition-all',
                          actualIdx === lightboxIndex
                            ? 'border-cyan-400 opacity-100'
                            : 'border-slate-700 opacity-50 hover:opacity-80'
                        )}
                      >
                        <img src={s.url} alt="" className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
