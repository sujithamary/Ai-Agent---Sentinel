import { useState, useEffect, useCallback, useRef } from 'react';
import type { Session } from '../types';
import { getSessions, getSession, deleteSession as apiDeleteSession } from '../api/client';

interface UseSessionsReturn {
  sessions: Session[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  getSessionById: (id: string) => Promise<Session | null>;
  removeSession: (id: string) => Promise<void>;
  setCurrentSession: (session: Session) => void;
  currentSession: Session | null;
}

const POLL_INTERVAL = 30000; // 30 seconds — only for idle refresh

export function useSessions(): UseSessionsReturn {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentSession, setCurrentSessionState] = useState<Session | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    if (!mountedRef.current) return;
    try {
      setLoading(true);
      setError(null);
      const data = await getSessions();
      if (mountedRef.current) {
        setSessions(data);
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = err instanceof Error ? err.message : 'Failed to fetch sessions';
        setError(msg);
        // Don't clear sessions on error — keep stale data
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const getSessionById = useCallback(async (id: string): Promise<Session | null> => {
    try {
      const session = await getSession(id);
      // Update in list
      setSessions((prev) => {
        const idx = prev.findIndex((s) => s.id === id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = session;
          return updated;
        }
        return [session, ...prev];
      });
      return session;
    } catch (err) {
      console.error('[useSessions] getSessionById error:', err);
      return null;
    }
  }, []);

  const removeSession = useCallback(async (id: string): Promise<void> => {
    try {
      await apiDeleteSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (currentSession?.id === id) {
        setCurrentSessionState(null);
      }
    } catch (err) {
      console.error('[useSessions] removeSession error:', err);
      throw err;
    }
  }, [currentSession]);

  const setCurrentSession = useCallback((session: Session) => {
    setCurrentSessionState(session);
    // Also update in list
    setSessions((prev) => {
      const idx = prev.findIndex((s) => s.id === session.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = session;
        return updated;
      }
      return [session, ...prev];
    });
  }, []);

  // Initial fetch
  useEffect(() => {
    mountedRef.current = true;
    refresh();

    // Poll for updates
    pollRef.current = setInterval(() => {
      refresh();
    }, POLL_INTERVAL);

    return () => {
      mountedRef.current = false;
      if (pollRef.current) {
        clearInterval(pollRef.current);
      }
    };
  }, [refresh]);

  // Poll active sessions more frequently
  useEffect(() => {
    const activeSessions = sessions.filter(
      (s) => s.status !== 'completed' && s.status !== 'failed'
    );

    if (activeSessions.length === 0) return;

    const fastPoll = setInterval(async () => {
      for (const session of activeSessions) {
        await getSessionById(session.id);
      }
    }, 5000); // 5s only when a test is actively running

    return () => clearInterval(fastPoll);
  }, [sessions, getSessionById]);

  return {
    sessions,
    loading,
    error,
    refresh,
    getSessionById,
    removeSession,
    setCurrentSession,
    currentSession,
  };
}
