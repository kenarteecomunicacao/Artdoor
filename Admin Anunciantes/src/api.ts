const TOKEN_KEY = 'artdoor_anunciante_token';
export const API_BASE = ((import.meta as any).env?.VITE_API_URL || '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path}`;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(t: string | null) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const isForm = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(apiUrl(path), { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.erro || `Erro (${res.status})`);
  return data as T;
}

export async function uploadCriativo(file: File): Promise<{ url: string; tamanho_bytes?: number; mimetype?: string }> {
  const fd = new FormData();
  fd.append('arquivo', file);
  return api('/api/anunciantes/upload', { method: 'POST', body: fd });
}

export async function consultarCnpj(cnpj: string) {
  const limpo = cnpj.replace(/\D/g, '');
  return api(`/api/cnpj/${limpo}`);
}
