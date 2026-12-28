import { Platform, Vibration } from 'react-native';

export type PermStatus = 'granted' | 'denied' | 'default' | 'unsupported';
export type TipoSomAlerta = 'obra_proxima' | 'coleta' | 'clique_link';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Desbloqueia o áudio no Safari (iOS) e Chrome durante um toque do usuário
 * (ex.: ao tocar em "Ativar GPS Real" ou "Testar alerta").
 */
export function unlockAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // ignora ambientes sem Web Audio
  }
}

/**
 * Emite um aviso sonoro agradável (sino harmônico) + vibração tátil leve.
 */
export function playAlertSound(tipo: TipoSomAlerta = 'obra_proxima') {
  // Vibração leve (Android / navegadores compatíveis)
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(tipo === 'coleta' ? [90, 50, 140] : [120, 70, 120]);
    } else if (Platform.OS !== 'web') {
      Vibration.vibrate(tipo === 'coleta' ? [0, 90, 50, 140] : [0, 120, 70, 120]);
    }
  } catch {
    // ignora se aparelho bloquear vibração
  }

  // Som cristalino sintetizado via Web Audio API (zero arquivo externo, instantâneo)
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const notas =
      tipo === 'clique_link'
        ? [783.99, 987.77, 1174.66] // G5-B5-D6 (alegre para pontos recebidos)
        : tipo === 'coleta'
        ? [523.25, 659.25, 783.99] // C5-E5-G5
        : [659.25, 880.0]; // E5-A5 (sino obra próxima)
    notas.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.13);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.38);
    });
  } catch {
    // ignora se navegador bloquear áudio antes do primeiro toque
  }
}

export function getNotificationPermission(): PermStatus {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission as PermStatus;
  }
  return 'unsupported';
}

export async function requestNotificationPermission(): Promise<PermStatus> {
  unlockAudio();
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const res = await window.Notification.requestPermission();
      return res as PermStatus;
    } catch {
      return 'unsupported';
    }
  }
  return 'unsupported';
}

export function triggerLocalNotification(
  titulo: string,
  corpo: string,
  opcoes?: { notificacoesAtivas?: boolean; sonsAtivos?: boolean; tipoSom?: TipoSomAlerta }
) {
  const notifOn = opcoes?.notificacoesAtivas !== false;
  const somOn = opcoes?.sonsAtivos !== false;
  if (!notifOn) return;

  if (somOn) {
    playAlertSound(opcoes?.tipoSom || 'obra_proxima');
  }

  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification(titulo, { body: corpo });
    } catch {
      // Alguns navegadores móveis exigem Service Worker; banner in-app + som já cobrem o aviso
    }
  }
}
