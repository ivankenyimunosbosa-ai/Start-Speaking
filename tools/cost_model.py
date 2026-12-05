"""
Start Speaking - voice cost model (v0.1, 2026-12-05)

Estimates the provider cost of one hour of conversation for three
architectures. It is a planning tool, NOT a measurement: every number
below must be replaced by real usage data from the Day-1 benchmark.

Run:  python tools/cost_model.py

Key billing facts (see docs/COST_ANALYSIS.md for sources):
- Speech-to-speech providers re-bill the WHOLE session context on every
  turn, not only the new audio. Cost therefore grows with the number of
  turns and the size of the context window, not just with minutes.
- Gemini Live: audio ~25 tokens/s (input and output); no context caching.
- OpenAI Realtime: user audio 1 token/100 ms (10 tok/s), model audio
  1 token/50 ms (20 tok/s); automatic prompt caching for the stable prefix.
"""

from dataclasses import dataclass

USD_PER_EUR = 1.15  # ASSUMPTION - check the current exchange rate
BUDGET_EUR_PER_HOUR = 1.25  # from the master document (15 EUR / 12 h)


@dataclass
class Conversation:
    """Shape of one hour of practice. Adjust after the benchmark."""
    minutes: float = 60
    user_speech_s_per_turn: float = 12   # how long the learner speaks
    agent_speech_s_per_turn: float = 8   # short replies + correction
    gap_s_per_turn: float = 4            # thinking, pauses, latency
    system_prompt_text_tokens: int = 2500  # persona + level + scenario

    @property
    def turns(self) -> int:
        turn_s = self.user_speech_s_per_turn + self.agent_speech_s_per_turn + self.gap_s_per_turn
        return int(self.minutes * 60 / turn_s)


def gemini_live(c: Conversation, window_tokens: int) -> float:
    """Gemini 3.8 Live, paid tier. Prices per 1M tokens, USD.
    window_tokens = average audio history kept by context compression."""
    audio_in, audio_out, text_in = 3.00, 12.00, 0.75
    tps = 25
    cost = 0.0
    history = 0
    for _ in range(c.turns):
        new_user = c.user_speech_s_per_turn * tps
        history = min(history + new_user, window_tokens)
        cost += history * audio_in / 1e6                       # re-billed context
        cost += c.system_prompt_text_tokens * text_in / 1e6    # re-billed prompt
        agent = c.agent_speech_s_per_turn * tps
        cost += agent * audio_out / 1e6
        history = min(history + agent, window_tokens)
    return cost


def openai_realtime(c: Conversation, window_tokens: int, mini: bool = True) -> float:
    """gpt-realtime-2.1(-mini). Cached prefix billed at the cached rate."""
    if mini:
        audio_in, audio_cached, audio_out, text_in, text_cached = 10.00, 0.30, 20.00, 0.60, 0.06
    else:
        audio_in, audio_cached, audio_out, text_in, text_cached = 32.00, 0.40, 64.00, 4.00, 0.40
    cost = 0.0
    history = 0
    for _ in range(c.turns):
        new_user = c.user_speech_s_per_turn * 10
        prev_agent = c.agent_speech_s_per_turn * 20
        fresh = new_user + prev_agent                    # not yet cached
        cached = max(history - prev_agent, 0)
        cost += fresh * audio_in / 1e6 + cached * audio_cached / 1e6
        cost += c.system_prompt_text_tokens * text_cached / 1e6
        cost += prev_agent * audio_out / 1e6
        history = min(history + fresh, window_tokens)
        # truncation busts part of the cache; approximated as no extra cost here
    return cost


def cascaded(c: Conversation, context_text_tokens: int = 6000) -> float:
    """STT + text LLM + TTS pipeline.
    STT:  gpt-4o-mini-transcribe 0.003 USD/min (official pricing page).
    LLM:  Gemini 3.8 Flash 0.75/3.75 per 1M until 2026-12-31,
          1.50/7.50 from 2027-01-01 -> uses 2027 price, 90 % cache hits at 10 %.
    TTS:  Gemini Flash-Lite TTS ~6 USD per 1M audio tokens (25 tok/s) - TO VERIFY.
    """
    stt = c.turns * c.user_speech_s_per_turn / 60 * 0.003
    llm_in_price, llm_out_price = 1.50, 7.50
    effective_in = llm_in_price * (0.1 + 0.9 * 0.1)
    reply_tokens = 60
    llm = c.turns * (context_text_tokens * effective_in + reply_tokens * llm_out_price) / 1e6
    tts = c.turns * c.agent_speech_s_per_turn * 25 * 6.00 / 1e6
    return stt + llm + tts


def eur(usd: float) -> float:
    return usd / USD_PER_EUR


if __name__ == "__main__":
    conv = Conversation()
    print(f"Hypothesis: {conv.turns} turns/hour "
          f"(user {conv.user_speech_s_per_turn}s, agent {conv.agent_speech_s_per_turn}s, gap {conv.gap_s_per_turn}s)")
    print(f"Budget: {BUDGET_EUR_PER_HOUR:.2f} EUR/hour  (1 EUR = {USD_PER_EUR} USD, assumption)\n")
    rows = [
        ("Gemini 3.8 Live, window 4k tokens", gemini_live(conv, 4_000)),
        ("Gemini 3.8 Live, window 8k tokens", gemini_live(conv, 8_000)),
        ("Gemini 3.8 Live, window 32k tokens", gemini_live(conv, 32_000)),
        ("OpenAI realtime-2.1-mini, window 8k", openai_realtime(conv, 8_000)),
        ("OpenAI realtime-2.1-mini, window 32k", openai_realtime(conv, 32_000)),
        ("OpenAI realtime-2.1 (full), window 32k", openai_realtime(conv, 32_000, mini=False)),
        ("Cascaded STT + Flash + TTS", cascaded(conv)),
    ]
    print(f"{'Architecture':42} {'USD/h':>7} {'EUR/h':>7} {'EUR/720min':>11}  vs budget")
    for name, usd in rows:
        e = eur(usd)
        flag = "OK" if e <= BUDGET_EUR_PER_HOUR else "OVER"
        print(f"{name:42} {usd:7.2f} {e:7.2f} {e*12:11.2f}  {flag}")
