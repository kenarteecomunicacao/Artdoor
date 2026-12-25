import { Platform } from 'react-native';

export type PermStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationPermission(): PermStatus {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
    return window.Notification.permission as PermStatus;
  }
  return 'unsupported';
}

export async function requestNotificationPermission(): Promise<PermStatus> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
    const res = await window.Notification.requestPermission();
    return res as PermStatus;
  }
  return 'unsupported';
}

export function triggerLocalNotification(titulo: string, corpo: string) {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification(titulo, { body: corpo });
    } catch {
      // Alguns navegadores móveis exigem Service Worker; o banner in-app já cobre o aviso
    }
  }
}
