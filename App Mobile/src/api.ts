import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = '@artdoor_jogador_token';

// Conecta diretamente na API em produção (Render + Supabase) para funcionar na rua no 4G/5G!
// Para apontar para o servidor local, defina EXPO_PUBLIC_API_URL=http://localhost:3333
export const API_BASE =
  process.env.EXPO_PUBLIC_API_URL || 'https://artdoor-api.onrender.com';

let memoryToken: string | null = null;

export async function getToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = await AsyncStorage.getItem(TOKEN_KEY);
    return memoryToken;
  } catch {
    return null;
  }
}

export async function setToken(token: string | null): Promise<void> {
  memoryToken = token;
  try {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignora falha de storage em ambientes restritos
  }
}

export async function apiMobile<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.erro || `Erro na conexão (${res.status})`);
  }
  return data as T;
}
