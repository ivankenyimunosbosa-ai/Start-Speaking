# Voice benchmark — Gemini Live frente a OpenAI Realtime (entregable B)

**Estado: comparativa documental hecha (5-dic-2026). Prueba real PENDIENTE (Día 1).**
Nada de esta tabla sustituye a la medición. Las tarifas son las publicadas a la fecha y deben revisarse en la página oficial antes de comprometerse.

## Comparativa documental

| Criterio | Gemini 3.8 Live | OpenAI gpt-realtime-2.1-mini | OpenAI gpt-realtime-2.1 |
|---|---|---|---|
| Audio de entrada (por 1M de tokens) | 3,00 $ | 10,00 $ (caché 0,30 $) | 32,00 $ (caché 0,40 $) |
| Audio de salida (por 1M de tokens) | 12,00 $ | 20,00 $ | 64,00 $ |
| Tokens de audio | ~25/s (entrada y salida) | 10/s usuario · 20/s modelo | igual |
| Caché de contexto | **No** en Live API | Sí, automática | Sí |
| Contexto re-facturado en cada turno | Sí | Sí (la caché lo abarata) | Sí |
| Fin de turno | Detección automática de actividad | `server_vad` / **`semantic_vad`** (eagerness configurable) | igual |
| Credencial para el navegador | Ephemeral tokens (Preview) | Client secrets (`ek_…`) | igual |
| Transporte | WebSocket | WebRTC / WebSocket / SIP | igual |
| Sesiones largas | Compresión de contexto + reanudación (token válido 2 h) | Truncado por `retention_ratio` | igual |

Fuentes: [Gemini pricing (Vertex)](https://cloud.google.com/vertex-ai/generative-ai/pricing?authuser=5) · [Gemini Live best practices](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/live-api/best-practices) · [Gemini Live caching (foro oficial)](https://discuss.ai.google.dev/t/gemini-live-api-caching/174701) · [OpenAI anuncio realtime-2.1 con precios](https://community.openai.com/t/new-realtime-models-on-the-api-gpt-realtime-2-1-and-gpt-realtime-2-1-mini/1385896) · [OpenAI Realtime costs](https://developers.openai.com/api/docs/guides/realtime-costs/index.html) · [OpenAI VAD](https://developers.openai.com/api/docs/guides/realtime-vad.md).

**Lectura rápida**
- Por tarifa por token, Gemini parece 3–4 veces más barato. Pero **sin caché**, el contexto acumulado se paga entero en cada turno. Con caché, OpenAI mini puede salir **igual o más barato** en conversaciones largas. Solo la medición real lo decide.
- `semantic_vad` de OpenAI encaja directamente con el requisito de "no cortar en pausas". Hay que comprobar si Gemini lo iguala.
- **Alternativa justificada: pipeline en cascada** (STT → LLM de texto → TTS). Cuesta aproximadamente la mitad que el presupuesto (ver `COST_ANALYSIS.md`), pero los turnos, el barge-in y la naturalidad son más difíciles de conseguir. Es el **plan B** si ningún modelo nativo cabe en el presupuesto.

## Protocolo de prueba (Día 1, ~3 h)
Misma *system instruction* (persona de mentor + escenario: reunión con un proveedor de membranas de ósmosis inversa), mismo micrófono, 2 sesiones de unos 10 min por proveedor.

| # | Caso | Qué se mide | Peso |
|---|---|---|---|
| 1 | Frase incompleta con "eh…" de 3–4 s | ¿Espera? ¿Ayuda con sentido? | Crítico |
| 2 | Silencio largo (8 s) a mitad de idea | No interrumpe sin contexto | Crítico |
| 3 | Interrumpir al agente a mitad de frase | Se calla en menos de 300 ms; sin audio residual | Crítico |
| 4 | "Yesterday I have a meeting…" | Corrección breve y sigue | Muy alta |
| 5 | Vocabulario técnico (permeate, recovery rate, SDI, booster pump) | Entiende y responde correctamente | Alta |
| 6 | "Can you explain that in Spanish?" | Cambia y vuelve al inglés | Alta |
| 7 | Ruido de fondo (ventilador, oficina) | Falsos inicios de turno | Alta |
| 8 | Sesión de 20 min seguidos | Estabilidad, reconexión, deriva de la persona | Alta |
| 9 | Latencia fin de turno → primer audio | p50 / p95 | Alta |
| 10 | Tokens reales por turno (eventos de uso) | **€/hora real** | Crítico |

**Hoja de resultados:** una fila por caso y proveedor, con nota de 1–5, latencia, tokens y observaciones. La decisión se registra en `DECISIONS.md`.

**Necesario para empezar:** claves de API de Google AI Studio (de pago, nivel 1) y de OpenAI, con **límite de gasto configurado** (sugerencia: 20 € por proveedor). Las crea el fundador; Claude no contrata servicios.
