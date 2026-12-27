export const API_BASE = ((import.meta as any).env?.VITE_API_URL || '').replace(/\/+$/, '');

export const PORTAL_URLS = {
  admin: ((import.meta as any).env?.VITE_URL_ADMIN || 'http://localhost:5173').replace(/\/+$/, ''),
  anunciantes: ((import.meta as any).env?.VITE_URL_ANUNCIANTES || 'http://localhost:5175').replace(/\/+$/, ''),
  parceiros: ((import.meta as any).env?.VITE_URL_PARCEIROS || 'http://localhost:5176').replace(/\/+$/, ''),
  app: ((import.meta as any).env?.VITE_URL_APP || 'http://localhost:8081').replace(/\/+$/, ''),
};

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path}`;
}
