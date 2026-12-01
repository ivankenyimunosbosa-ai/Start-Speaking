'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { privateFeedback, type ConversationTurn, type PrivateFeedback, type SessionStart, type VoiceLanguage } from '@start/types';

type ActiveSession = { id: string; topic: string; minutes: number };
type Saved = { id: string; topic: string };
type Result = { id: string; topic: string; turns: ConversationTurn[]; feedback: PrivateFeedback | null };
type AudioReply = { contentType: string; audio: string };
type EventDetail = { type?: string; transcript?: string; delta?: string };
type Ongoing = { mic?: MediaStream; peer?: RTCPeerConnection; events?: RTCDataChannel; recorder?: MediaRecorder };

const sample = { ENGINEER: 'Give an update in a project meeting', EVERYDAY: 'Talk about plans for the weekend' };
const voiceFailure = 'No se pudo completar la práctica por voz. Comprueba el micrófono o prueba la grabación por turnos.';

async function api<T>(path = '', body?: FormData | object): Promise<T> {
  const response = await fetch('/voice-api' + path, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Voice request failed');
  return response.json() as Promise<T>;
}

function stopPeer(current: Ongoing) {
  current.events?.close();
  current.peer?.close();
  delete current.events;
  delete current.peer;
}

function stopAll(current: Ongoing) {
  stopPeer(current);
  current.mic?.getTracks().forEach((track) => track.stop());
  if (current.recorder && current.recorder.state !== 'inactive') current.recorder.stop();
  delete current.mic;
}

export function VoicePractice({ topic, origin }: { topic?: string; origin: SessionStart['origin'] }) {
  const [mode, setMode] = useState<SessionStart['mode']>('ENGINEER');
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [session, setSession] = useState<ActiveSession>();
  const [summary, setSummary] = useState<Result>();
  const [history, setHistory] = useState<Saved[]>([]);
  const [connection, setConnection] = useState<'realtime' | 'turns'>('turns');
  const [language, setLanguage] = useState<VoiceLanguage>('en');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [recording, setRecording] = useState(false);
  const [partial, setPartial] = useState('');
  const [seconds, setSeconds] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  const media = useRef<Ongoing>({});
  const realtimeTurns = useRef<ConversationTurn[]>([]);
  const currentLanguage = useRef<VoiceLanguage>('en');
  const endTime = useRef(0);
  const end = useRef<() => void>(() => {});
  const stopped = useRef(false);
  const autoEnd = useRef(false);

  useEffect(() => {
    void api<Saved[]>().then(setHistory).catch(() => {});
    const activeMedia = media.current;
    return () => { stopped.current = true; stopAll(activeMedia); };
  }, []);

  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endTime.current - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) end.current();
    }, 750);
    return () => window.clearInterval(id);
  }, [session]);

  useEffect(() => {
    currentLanguage.current = language;
  }, [language]);

  function play(reply: AudioReply) {
    if (!audio.current) return;
    audio.current.srcObject = null;
    audio.current.src = 'data:' + reply.contentType + ';base64,' + reply.audio;
    void audio.current.play().catch(() => {});
  }

  function send(event: object) {
    if (media.current.events?.readyState === 'open') media.current.events.send(JSON.stringify(event));
  }

  async function connect(active: ActiveSession) {
    const current = media.current;
    const key = await api<{ secret: string }>('/' + active.id + '/connect', {});
    const peer = new RTCPeerConnection();
    current.peer = peer;
    const connected = new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Connection timed out')), 10_000);
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'connected') { window.clearTimeout(timeout); resolve(); }
        if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) {
          window.clearTimeout(timeout);
          reject(new Error('Connection lost'));
          if (current.peer === peer && !stopped.current) {
            stopPeer(current); setConnection('turns');
          }
        }
      };
    });
    // The rejection is also handled by the caller after SDP negotiation.
    void connected.catch(() => {});
    current.mic?.getAudioTracks().forEach((track) => peer.addTrack(track, current.mic as MediaStream));
    peer.ontrack = (event) => {
      if (audio.current) {
        audio.current.srcObject = event.streams[0];
        void audio.current.play().catch(() => {});
      }
    };
    const events = peer.createDataChannel('oai-events');
    current.events = events;
    events.onopen = () => send({ type: 'response.create' });
    events.onmessage = ({ data }) => {
      let event: EventDetail;
      try { event = JSON.parse(String(data)) as EventDetail; }
      catch { return; }
      if (event.type === 'response.output_audio_transcript.delta') {
        setPartial((text) => (text + (event.delta ?? '')).slice(-2000));
      }
      const user = event.type === 'conversation.item.input_audio_transcription.completed';
      if ((user || event.type === 'response.output_audio_transcript.done') && event.transcript?.trim()) {
        const text = event.transcript.trim().slice(0, 1500);
        const turn: ConversationTurn = { role: user ? 'user' : 'assistant', text,
          language: /[¿¡]|cómo se dice|en español|no entiendo/i.test(text) ? 'es' : currentLanguage.current };
        realtimeTurns.current = [...realtimeTurns.current, { ...turn, text: turn.text.slice(0, 900) }].slice(-40);
        setTurns((previous) => [...previous, turn]);
        if (!user) setPartial('');
      }
    };

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    const answer = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key.secret, 'Content-Type': 'application/sdp' },
      body: offer.sdp, signal: AbortSignal.timeout(15_000),
    });
    if (!answer.ok) throw new Error('Invalid SDP answer');
    await peer.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
    await connected;
  }

  async function start(form: FormData) {
    setBusy(true);
    setError('');
    stopped.current = false;
    autoEnd.current = false;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      media.current.mic = mic;
      const active = await api<ActiveSession>('', {
        mode, topic: String(form.get('topic')), minutes: Number(form.get('minutes')),
        consent: form.has('consent'), origin,
      });
      realtimeTurns.current = [];
      setTurns([]);
      setSummary(undefined);
      setSession(active);
      setPaused(false);
      if (audio.current) audio.current.muted = false;
      setLanguage('en');
      setSeconds(active.minutes * 60);
      endTime.current = Date.now() + active.minutes * 60_000;
      if (form.get('connection') === 'turns') { setConnection('turns'); return; }
      try {
        await connect(active);
        setConnection('realtime');
      } catch {
        stopPeer(media.current);
        setConnection('turns');
        setError('La conexión en directo no está disponible. Puedes grabar por turnos.');
      }
    } catch { stopAll(media.current); setError(voiceFailure); }
    finally { setBusy(false); }
  }

  function record() {
    const current = media.current;
    if (!session || !current.mic || paused || busy) return;
    if (current.recorder?.state === 'recording') { current.recorder.stop(); return; }
    try {
      const recorder = new MediaRecorder(current.mic);
      current.recorder = recorder;
      const parts: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
      recorder.onstop = () => {
        setRecording(false);
        if (stopped.current) return;
        const body = new FormData();
        body.set('language', currentLanguage.current);
        const extension = recorder.mimeType.includes('ogg') ? 'ogg' : recorder.mimeType.includes('mp4') ? 'mp4' : 'webm';
        body.set('audio', new Blob(parts, { type: recorder.mimeType }), 'reply.' + extension);
        setBusy(true);
        setError('');
        void api<{ turns: ConversationTurn[] } & AudioReply>('/' + session.id + '/turn', body).then((reply) => {
          setTurns((previous) => [...previous, ...reply.turns]);
          play(reply);
        }).catch(() => setError(voiceFailure)).finally(() => setBusy(false));
      };
      recorder.start();
      setRecording(true);
      window.setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, 20_000);
    } catch { setError(voiceFailure); }
  }

  function changeLanguage() {
    const next = language === 'en' ? 'es' : 'en';
    setLanguage(next);
    if (connection === 'realtime') send({ type: 'response.create', response: {
      instructions: next === 'es' ? 'Ask what they need translated in Spanish and briefly help.' : 'Return to the English practice.',
    } });
  }

  async function finish() {
    if (!session || busy) return;
    stopped.current = true;
    stopAll(media.current);
    audio.current?.pause();
    setBusy(true);
    setError('');
    try {
      const result = await api<Result>('/' + session.id + '/finish', { realtimeTurns: realtimeTurns.current });
      setSummary(result);
      setSession(undefined);
      void api<Saved[]>().then(setHistory).catch(() => {});
    } catch { setError('No se pudo preparar el resumen. Pulsa Terminar para reintentarlo.'); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    end.current = () => {
      if (!busy && !autoEnd.current) { autoEnd.current = true; void finish(); }
    };
  });

  async function repeat() {
    if (!session) return;
    if (connection === 'realtime') {
      send({ type: 'response.create', response: { instructions: 'Repeat your previous reply more slowly in short phrases.' } });
      return;
    }
    await api<AudioReply>('/' + session.id + '/repeat', {}).then(play).catch(() => setError('Todavía no hay una respuesta para repetir.'));
  }

  const feedback = privateFeedback.safeParse(summary?.feedback);
  return <main>
    <p><Link href="/app">Volver a Inicio</Link></p>
    <h1>Hablar en inglés</h1>
    {error && <p role="alert">{error}</p>}
    <audio ref={audio} controls aria-label="Audio de la práctica" hidden={!session} />
    {!session && !summary && <form action={start}>
      <label>Modo<select value={mode} onChange={(event) => setMode(event.target.value === 'EVERYDAY' ? 'EVERYDAY' : 'ENGINEER')}>
        <option value="ENGINEER">Modo Ingeniero</option><option value="EVERYDAY">Modo Cotidiano</option>
      </select></label>
      <label>Tema<input key={mode} name="topic" defaultValue={topic || sample[mode]} required minLength={2} maxLength={140} /></label>
      <label>Duración<select name="minutes">{[5, 10, 15, 20].map((value) => <option value={value} key={value}>{value} minutos</option>)}</select></label>
      <label>Conexión<select name="connection"><option value="realtime">Voz en directo</option><option value="turns">Grabación por turnos</option></select></label>
      <label className="check"><input type="checkbox" name="consent" required /> Acepto que se procese mi voz para la práctica y sus correcciones.</label>
      <button disabled={busy}>Empezar práctica</button>
    </form>}
    {session && <section>
      <h2>{session.topic}</h2>
      <p>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} · {connection === 'realtime' ? 'Voz en directo' : 'Por turnos'}</p>
      <nav aria-label="Controles de la conversación">
        {connection === 'turns' && <button disabled={busy || paused || stopped.current} onClick={record}>{recording ? 'Enviar respuesta' : 'Grabar respuesta'}</button>}
        <button disabled={busy || recording || stopped.current} onClick={() => {
          const next = !paused;
          media.current.mic?.getAudioTracks().forEach((track) => { track.enabled = !next; });
          if (audio.current) audio.current.muted = next;
          setPaused(next);
        }}>{paused ? 'Reanudar' : 'Pausar'}</button>
        <button disabled={busy || stopped.current} onClick={changeLanguage}>{language === 'en' ? 'Pedir ayuda en español' : 'Volver al inglés'}</button>
        <button disabled={busy || stopped.current} onClick={() => { void repeat(); }}>Repetir más despacio</button>
        <button disabled={busy} onClick={() => { void finish(); }}>Terminar</button>
      </nav>
      <h2>Transcripción</h2>
      <div aria-live="polite">{turns.map((turn, index) => <p key={index}><strong>{turn.role === 'user' ? 'Tú' : 'Tutor'}</strong> · {turn.text}</p>)}</div>
      {partial && <p>{partial}</p>}
    </section>}
    {summary && <section>
      <h2>Resumen de la práctica</h2><p>{summary.topic}</p>
      {feedback.success && <>
        {!!feedback.data.corrections.length && <><h3>Correcciones</h3><ul>{feedback.data.corrections.map((item, index) =>
          <li key={index}>{item.original} → {item.better}. {item.explanation}</li>)}</ul></>}
        {!!feedback.data.improvedPhrases.length && <><h3>Frases mejoradas</h3><ul>{feedback.data.improvedPhrases.map((item, index) => <li key={index}>{item}</li>)}</ul></>}
        {!!feedback.data.pronunciation.length && <><h3>Pronunciación</h3><ul>{feedback.data.pronunciation.map((item, index) => <li key={index}>{item}</li>)}</ul></>}
        {!!feedback.data.terms.length && <><h3>Términos nuevos</h3><ul>{feedback.data.terms.map((item, index) =>
          <li key={index}>{item.word} · {item.translation}</li>)}</ul></>}
        <p>Siguiente tema sugerido · {feedback.data.nextTopic}</p>
      </>}
      {!!summary.turns.length && <details><summary>Transcripción</summary>{summary.turns.map((item, index) =>
        <p key={index}>{item.role === 'user' ? 'Tú' : 'Tutor'} · {item.text}</p>)}</details>}
      {!!feedback.data?.terms.length && <p><Link href={'/test?sesion=' + summary.id}>Practicar los términos de la sesión</Link></p>}
      <button onClick={() => setSummary(undefined)}>Volver a Hablar</button>
    </section>}
    {!session && !summary && !!history.length && <section><h2>Historial</h2><ul>{history.map((item) =>
      <li key={item.id}><button onClick={() => {
        void api<Result>('/' + item.id).then(setSummary).catch(() => setError('No se pudo abrir la práctica.'));
      }}>{item.topic}</button></li>)}</ul></section>}
  </main>;
}
