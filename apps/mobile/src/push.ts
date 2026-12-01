import Constants from 'expo-constants';
import * as notifications from 'expo-notifications';
import { Platform } from 'react-native';

export async function registerExpoDevice(register: (endpoint: string) => Promise<void>) {
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync('practice', { name: 'Práctica', importance: notifications.AndroidImportance.DEFAULT });
  }
  const permission = await notifications.requestPermissionsAsync();
  if (!permission.granted) return 'Activa los avisos en los permisos del dispositivo.';
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? Constants.easConfig?.projectId;
  if (!projectId) return 'El envío de avisos móviles aún no está configurado.';
  const token = await notifications.getExpoPushTokenAsync({ projectId });
  await register(token.data);
  return '';
}
