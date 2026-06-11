import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import type {
  AgentStatus,
  AgentProgress,
  TestResult,
  Bug,
  LogEntry,
  Session,
  ExecutionSummary,
  FrameworkInfo,
} from '../types';

interface UseSocketReturn {
  agentStatuses: AgentStatus[];
  progress: AgentProgress | null;
  testResults: TestResult[];
  bugs: Bug[];
  logs: LogEntry[];
  isConnected: boolean;
  isRoomJoined: boolean;   // true once server confirms 'joined:session'
  currentSession: Partial<Session> | null;
  discoveredRoutes: string[];
  frameworkInfo: FrameworkInfo | null;
  executionSummary: ExecutionSummary | null;
  clearLogs: () => void;
}

let logIdCounter = 0;

export function useSocket(sessionId: string | null): UseSocketReturn {
  const socketRef = useRef<Socket | null>(null);
  const sessionIdRef = useRef<string | null>(sessionId); // always holds latest sessionId for reconnect handler
  const [isConnected, setIsConnected] = useState(false);
  const [isRoomJoined, setIsRoomJoined] = useState(false);
  const [agentStatuses, setAgentStatuses] = useState<AgentStatus[]>([]);
  const [progress, setProgress] = useState<AgentProgress | null>(null);
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [bugs, setBugs] = useState<Bug[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [currentSession, setCurrentSession] = useState<Partial<Session> | null>(null);
  const [discoveredRoutes, setDiscoveredRoutes] = useState<string[]>([]);
  const [frameworkInfo, setFrameworkInfo] = useState<FrameworkInfo | null>(null);
  const [executionSummary, setExecutionSummary] = useState<ExecutionSummary | null>(null);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  useEffect(() => {
    const socket = io('http://localhost:3001', {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      timeout: 20000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      console.log('[Socket] Connected:', socket.id);

      // Re-join the session room on every (re)connect — the server forgets rooms on disconnect
      const currentSessionId = sessionIdRef.current;
      if (currentSessionId) {
        socket.emit('join:session', currentSessionId);
        console.log('[Socket] Re-joining session room after reconnect:', currentSessionId);
      }
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      setIsRoomJoined(false);
      console.log('[Socket] Disconnected');
    });

    socket.on('connect_error', (err) => {
      console.warn('[Socket] Connection error:', err.message);
      setIsConnected(false);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Keep ref in sync so the reconnect handler always sees the latest sessionId
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  // Join/leave session rooms
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    setIsRoomJoined(false);

    if (sessionId) {
      // Send as plain string — backend checks: typeof sessionId === 'string'
      socket.emit('join:session', sessionId);
      console.log('[Socket] Emitted join:session for:', sessionId);

      // Reset state for new session
      setAgentStatuses([]);
      setProgress(null);
      setTestResults([]);
      setBugs([]);
      setLogs([]);
      setDiscoveredRoutes([]);
      setFrameworkInfo(null);
      setExecutionSummary(null);
    }

    const handleJoined = (data: { sessionId: string }) => {
      if (data.sessionId === sessionId) {
        setIsRoomJoined(true);
        console.log('[Socket] Room confirmed joined:', data.sessionId);
      }
    };

    socket.on('joined:session', handleJoined);

    return () => {
      socket.off('joined:session', handleJoined);
      if (sessionId) {
        socket.emit('leave:session', sessionId);
      }
    };
  }, [sessionId]);

  // Event listeners
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const handleAgentStatus = (data: AgentStatus) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setAgentStatuses((prev) => [...prev.slice(-49), data]);
    };

    const handleAgentProgress = (data: AgentProgress) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setProgress(data);
    };

    const handleTestResult = (data: TestResult & { sessionId: string }) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setTestResults((prev) => {
        const existing = prev.findIndex((t) => t.testId === data.testId);
        if (existing >= 0) {
          const updated = [...prev];
          updated[existing] = data;
          return updated;
        }
        return [...prev, data];
      });
    };

    const handleBugDetected = (data: { sessionId: string; bug: Bug }) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setBugs((prev) => {
        const exists = prev.find((b) => b.id === data.bug.id);
        if (exists) return prev;
        return [...prev, data.bug];
      });
    };

    const handleExecutionComplete = (data: { sessionId: string; summary: ExecutionSummary }) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setExecutionSummary(data.summary);
      setCurrentSession((prev) => ({
        ...prev,
        status: 'completed',
        summary: data.summary,
      }));
    };

    const handleLogEntry = (data: Omit<LogEntry, 'id'> & { sessionId: string }) => {
      if (sessionId && data.sessionId !== sessionId) return;
      const entry: LogEntry = {
        ...data,
        id: `log-${++logIdCounter}-${Date.now()}`,
      };
      setLogs((prev) => [...prev.slice(-499), entry]);
    };

    const handleFrameworkDetected = (data: FrameworkInfo) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setFrameworkInfo(data);
      setCurrentSession((prev) => ({
        ...prev,
        framework: data.framework,
        packageManager: data.packageManager,
      }));
    };

    const handleRoutesDiscovered = (data: { sessionId: string; routes: string[] }) => {
      if (sessionId && data.sessionId !== sessionId) return;
      setDiscoveredRoutes(data.routes);
      setCurrentSession((prev) => ({
        ...prev,
        routes: data.routes,
      }));
    };

    socket.on('agent:status', handleAgentStatus);
    socket.on('agent:progress', handleAgentProgress);
    socket.on('test:result', handleTestResult);
    socket.on('bug:detected', handleBugDetected);
    socket.on('execution:complete', handleExecutionComplete);
    socket.on('log:entry', handleLogEntry);
    socket.on('framework:detected', handleFrameworkDetected);
    socket.on('routes:discovered', handleRoutesDiscovered);

    return () => {
      socket.off('agent:status', handleAgentStatus);
      socket.off('agent:progress', handleAgentProgress);
      socket.off('test:result', handleTestResult);
      socket.off('bug:detected', handleBugDetected);
      socket.off('execution:complete', handleExecutionComplete);
      socket.off('log:entry', handleLogEntry);
      socket.off('framework:detected', handleFrameworkDetected);
      socket.off('routes:discovered', handleRoutesDiscovered);
    };
  }, [sessionId]);

  return {
    agentStatuses,
    progress,
    testResults,
    bugs,
    logs,
    isConnected,
    isRoomJoined,
    currentSession,
    discoveredRoutes,
    frameworkInfo,
    executionSummary,
    clearLogs,
  };
}
