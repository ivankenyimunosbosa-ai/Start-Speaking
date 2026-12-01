'use server';
import { cookies } from 'next/headers';
import { quizAnswer, quizStart, uuidSchema, type QuizView } from '@start/types';
const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';

async function post(path: string, data: unknown) {
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(api + '/quizzes' + path, { method: 'POST', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).catch(() => null);
}

export async function beginQuiz(input: unknown) {
  const parsed = quizStart.safeParse(input);
  if (!parsed.success) return { error: 'Elige un test válido.' };
  const response = await post('', parsed.data);
  if (response?.ok) return { quiz: await response.json() as QuizView };
  return { error: response?.status === 404
    ? 'Todavía no tienes términos para este test. Guarda un término de una noticia o termina una práctica.'
    : 'No se pudo preparar el test. Vuelve a intentarlo.' };
}

export async function answerQuiz(id: string, value: unknown) {
  const parsed = quizAnswer.safeParse(value);
  if (!uuidSchema.safeParse(id).success || !parsed.success) return null;
  const response = await post('/' + id + '/answer', parsed.data);
  return response?.ok ? await response.json() as QuizView : null;
}

export async function quizAudio(id: string, questionId: string) {
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(questionId).success) return null;
  const response = await post('/' + id + '/listen/' + questionId, {});
  return response?.ok ? await response.json() as { contentType: string; audio: string } : null;
}
