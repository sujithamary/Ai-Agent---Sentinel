import axios from 'axios';
import type { Session, Bug } from '../types';

export const BACKEND_URL = (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:3001';

/**
 * Converts a backend-relative screenshot/asset path into a full URL.
 * Screenshot paths arrive as "/screenshots/<sessionId>/screenshots/<file>.png".
 * They must be fetched from the backend origin, not the Vite dev server.
 */
export function assetUrl(relativePath: string | null | undefined): string | undefined {
  if (!relativePath) return undefined;
  // Already absolute (e.g. blob: or data:) — return as-is
  if (/^(https?:|blob:|data:)/.test(relativePath)) return relativePath;
  return BACKEND_URL + relativePath;
}

const api = axios.create({
  baseURL: BACKEND_URL,
  timeout: 30000,
  // No global Content-Type — each request sets its own
  // (multipart uploads need the auto-generated boundary, not a hardcoded value)
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('[API Error]', error.response?.data || error.message);
    return Promise.reject(error);
  }
);

export async function uploadProject(file: File): Promise<{ sessionId: string; projectName: string; uploadedAt: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/api/upload', formData, {
    // Do NOT set Content-Type manually — axios must auto-generate it
    // so it includes the multipart boundary (e.g. multipart/form-data; boundary=----xyz)
    headers: { 'Content-Type': undefined },
    onUploadProgress: (progressEvent) => {
      const pct = Math.round((progressEvent.loaded * 100) / (progressEvent.total ?? 1));
      console.log(`Upload progress: ${pct}%`);
    },
  });
  return response.data;
}

export async function getSessions(): Promise<Session[]> {
  const response = await api.get('/api/sessions');
  return response.data;
}

export async function getSession(id: string): Promise<Session> {
  const response = await api.get(`/api/sessions/${id}`);
  return response.data;
}

export async function startTesting(id: string): Promise<void> {
  await api.post(`/api/sessions/${id}/start`);
}

export async function getSessionBugs(id: string): Promise<Bug[]> {
  const response = await api.get(`/api/sessions/${id}/bugs`);
  return response.data;
}

export async function getSessionScreenshots(id: string): Promise<Array<string | { filename?: string; path?: string; testName?: string }>> {
  const response = await api.get(`/api/sessions/${id}/screenshots`);
  return response.data;
}

export async function getSessionReport(id: string): Promise<unknown> {
  const response = await api.get(`/api/sessions/${id}/report`);
  return response.data;
}

export async function deleteSession(id: string): Promise<void> {
  await api.delete(`/api/sessions/${id}`);
}

export default api;
