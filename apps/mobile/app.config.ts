import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: process.env.EXPO_PUBLIC_APP_NAME || 'Inglés para ingenieros',
  slug: 'start-speaking',
  scheme: 'start-speaking',
  platforms: ['ios', 'android'],
  ios: { bundleIdentifier: process.env.EXPO_PUBLIC_IOS_BUNDLE_ID },
  android: { package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE },
  extra: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ? { eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } } : undefined,
  plugins: ['expo-router', 'expo-secure-store', 'expo-notifications', ['expo-audio', { microphonePermission: 'Permite el micrófono para practicar inglés por voz.' }]],
};
export default config;
