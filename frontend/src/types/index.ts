export type SessionStatus = 'uploading' | 'analyzing' | 'running' | 'launching' | 'testing' | 'completed' | 'failed';
export type BugSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
export type LogLevel = 'info' | 'warn' | 'error' | 'debug';
export type TestStatus = 'pass' | 'fail' | 'skip' | 'running';

export interface Bug {
  id: string;
  severity: BugSeverity;
  category: string;
  confidence: number;
  module: string;
  description: string;
  reproSteps: string[];
  expected: string;
  actual: string;
  hypothesis: string;
  suggestion: string;
  screenshot?: string;
  consoleLogs: string[];
  networkErrors: string[];
  timestamp: string;
}

export interface TestResult {
  testId: string;
  testName: string;
  status: TestStatus;
  duration: number;
  screenshot?: string;
  error?: string;
  category?: string;   // optional — not always provided by the backend emitter
  details?: Record<string, unknown>;
}

export interface ExecutionSummary {
  totalTests: number;
  passed: number;
  failed: number;
  skipped: number;
  duration: number;
  coverage: number;
  bugsFound: number;
  criticalBugs: number;
}

export interface Session {
  id: string;
  projectName: string;
  framework?: string;
  packageManager?: string;
  port?: number;
  routes: string[];
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
  summary?: ExecutionSummary;
  bugs: Bug[];
  screenshots: string[];
}

export interface AgentStatus {
  sessionId: string;
  message: string;
  type: 'thinking' | 'action' | 'success' | 'error';
  timestamp: string;
}

export interface LogEntry {
  sessionId: string;
  level: LogLevel;
  message: string;
  timestamp: string;
  id: string;
}

export interface AgentProgress {
  sessionId: string;
  step: number;
  total: number;
  percentage: number;
  stepName: string;
}

export interface FrameworkInfo {
  sessionId: string;
  framework: string;
  version: string;
  packageManager: string;
}

export interface RouteDiscovery {
  sessionId: string;
  routes: string[];
}

export interface ExecutionComplete {
  sessionId: string;
  summary: ExecutionSummary;
}

export interface NavItem {
  label: string;
  path: string;
  icon: string;
  requiresSession?: boolean;
}

export interface AppContextType {
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;
  activeSessions: Session[];
  setActiveSessions: (sessions: Session[]) => void;
}
