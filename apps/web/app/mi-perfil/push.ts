'use client';

import { pushSettings, registerDevice } from '../engagement';

function bytes(base64: string) {
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=').replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

export async function enableWebPush() {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'Este navegador no admite avisos web.';
  }
  if (await Notification.requestPermission() !== 'granted') return 'Activa los avisos en los permisos del navegador.';
  const settings = await pushSettings();
  if (!settings?.publicKey) return 'El envío de avisos web aún no está configurado.';
  await navigator.serviceWorker.register('/sw.js');
  const service = await navigator.serviceWorker.ready;
  const current = await service.pushManager.getSubscription();
  const subscription = current ?? await service.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(settings.publicKey) });
  const data = subscription.toJSON();
  const registered = await registerDevice({ provider: 'WEB', endpoint: subscription.endpoint, keys: data.keys });
  return registered ? '' : 'No se pudo registrar este navegador para recibir avisos.';
}
