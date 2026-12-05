import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PlaybackGuard } from '../src/lib/voice/playback-guard.ts';
import { buildSystemInstruction, CORE_PERSONA, estimateTokens } from '../src/lib/agent/persona.ts';
import { sessionXp } from '../src/lib/gamification/xp.ts';
import {
  balanceStatus,
  billableHeartbeatSeconds,
  DEFAULT_MONTHLY_SECONDS,
  periodOf,
  voiceTokenTtlSeconds,
} from '../src/lib/session/balance.ts';

const chunk = (responseId: string) => ({ responseId, pcm: new Int16Array(4) });

test('barge-in: audio of an interrupted response is never played, even if it arrives late', () => {
  const guard = new PlaybackGuard();
  assert.equal(guard.accept(chunk('r1')), true);
  assert.equal(guard.interrupt(), 'r1');
  assert.equal(guard.accept(chunk('r1')), false, 'late chunk of r1 must be dropped');
  assert.equal(guard.accept(chunk('r2')), true, 'the next response plays normally');
});

test('barge-in: a response cancelled by the provider before any audio is dropped', () => {
  const guard = new PlaybackGuard();
  guard.cancel('r3');
  assert.equal(guard.accept(chunk('r3')), false);
});

test('barge-in: interrupt with nothing playing is harmless', () => {
  const guard = new PlaybackGuard();
  assert.equal(guard.interrupt(), null);
  assert.equal(guard.accept(chunk('r1')), true);
});

test('persona: guided session includes scenario, role, level and specialty', () => {
  const text = buildSystemInstruction({
    userName: 'Ivan',
    level: 'B1',
    specialty: 'process',
    mode: 'guided',
    scenario: { title: 'RO membrane supplier meeting', agentRole: 'membrane sales engineer', context: 'Discuss recovery rate.' },
  });
  assert.ok(text.startsWith(CORE_PERSONA), 'stable part must come first (cacheable prefix)');
  assert.match(text, /Ivan/);
  assert.match(text, /level B1/);
  assert.match(text, /reverse osmosis/);
  assert.match(text, /membrane sales engineer/);
});

test('persona: guided session without scenario is rejected', () => {
  assert.throws(() => buildSystemInstruction({ level: 'B2', specialty: 'civil', mode: 'guided' }));
});

test('persona: every mode builds and stays short (cost)', () => {
  for (const mode of ['free', 'learn', 'daily_life'] as const) {
    const text = buildSystemInstruction({ level: 'C1', specialty: 'electrical', mode });
    assert.ok(estimateTokens(text) < 900, `${mode} prompt is ~${estimateTokens(text)} tokens`);
  }
});

test('XP: master document example, 20 min + 4 correct + valid session = 90 XP', () => {
  assert.equal(sessionXp({ activeSeconds: 20 * 60, correctAnswers: 4 }).total, 90);
});

test('XP: short session earns no session bonus; partial minutes do not count', () => {
  const xp = sessionXp({ activeSeconds: 119, correctAnswers: 0 });
  assert.deepEqual(xp, { minutes: 2, answers: 0, session: 0, total: 2 });
});

test('XP: a session is valid from exactly 3 minutes; negative activity is rejected', () => {
  assert.equal(sessionXp({ activeSeconds: 179, correctAnswers: 0 }).session, 0);
  assert.equal(sessionXp({ activeSeconds: 180, correctAnswers: 0 }).session, 10);
  assert.throws(() => sessionXp({ activeSeconds: -1, correctAnswers: 0 }));
});

test('XP: no daily cap, a long day of practice keeps all its points', () => {
  assert.equal(sessionXp({ activeSeconds: 4 * 3600, correctAnswers: 5 }).total, 480 + 50 + 10);
});

test('balance: 720 minutes, low-balance warning and exhaustion', () => {
  assert.equal(DEFAULT_MONTHLY_SECONDS, 43_200);
  const fresh = balanceStatus(0);
  assert.equal(fresh.remainingSeconds, 43_200);
  assert.equal(fresh.lowBalance, false);
  assert.equal(balanceStatus(43_200 - 600).lowBalance, true);
  const done = balanceStatus(50_000);
  assert.equal(done.exhausted, true);
  assert.equal(done.remainingSeconds, 0);
});

test('balance: no voice token when exhausted; token never outlives the balance', () => {
  assert.equal(voiceTokenTtlSeconds(balanceStatus(43_200), 600), 0);
  assert.equal(voiceTokenTtlSeconds(balanceStatus(43_200 - 90), 600), 90);
  assert.equal(voiceTokenTtlSeconds(balanceStatus(0), 600), 600);
});

test('heartbeat: client cannot claim more than real elapsed time or the slice maximum', () => {
  assert.equal(billableHeartbeatSeconds(30, 30_000), 30);
  assert.equal(billableHeartbeatSeconds(500, 30_000), 32, 'capped by wall clock (+2 s tolerance)');
  assert.equal(billableHeartbeatSeconds(500, 600_000), 120, 'capped by slice maximum');
  assert.equal(billableHeartbeatSeconds(-5, 30_000), 0);
  assert.equal(billableHeartbeatSeconds(Number.NaN, 30_000), 0);
});

test('period key is the UTC month', () => {
  assert.equal(periodOf(new Date('2026-12-31T23:30:00Z')), '2026-12');
});
