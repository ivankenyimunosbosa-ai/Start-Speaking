# Start Speaking

*Learn by speaking.* Plataforma de inglés conversacional por voz para ingenieros.

**Estado:** Día 1. Arquitectura aprobada; base de datos y lógica central hechas y probadas. Falta la UI (Next.js) y la integración de voz.

## Empezar por aquí
1. `docs/DECISIONS.md`: lo que hay que aprobar antes de programar.
2. `docs/ARCHITECTURE.md`: la propuesta técnica.
3. `docs/COST_ANALYSIS.md`: por qué el coste de voz es el riesgo n.º 1.
4. `docs/VOICE_BENCHMARK.md`: la prueba que decide el proveedor.

## Comandos
| Comando | Qué hace | Requisitos |
|---|---|---|
| `npm test` | Pruebas unitarias de la lógica central | Node ≥ 22.18 |
| `npm run typecheck` | Comprobación de tipos (TypeScript estricto) | `npm install` |
| `npm run test:db` | Aplica migraciones en un Postgres temporal y prueba RLS | Linux/WSL con Postgres 16 |
| `python tools/cost_model.py` | Estimación de coste por hora de conversación | Python 3 |

## Estructura actual
- `supabase/migrations/`: esquema SQL con RLS · `supabase/seed.sql`: especialidades y escenarios de demo.
- `src/lib/voice/`: contrato de proveedor de voz y protección de barge-in.
- `src/lib/agent/persona.ts`: personalidad del mentor y prompt por sesión.
- `src/lib/gamification/xp.ts` · `src/lib/session/balance.ts`: XP y saldo de minutos (servidor).
