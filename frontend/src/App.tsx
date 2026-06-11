import React, { createContext, useContext, useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Sidebar from './components/Layout/Sidebar';
import Header from './components/Layout/Header';
import UploadCenter from './pages/UploadCenter';
import LiveConsole from './pages/LiveConsole';
import AIAgentFeed from './pages/AIAgentFeed';
import TestReports from './pages/TestReports';
import BugDashboard from './pages/BugDashboard';
import ScreenshotViewer from './pages/ScreenshotViewer';
import ExecutionHistory from './pages/ExecutionHistory';
import Analytics from './pages/Analytics';
import { useSocket } from './hooks/useSocket';

interface AppContextType {
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;
  isSocketConnected: boolean;
}

export const AppContext = createContext<AppContextType>({
  activeSessionId: null,
  setActiveSessionId: () => {},
  isSocketConnected: false,
});

export const useAppContext = () => useContext(AppContext);

function AppLayout() {
  const { activeSessionId, isSocketConnected } = useAppContext();
  const socketData = useSocket(activeSessionId);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-950 grid-bg">
      {/* Scan line overlay */}
      <div className="scan-line" />

      {/* Sidebar */}
      <Sidebar isConnected={isSocketConnected || socketData.isConnected} />

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto relative z-10">
          <AnimatePresence mode="wait">
            <Routes>
              <Route path="/" element={<UploadCenter />} />
              <Route path="/console/:sessionId" element={<LiveConsole socketData={socketData} />} />
              <Route path="/agent/:sessionId" element={<AIAgentFeed socketData={socketData} />} />
              <Route path="/reports" element={<TestReports socketData={socketData} />} />
              <Route path="/bugs" element={<BugDashboard socketData={socketData} />} />
              <Route path="/screenshots/:sessionId" element={<ScreenshotViewer />} />
              <Route path="/history" element={<ExecutionHistory />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [activeSessionId, setActiveSessionIdState] = useState<string | null>(() => {
    return localStorage.getItem('sentinel_active_session');
  });
  const [isSocketConnected] = useState(false);

  const setActiveSessionId = useCallback((id: string | null) => {
    setActiveSessionIdState(id);
    if (id) {
      localStorage.setItem('sentinel_active_session', id);
    } else {
      localStorage.removeItem('sentinel_active_session');
    }
  }, []);

  return (
    <AppContext.Provider value={{ activeSessionId, setActiveSessionId, isSocketConnected }}>
      <BrowserRouter>
        <AppLayout />
      </BrowserRouter>
    </AppContext.Provider>
  );
}
