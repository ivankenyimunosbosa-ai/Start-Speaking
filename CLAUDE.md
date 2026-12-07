# CLAUDE.md — Start Speaking

Voice-first web app to practise professional English for engineers. MVP in 4 days.
Founder speaks Spanish: talk to him in Spanish. Code, names, commits and UI in English.
Full working rules: `docs/WORKING_RULES.md`. Product context: `docs/PROJECT_CONTEXT.md`.

## Verify every change (report the command AND its output, never just "done")
| Command | Checks |
|---|---|
| `npm run typecheck` | TypeScript strict |
| `npm test` | Unit tests (`node:test`, Node ≥ 22.18) |
| `npm run test:db` | Migrations + RLS on a throw-away Postgres 16 |
| `python3 tools/cost_model.py` | Voice cost per hour vs 1.25 €/h budget |

## Decisions already taken (details: `docs/DECISIONS.md`)
- D1 Next.js + TypeScript monolith on Vercel + Supabase (Auth, Postgres, RLS, pgvector).
- D2 Browser ↔ voice provider directly with short-lived tokens; our server never relays audio.
- D3 Benchmark Gemini Live vs OpenAI realtime-mini before choosing; cascade STT+LLM+TTS is plan B.
- D4 15 €/user/month is budgeted on AVERAGE use; 720 min/month is the plan LIMIT.
- D5 No audio or transcripts stored; only summary and quiz.
- D6 16 h scope = voice + persona + guided/free + login + balance + summary + quiz + history.
- D7 Valid session from 3 min (+10 XP). D8 No daily XP cap.

## Hard rules
- Secrets only in server env vars; never in the browser or git. No spending or sign-ups without the founder's OK.
- Minutes, XP, quiz grading: server-side only. Browser role can only READ its own rows.
- Voice providers behind `src/lib/voice/types.ts` (`VoiceProvider`). Keep the agent prompt short: it is re-billed every turn.
- Do not invent prices or capabilities: cite the official source.

## Lessons (things already corrected once)
- `node --test` on Node 22 needs a file glob (`"tests/**/*.test.ts"`), not a folder.
- XP per transaction can reach 1 440 (720 min × 2): DB ceiling is 1 500.
- Imports use `.ts` extensions (`allowImportingTsExtensions`), so Node can run tests without a build.
