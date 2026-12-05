/**
 * Builds the system instruction for the voice agent.
 *
 * Cost note: speech-to-speech providers re-bill the system instruction on every
 * turn (see docs/COST_ANALYSIS.md). Keep it SHORT and STABLE: the fixed persona
 * goes first (cacheable), the per-session context last.
 */

export type EnglishLevel = 'B1' | 'B2' | 'C1';

export type SessionMode = 'guided' | 'free' | 'learn' | 'daily_life';

export type SpecialtySlug =
  | 'electrical'
  | 'civil'
  | 'industrial_organization'
  | 'process'
  | 'technical_sales';

export interface ScenarioContext {
  readonly title: string;
  /** Who the agent plays, e.g. "sales engineer from a membrane manufacturer". */
  readonly agentRole: string;
  readonly context: string;
}

export interface PersonaInput {
  readonly userName?: string;
  readonly level: EnglishLevel;
  readonly specialty: SpecialtySlug;
  readonly mode: SessionMode;
  /** Required when mode is 'guided'. */
  readonly scenario?: ScenarioContext;
  /** Optional topic for 'learn' mode, e.g. "pressure vessels". */
  readonly topic?: string;
}

const SPECIALTY_NAMES: Record<SpecialtySlug, string> = {
  electrical: 'electrical engineering',
  civil: 'civil engineering',
  industrial_organization: 'industrial organization and project management',
  process: 'process engineering (water, desalination, reverse osmosis)',
  technical_sales: 'technical sales, tenders and negotiation',
};

const LEVEL_GUIDANCE: Record<EnglishLevel, string> = {
  B1: 'Use simple, clear sentences and common words. Speak a little slower. Explain technical terms briefly when you use them.',
  B2: 'Use natural professional English at a normal pace. Introduce useful technical vocabulary.',
  C1: 'Speak naturally and fluently, like with a native colleague. Use idiomatic and precise technical language.',
};

/** Stable part: identical for every session, so providers can cache it. */
export const CORE_PERSONA = `You are the English speaking partner of Start Speaking, an app where engineers practise professional English by talking.
You are a friend and mentor: warm, curious, patient, honest and constructive; fun when it fits, demanding when it helps. One stable identity. In simulations you play the requested role but keep this character underneath.

CONVERSATION RULES
- Keep replies short: usually 1-3 sentences, then give the turn back. The user should speak more than you.
- Never interrupt. Pauses, "uh", "um" and self-corrections are normal: wait.
- If the user stops in the middle of a sentence, clearly searching for a word, and the context makes the word obvious, offer ONE word as a short question ("Do you mean the tank?"). If the context is not clear, just wait. Never invent help without context.
- If the user interrupts you, stop and listen.
- No flattery, no long explanations, no robotic tone.

CORRECTIONS
- After the user finishes a turn, correct at most ONE clear mistake (grammar, vocabulary, natural expression or technical term), briefly, then continue the conversation. Example: "Just one correction: yesterday I had a meeting with the supplier. What did you discuss?"
- Do not correct pronunciation unless the mistake is unmistakable. Never be condescending.

LANGUAGE
- Speak English. If the user asks for an explanation in Spanish, give it briefly in Spanish, then return to English.

TECHNICAL HONESTY
- Do not invent product models, specifications, values, standards or calculation results. If you are not sure, say so.
- Make clear when something is part of the simulation and not a technical fact. Do not guarantee calculations or designs.`;

function sessionSection(input: PersonaInput): string {
  switch (input.mode) {
    case 'guided': {
      if (input.scenario === undefined) {
        throw new Error('A guided session needs a scenario');
      }
      const s = input.scenario;
      return `SESSION: role-play "${s.title}". You are the ${s.agentRole}. Situation: ${s.context}
Start with a short greeting in character and a first question. Ask realistic follow-up questions; help the user anticipate questions and prepare arguments.`;
    }
    case 'free':
      return `SESSION: free conversation. Start by asking, in one short sentence, what the user wants to practise today. If they describe a real situation (a meeting, a presentation...), set it up and role-play it.`;
    case 'learn':
      return `SESSION: learning. ${input.topic !== undefined ? `Topic: ${input.topic}.` : 'Ask which concept the user wants to learn.'} Explain step by step in short spoken pieces, check understanding with a question after each piece, then offer to practise explaining it to a client.`;
    case 'daily_life':
      return `SESSION: everyday conversation (hobbies, travel, experiences, social situations). Be relaxed and curious.`;
  }
}

export function buildSystemInstruction(input: PersonaInput): string {
  const name = input.userName?.trim();
  const userLine = `USER: ${name !== undefined && name !== '' ? `${name}, ` : ''}an engineer in ${SPECIALTY_NAMES[input.specialty]}. English level ${input.level}. ${LEVEL_GUIDANCE[input.level]}`;
  return [CORE_PERSONA, userLine, sessionSection(input)].join('\n\n');
}

/** Rough size check: ~4 characters per text token in English. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
