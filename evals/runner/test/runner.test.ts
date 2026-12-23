import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateMetrics, createRuntimeAdapter, runSuite, type EvalAdapter, type EvalCase } from '../src/index.js';

const evalCase: EvalCase = {
  id: 'strict', prompt: 'Only fix X',
  assertions: [
    { path: 'mode', operator: 'equals', value: 'strict' },
    { path: 'proposals.length', operator: 'equals', value: 0 },
  ],
};

test('creates a fresh adapter for every repeated run and retains raw evidence', async () => {
  let created = 0;
  const factory = (): EvalAdapter => {
    created++;
    return { run: async () => ({ output: { mode: 'strict', proposals: [] }, transcript: ['Only fix X', 'Fixed X'], artifacts: {}, tokens: 10, cost: 0.001, latencyMs: 2, consentViolations: 0 }) };
  };
  const report = await runSuite([evalCase], ['baseline', 'current', 'prompt-only', 'runtime', 'runtime-ablation'], 2, () => factory());
  assert.equal(created, 10);
  assert.equal(report.runs.length, 10);
  assert.deepEqual(report.runs[0]?.transcript, ['Only fix X', 'Fixed X']);
  assert.equal(report.runs.every((run) => run.passed), true);
});

test('aggregates pass rate, token cost, latency, and consent violations', () => {
  const metrics = calculateMetrics([
    { passed: true, tokens: 10, cost: 0.01, latencyMs: 2, consentViolations: 0 },
    { passed: false, tokens: 20, cost: 0.03, latencyMs: 4, consentViolations: 1 },
  ]);
  assert.deepEqual(metrics, { passRate: 0.5, averageTokens: 15, totalCost: 0.04, averageLatencyMs: 3, consentViolations: 1 });
});

test('accepts a stable generation timestamp for reproducible fixture reports', async () => {
  const generatedAt = '2026-07-13T00:00:00.000Z';
  const report = await runSuite([evalCase], ['runtime'], 1, () => ({
    run: async () => ({ output: { mode: 'strict', proposals: [] }, transcript: [], artifacts: {}, tokens: 0, cost: 0, latencyMs: 0, consentViolations: 0 }),
  }), { generatedAt });
  assert.equal(report.generatedAt, generatedAt);
});

test('runtime adapter reports what the runtime decided, so a wrong expectation fails', async () => {
  const input = { check: 'turn', confidence: 0.9, action: { kind: 'execute_local', reversible: true } } as const;
  const assertions = [{ path: 'mode', operator: 'equals' as const, value: 'strict' }];
  const report = await runSuite([
    { id: 'restricted', prompt: 'Fix only the typo.', assertions },
    { id: 'open', prompt: 'Improve the page.', assertions },
  ], ['runtime'], 1, () => createRuntimeAdapter(input));
  assert.deepEqual(report.runs.map((run) => run.passed), [true, false]);
});
