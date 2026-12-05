# Decisions — Start Speaking (entregable J)

Formato: **ID · decisión · estado · fecha · justificación**. Estados: ✅ Aprobada · 🟡 Propuesta (pendiente del fundador) · 🔬 Pendiente de prueba.

## Decisiones de arranque (aprobadas por el fundador el 2026-12-05)

| ID | Decisión propuesta | Estado | Por qué / alternativa |
|---|---|---|---|
| D1 | **Monolito modular Next.js + TypeScript en Vercel + Supabase** (Auth, Postgres, RLS, pgvector) | ✅ 2026-12-05 | Menos piezas y gratis en el prototipo. Alternativa: backend aparte (Node/Fastify en Railway/Fly), solo si hiciera falta un servidor de audio |
| D2 | **Audio directo navegador ↔ proveedor con token efímero**; nuestro servidor no toca el audio | ✅ 2026-12-05 | Vercel no sostiene WebSockets largos; menos latencia y coste. Contra: menos control del flujo de audio (aceptable en el MVP) |
| D3 | **Ejecutar el benchmark del Día 1 entre Gemini 3.8 Live y OpenAI realtime-2.1-mini** antes de escribir la app; la cascada STT+LLM+TTS queda como plan B | ✅ 2026-12-05 | El coste real depende de la re-facturación del contexto y no se puede saber sin medir |
| D4 | **Presupuestar 15 € por uso MEDIO** y tratar 720 min como **límite** del plan, no como consumo esperado | ✅ 2026-12-05 | Con 720 min reales, solo OpenAI mini con memoria corta cabe, y justo (`COST_ANALYSIS.md`) |
| D5 | **No persistir transcripciones ni audio**; guardar solo resumen y test | ✅ 2026-12-05 | Privacidad y RGPD; el historial básico no las necesita |
| D6 | **Alcance de 16 h** = P0 + login, saldo, resumen, test e historial; XP y RAG solo si se llega a 32 h | ✅ 2026-12-05 | `ROADMAP.md` |

## Gamificación (aprobadas por el fundador el 2026-12-05)

| ID | Decisión | Estado | Nota |
|---|---|---|---|
| D7 | Una sesión es **válida** (+10 XP) a partir de **3 min** de conversación activa | ✅ 2026-12-05 | — |
| D8 | **Sin límite diario de XP** | ✅ 2026-12-05 | Siguen protegiendo los puntos: el límite de 720 min/mes, el tiempo medido en servidor y la regla de "una actividad, una puntuación". Máximo por minutos: 1.440 XP/mes |

## Abiertas (más adelante)
- Proveedor y modelo de voz definitivo (depende de D3) · 🔬
- Configuración de VAD / *eagerness* · 🔬
- Motor de búsqueda externa y noticias (P2)
- Fuentes de la biblioteca y sus derechos de uso
- Periodicidad de ligas (semanal propuesta)
- Identidad visual (colores, tipografía, logo)
- Precios, planes, prueba gratuita y estrategia de validación comercial

## Registro
- 2026-12-05 · Creada la propuesta de arquitectura v0.1 (Claude).
- 2026-12-05 · El fundador aprueba D1–D6. Las cuentas de Supabase/Vercel y las claves de API se aplazan: se avanza primero en BD, lógica central y persona, que no dependen del proveedor.
- 2026-12-05 · El fundador aprueba D7 (sesión válida desde 3 min) y D8 (sin límite diario de XP).
