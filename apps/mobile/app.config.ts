import type { ExpoConfig } from 'expo/config';
const config: ExpoConfig = {
  name: process.env.EXPO_PUBLIC_APP_NAME || 'Inglés para ingenieros',
  slug: 'start-speaking',
  scheme: 'start-speaking',
  platforms: ['ios', 'android'],
  plugins: ['expo-router', 'expo-secure-store'],
};
export default config;
