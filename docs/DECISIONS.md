# Decisions — Start Speaking (entregable J)

Formato: **ID · decisión · estado · fecha · justificación**. Estados: ✅ Aprobada · 🟡 Propuesta (pendiente del fundador) · 🔬 Pendiente de prueba.

## Para aprobar ANTES de programar

| ID | Decisión propuesta | Estado | Por qué / alternativa |
|---|---|---|---|
| D1 | **Monolito modular Next.js + TypeScript en Vercel + Supabase** (Auth, Postgres, RLS, pgvector) | 🟡 | Menos piezas y gratis en el prototipo. Alternativa: backend aparte (Node/Fastify en Railway/Fly), solo si hiciera falta un servidor de audio |
| D2 | **Audio directo navegador ↔ proveedor con token efímero**; nuestro servidor no toca el audio | 🟡 | Vercel no sostiene WebSockets largos; menos latencia y coste. Contra: menos control del flujo de audio (aceptable en el MVP) |
| D3 | **Ejecutar el benchmark del Día 1 entre Gemini 3.8 Live y OpenAI realtime-2.1-mini** antes de escribir la app; la cascada STT+LLM+TTS queda como plan B | 🟡 | El coste real depende de la re-facturación del contexto y no se puede saber sin medir |
| D4 | **Presupuestar 15 € por uso MEDIO** y tratar 720 min como **límite** del plan, no como consumo esperado | 🟡 (comercial) | Con 720 min reales, solo OpenAI mini con memoria corta cabe, y justo (`COST_ANALYSIS.md`) |
| D5 | **No persistir transcripciones ni audio**; guardar solo resumen y test | 🟡 | Privacidad y RGPD; el historial básico no las necesita |
| D6 | **Alcance de 16 h** = P0 + login, saldo, resumen, test e historial; XP y RAG solo si se llega a 32 h | 🟡 | `ROADMAP.md` |

## Aprobadas
*(ninguna todavía)*

## Abiertas (más adelante)
- Proveedor y modelo de voz definitivo (depende de D3) · 🔬
- Configuración de VAD / *eagerness* · 🔬
- Motor de búsqueda externa y noticias (P2)
- Fuentes de la biblioteca y sus derechos de uso
- Puntuación y periodicidad de ligas
- Identidad visual (colores, tipografía, logo)
- Precios, planes, prueba gratuita y estrategia de validación comercial

## Registro
- 2026-12-05 · Creada la propuesta de arquitectura v0.1 (Claude).
