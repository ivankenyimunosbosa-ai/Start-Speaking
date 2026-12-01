import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: process.env.EXPO_PUBLIC_APP_NAME || 'Inglés para ingenieros',
  slug: 'start-speaking',
  scheme: 'start-speaking',
  platforms: ['ios', 'android'],
  plugins: ['expo-router', 'expo-secure-store', 'expo-notifications', ['expo-audio', { microphonePermission: 'Permite el micrófono para practicar inglés por voz.' }]],
};
export default config;
