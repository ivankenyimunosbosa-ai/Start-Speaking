# Cost analysis — Start Speaking (entregable F)

**Estado: ESTIMACIÓN (v0.1, 5-dic-2026), no medición.** Reproducible con `python tools/cost_model.py`.
Objetivo: ≤ 15 €/usuario/mes para 720 min, es decir, **≤ 1,25 €/h** de conversación.

## Hallazgo principal (hecho verificado)
Los dos proveedores de voz nativa **vuelven a facturar todo el contexto de la sesión en cada turno**, no solo el audio nuevo:
- Gemini Live factura en cada turno todos los tokens de contexto, incluidos el historial y la instrucción de sistema ([best practices](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/live-api/best-practices)), y la Live API **no admite caché de contexto** ([foro oficial](https://discuss.ai.google.dev/t/gemini-live-api-caching/174701)).
- OpenAI Realtime también reenvía la conversación como entrada, pero aplica una [caché de prompt automática](https://developers.openai.com/api/docs/guides/realtime-costs/index.html) que abarata mucho el prefijo repetido.

➡️ El coste depende del **número de turnos × tamaño del contexto**, no de los minutos. Las cifras "por minuto" que publican los proveedores **no** sirven para presupuestar conversaciones largas.

## Estimación por hora (hipótesis: 150 turnos/h; usuario 12 s, agente 8 s, pausa 4 s por turno)

| Arquitectura | €/h | €/mes (720 min) | Presupuesto |
|---|---:|---:|---|
| Gemini 3.8 Live, ventana de 4k tokens (~2,5 min de memoria) | 2,08 | 25,0 | ❌ |
| Gemini 3.8 Live, ventana de 8k | 3,52 | 42,3 | ❌ |
| Gemini 3.8 Live, ventana de 32k | 10,42 | 125,0 | ❌ |
| OpenAI realtime-2.1-mini, ventana de 8k | 1,08 | 12,9 | ✅ justo |
| OpenAI realtime-2.1-mini, ventana de 32k | 1,57 | 18,8 | ❌ |
| OpenAI realtime-2.1 (completo), 32k | 3,65 | 43,9 | ❌ |
| Cascada: STT + Gemini Flash + TTS | 0,52 | 6,2 | ✅ |

Supuestos: 1 € = 1,15 $ (por verificar). Precios del Gemini Flash de texto **a partir del 1-ene-2027**: [pasa de 0,75/3,75 $ a 1,50/7,50 $ por 1M de tokens](https://cloud.google.com/vertex-ai/generative-ai/pricing?authuser=5). STT: `gpt-4o-mini-transcribe` a [0,003 $/min](https://developers.openai.com/api/docs/pricing?eventId=21). El precio de TTS (Flash-Lite TTS, ~6 $/1M) **no está verificado en la fuente oficial**.

### Qué está más incierto
1. Si Gemini factura el historial de audio a tarifa de audio (supuesto pesimista) o si la compresión lo reduce más. **Es lo que más mueve el resultado.**
2. Turnos reales por hora (un B1 hace turnos más largos y espaciados, y por tanto más baratos).
3. Tokens de "razonamiento" que se facturan como salida.

## Conclusiones para decidir
1. **Con voz nativa, 15 €/mes por 720 min solo cabe con OpenAI mini y memoria corta**, y todavía sin margen. Es un riesgo de negocio de primer orden.
2. **El dato que falta es el uso real.** Si el usuario medio practica 4–5 h/mes (y no 12), el coste medio cae a la mitad o menos. Propuesta: presupuestar por **uso medio** y mantener 720 min como **límite**, no como consumo esperado. Esta decisión es comercial, del fundador.
3. Palancas técnicas, de mayor a menor impacto:
   - Ventana de contexto corta y un **resumen textual** de la conversación inyectado en lugar del audio antiguo.
   - *System instruction* corta y estable (cacheable).
   - Pausa real: cerrar o detener el envío de audio.
   - Resumen y test generados **solo bajo demanda**, con un modelo de texto barato.
   - Cascada (plan B) si la voz nativa no cabe.

## Actualización 2026-12-05
- El prompt del mentor ya escrito (`src/lib/agent/persona.ts`) ocupa **unos 570 tokens** por sesión guiada, no los 2.500 supuestos en el modelo. El coste del prompt re-facturado baja, pero el factor dominante sigue siendo el historial de audio.

## Costes fijos (MVP, a validar)
| Servicio | Plan MVP | Nota |
|---|---|---|
| Vercel | Gratis (Hobby) para el prototipo | Hobby es para uso no comercial: Pro al lanzar |
| Supabase | Gratis para el prototipo | Los proyectos gratuitos se pausan por inactividad: Pro al lanzar |
| GitHub | Gratis | — |
| Dominio | ~10–15 €/año | Opcional |

Las tarifas de los planes de pago de Vercel y Supabase **no se han verificado hoy**. Se añadirán con su fuente antes de la fase comercial.

## Escenarios (por completar con datos del benchmark)
| Escenario | Uso medio/mes | Arquitectura | €/usuario/mes |
|---|---|---|---|
| Optimista | 4 h | OpenAI mini, 8k | ~4,3 |
| Normal | 6 h | OpenAI mini, 8k | ~6,5 |
| Conservador | 12 h (límite) | OpenAI mini, 32k | ~18,8 |
