'use client';
import { useEffect, useRef, useState } from 'react';
import type { QuizStart, QuizView } from '@start/types';
import { answerQuiz, beginQuiz, quizAudio } from './actions';

export function VocabularyQuiz({ options }: { options: QuizStart }) {
  const [quiz, setQuiz] = useState<QuizView>();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [audioSrc, setAudioSrc] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  const question = quiz?.questions[index];

  useEffect(() => { if (audioSrc) void audio.current?.play().catch(() => {}); }, [audioSrc]);

  async function start() {
    setError(''); setBusy(true);
    try {
      const result = await beginQuiz(options);
      if (!result.quiz) { setError(result.error ?? 'No se pudo empezar el test.'); return; }
      const firstPending = result.quiz.questions.findIndex((item) => !item.answer);
      setIndex(Math.max(0, firstPending));
      setResults(result.quiz.completed);
      setQuiz(result.quiz);
    } catch { setError('No se pudo empezar el test.'); }
    finally { setBusy(false); }
  }

  async function answer(option: number) {
    if (!quiz || !question || busy || question.answer) return;
    setError(''); setBusy(true);
    try {
      const result = await answerQuiz(quiz.id, { questionId: question.id, option });
      if (result) setQuiz(result);
      else setError('No se pudo guardar la respuesta.');
    } catch { setError('No se pudo guardar la respuesta.'); }
    finally { setBusy(false); }
  }

  async function listen() {
    if (!quiz || !question) return;
    const result = await quizAudio(quiz.id, question.id).catch(() => null);
    if (!result) { setError('El audio no está disponible.'); return; }
    setAudioSrc('data:' + result.contentType + ';base64,' + result.audio);
  }

  if (!quiz || !question) return <section>
    <p>{options.context === 'DAILY' ? 'Repasa los términos pendientes de tus prácticas y noticias.' : 'Practica el vocabulario de esta actividad.'}</p>
    <button disabled={busy} onClick={() => { void start(); }}>Empezar test</button>
    {error && <p role="alert">{error}</p>}
  </section>;

  if (results) return <section><h2>Resultado</h2>
    <p>{quiz.correct} de {quiz.questions.length} respuestas correctas</p>
    {quiz.areas.map((area) => <p key={area.area}>{area.area === 'TECHNICAL' ? 'Inglés técnico' : 'Inglés cotidiano'} · {area.correct}/{area.total}</p>)}
    {quiz.review.length ? <><h3>Términos que vuelven a repaso</h3><ul>{quiz.review.map((word) => <li key={word}>{word}</li>)}</ul></>
      : <p>Has acertado todos los términos de este test.</p>}
  </section>;

  return <section>
    <p>Pregunta {index + 1} de {quiz.questions.length}</p>
    <progress max={quiz.questions.length} value={index + 1} aria-label="Progreso del test" />
    <h2>{question.prompt}</h2>
    {question.kind === 'LISTEN' && <><button onClick={() => { void listen(); }}>Escuchar palabra</button>
      {audioSrc && <audio ref={audio} src={audioSrc} controls aria-label="Palabra en audio" />}</>}
    <fieldset><legend>Elige una opción</legend>
      {question.options.map((value, option) => <p key={value}><button disabled={busy || !!question.answer}
        onClick={() => { void answer(option); }}>{value}</button></p>)}
    </fieldset>
    {question.answer && <div role="status">
      <p>{question.answer.correct ? 'Correcto.' : 'Incorrecto. La respuesta es «' + question.options[question.answer.right] + '».'}</p>
      <p>{question.answer.explanation}</p>
    </div>}
    {error && <p role="alert">{error}</p>}
    {question.answer && <button onClick={() => {
      setAudioSrc(''); setError('');
      const next = quiz.questions.findIndex((item) => !item.answer);
      if (next === -1) setResults(true);
      else setIndex(next);
    }}>{quiz.completed ? 'Ver resultado' : 'Siguiente pregunta'}</button>}
  </section>;
}
