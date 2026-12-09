import { Platform } from 'react-native';
import Constants, { AppOwnership } from 'expo-constants';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/config/firebase';

export type PushRegistrationResult = 'enabled' | 'denied' | 'unsupported';

export async function registerPushNotifications(uid: string): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web' || Constants.appOwnership === AppOwnership.Expo) return 'unsupported';
  if (!db) throw new Error('Firebase não está configurado.');

  let Notifications: typeof import('expo-notifications');
  try {
    Notifications = await import('expo-notifications');
  } catch {
    return 'unsupported';
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('general', {
      name: 'Atualizações do Carro de Bolso',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180, 100, 180],
      lightColor: '#B9F3CE',
    });
  }

  const permission = await Notifications.getPermissionsAsync();
  const finalPermission = permission.granted
    ? permission
    : await Notifications.requestPermissionsAsync();
  if (!finalPermission.granted) return 'denied';

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('O projeto EAS não está configurado para push.');

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await setDoc(doc(db, 'users', uid, 'pushTokens', token), {
    token,
    platform: Platform.OS,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return 'enabled';
}
