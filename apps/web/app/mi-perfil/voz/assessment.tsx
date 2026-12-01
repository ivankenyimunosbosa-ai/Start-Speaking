'use client';
import { useEffect, useRef, useState } from 'react';
import { estimateVoice } from './actions';

export function VoiceAssessment() {
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'recording' | 'checking'>('idle');
  const [status, setStatus] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const canceled = useRef(false);

  useEffect(() => () => {
    canceled.current = true;
    if (timer.current !== null) window.clearTimeout(timer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function begin() {
    if (!consent || state !== 'idle') return;
    setStatus('');
    canceled.current = false;
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream.current);
      recorder.current = media;
      const clips: Blob[] = [];
      media.ondataavailable = ({ data }) => { if (data.size) clips.push(data); };
      media.onstop = () => {
        stream.current?.getTracks().forEach((track) => track.stop());
        if (timer.current !== null) window.clearTimeout(timer.current);
        if (canceled.current) return;
        const form = new FormData();
        const suffix = media.mimeType.includes('ogg') ? 'ogg' : media.mimeType.includes('mp4') ? 'mp4' : 'webm';
        form.set('audio', new Blob(clips, { type: media.mimeType }), 'assessment.' + suffix);
        form.set('consent', 'true');
        setState('checking');
        void estimateVoice(form).then((result) => {
          setStatus(result ? 'Nivel estimado: ' + result.level + '.' : 'No se pudo estimar el nivel con la grabación.');
        }).catch(() => setStatus('No se pudo estimar el nivel con la grabación.')).finally(() => setState('idle'));
      };
      media.start();
      setState('recording');
      timer.current = window.setTimeout(() => { if (media.state === 'recording') media.stop(); }, 30_000);
    } catch { setStatus('No se pudo acceder al micrófono.'); setState('idle'); }
  }

  return <details>
    <summary>Prueba de voz opcional · 30 segundos</summary>
    <p>Describe en inglés tu trabajo y un proyecto reciente.</p>
    <label className="check"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)}
      disabled={state !== 'idle'} /> Acepto que se procese mi voz para estimar mi nivel.</label>
    {state === 'recording'
      ? <button type="button" onClick={() => recorder.current?.stop()}>Terminar grabación</button>
      : <button type="button" disabled={!consent || state === 'checking'} onClick={() => { void begin(); }}>Grabar prueba</button>}
    {state === 'checking' && <p role="status">Estimando el nivel…</p>}
    {status && <p role="status">{status}</p>}
  </details>;
}
