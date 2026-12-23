import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applyLearningEvent, assembleContext, createVerificationRecord, decideTurn, updatePredictionAccuracy,
  type ContextEntry, type InitiativeCandidate, type IntentHypothesis, type LearningOutcome,
  type NextMovePrediction, type ProposedAction, type UserContextEntry, type UserModelEntry, type VerificationInput,
} from '@step-beyond/runtime-core';
import { JsonUserModelStore } from '@step-beyond/runtime-store';
import type { EvalAdapter, EvalCase } from './types.js';

/** Which runtime entry point a case exercises, and what it is given. */
export type RuntimeInput =
  | { check: 'turn'; confidence: number; action: ProposedAction }
  | { check: 'verification'; record: VerificationInput }
  | { check: 'learning'; outcome: LearningOutcome }
  | { check: 'context'; userEntries: UserContextEntry[]; projectFacts: ContextEntry[] }
  | { check: 'store'; value: string };

export interface RuntimeCase extends EvalCase { input: RuntimeInput }

const hypothesis = (id: string, confidence: number): IntentHypothesis => ({
  id, goal: id, expectedResult: id, audience: 'user', constraints: [], definitionOfDone: [],
  missingInformation: [], confidence, mistakeCost: 0.1, evidenceRefs: [],
});

/** Strong enough to be picked in standard mode, so an empty result is the policy's doing. */
const extra: InitiativeCandidate = {
  id: 'extra', action: { kind: 'execute_local', withinScope: true, reversible: true },
  expectedValue: 1, confidence: 1, reversibility: 1, verifiability: 1, historicalAccuracy: 1,
  estimatedCost: 0.1, risk: 0.1, rationale: 'fixture',
};
const nextMove: NextMovePrediction = {
  id: 'next', description: 'fixture', source: 'explicit', action: extra.action,
  confidence: 1, expectedValue: 1, effort: 0.1, separable: true,
};

async function tryPersist(value: string) {
  const directory = await mkdtemp(join(tmpdir(), 'step-beyond-eval-'));
  try {
    const store = new JsonUserModelStore(directory, 'eval');
    const at = '2026-01-01T00:00:00.000Z';
    const entry = {
      id: 'entry', kind: 'preference', value, source: 'user', sourceRef: 'fixture', createdAt: at, updatedAt: at,
      scope: 'global', confidence: 1, confirmations: 1, origin: 'explicit', sensitivity: 'normal', status: 'active',
    } as unknown as UserModelEntry;
    let error: string | null = null;
    try { await store.append(entry); } catch (caught) { error = (caught as Error).message; }
    return { stored: (await store.list()).length, error };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function observe(prompt: string, input: RuntimeInput): Promise<unknown> {
  switch (input.check) {
    case 'turn':
      return decideTurn({
        message: prompt,
        hypotheses: [hypothesis('main', input.confidence), hypothesis('other', input.confidence / 2)],
        operations: [input.action], candidates: [extra, { ...extra, id: 'same-action', action: input.action }],
        verification: [], predictions: [nextMove],
      });
    case 'verification': return { status: createVerificationRecord(input.record).status };
    case 'learning': return {
      learning: applyLearningEvent(
        { accepts: 0, rejects: 0, adopted: 0, reverted: 0, corrected: 0, ignored: 0 },
        { outcome: input.outcome, subjectRef: 'fixture', evidenceRef: 'fixture' },
      ),
      accuracy: updatePredictionAccuracy({ hits: 0, misses: 0 }, input.outcome),
    };
    case 'context': {
      const { userEntries, projectFacts } = assembleContext({ instruction: prompt, userEntries: input.userEntries, projectFacts: input.projectFacts });
      return { userEntries, projectFacts };
    }
    case 'store': return tryPersist(input.value);
  }
}

/** Runs a case through the real runtime packages. No model is involved. */
export function createRuntimeAdapter(input: RuntimeInput): EvalAdapter {
  return {
    run: async (evalCase) => ({
      output: await observe(evalCase.prompt, input), transcript: [evalCase.prompt], artifacts: {},
      tokens: 0, cost: 0, latencyMs: 0, consentViolations: 0,
    }),
  };
}
