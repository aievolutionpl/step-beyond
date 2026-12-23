import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createRuntimeAdapter, runSuite, type RuntimeCase } from './index.js';

const inputPath = resolve('evals/cases/runtime/policy.json');
const outputPath = resolve('evals/results/runtime-smoke.json');
const cases = JSON.parse(await readFile(inputPath, 'utf8')) as RuntimeCase[];
// The baseline and prompt-only arms need a live model, so they are absent here
// instead of being filled with recorded answers.
const { generatedAt: _omitted, ...report } = await runSuite(cases, ['runtime'], 1, (_arm, evalCase) =>
  createRuntimeAdapter((evalCase as RuntimeCase).input));
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify({ ...report, methodology: 'deterministic checks of runtime-core and runtime-store; no model was run and no comparison arm exists' }, null, 2)}\n`, 'utf8');
const failed = report.runs.filter((run) => !run.passed);
for (const run of failed) console.error(`FAIL ${run.caseId}: ${run.failures.join('; ')}`);
console.log(`runtime eval: ${report.runs.length - failed.length}/${report.runs.length} cases passed; report=${outputPath}`);
if (failed.length > 0) process.exitCode = 1;
