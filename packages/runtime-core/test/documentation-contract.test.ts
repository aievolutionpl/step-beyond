import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFile(path, 'utf8');

const expectedLifecycle = [
  'CONTEXT',
  'INTENT',
  'DECIDE',
  'BUILD',
  'INITIATIVE',
  'EXECUTE',
  'VERIFY',
  'DELIVER',
  'LEARN',
];

test('normative spec contains hybrid policy vocabulary', async () => {
  const spec = await read('SPEC.md');
  for (const term of ['AUTO_WITH_DISCLOSURE', 'partially_verified', 'unknown', 'IntentHypothesis']) {
    assert.match(spec, new RegExp(term), `SPEC.md must define ${term}`);
  }
});

test('derived skills declare the canonical lifecycle without redefining it', async () => {
  const spec = await read('SPEC.md');
  const lifecycleSection = spec.match(/## 2\. Turn lifecycle(?<body>[\s\S]*?)## 3\./u)?.groups?.body ?? '';
  const lifecycle = [...lifecycleSection.matchAll(/^\d+\. `([A-Z]+)`/gmu)].map((match) => match[1]);
  assert.deepEqual(lifecycle, expectedLifecycle);

  const declaration = lifecycle.join(' → ');
  const files = await Promise.all([
    read('skills/step-beyond/SKILL.md'),
    read('skills/step-beyond-chatgpt/SKILL.md'),
    read('skills/step-beyond-chatgpt/SKILL_PL.md'),
  ]);
  for (const content of files) assert.ok(content.includes(declaration));
});

test('portable instructions do not retain fixed 5/3/1 or STOP-bypass semantics', async () => {
  const [skill, core, chatgpt, chatgptCore] = await Promise.all([
    read('skills/step-beyond/SKILL.md'),
    read('skills/step-beyond/templates/core-injection.txt'),
    read('skills/step-beyond-chatgpt/SKILL.md'),
    read('skills/step-beyond-chatgpt/templates/chatgpt-core-instruction.txt'),
  ]);
  for (const content of [skill, core, chatgpt, chatgptCore]) {
    assert.doesNotMatch(content, /CEILING:\s*5 total/iu);
    assert.doesNotMatch(content, /PROPOSE stays|MUST NOT be suppressed by STOP/iu);
    assert.match(content, /strict scope/iu);
  }
  assert.ok(core.trim().split(/\s+/u).length < 350, 'core injection must stay below 350 words');
  assert.ok(skill.split(/\r?\n/u).length < 150, 'portable skill must stay below 150 lines');
});

test('README does not present targets or host matrices as verified results', async () => {
  const readme = await read('README.md');
  assert.doesNotMatch(readme, /eliminates 70[–-]90%/iu);
  assert.doesNotMatch(readme, /Verified targets:/iu);
  assert.match(readme, /runtime-backed/iu);
});

test('active guidance does not teach the legacy v3 pipeline or unsupported rates', async () => {
  const activeGuidancePaths = [
    'skills/step-beyond/references/onboarding.md',
    'skills/step-beyond/references/environment-scan.md',
    'skills/step-beyond/references/subagents.md',
    'skills/step-beyond/references/domains.md',
    'examples/README.md',
    'examples/chatgpt-agent-mode.md',
    'examples/codebase-onboarding.md',
    'examples/code-development.md',
    'examples/content-creation.md',
    'examples/image-generation.md',
    'examples/memory-learning.md',
    'examples/research-analysis.md',
    'examples/self-improvement-loop.md',
    'examples/web-development.md',
  ];
  const activeGuidance = await Promise.all(activeGuidancePaths.map(read));
  for (const content of activeGuidance) {
    assert.doesNotMatch(content, /RECALL\s*→\s*EXPAND\s*→\s*BUILD/iu);
    assert.doesNotMatch(content, /Good \(Step Beyond v3\)/iu);
    assert.doesNotMatch(content, /acceptance\s*[~≈]?\s*\d+%/iu);
    assert.doesNotMatch(content, /CEILING:\s*5 total|5 additions across ALL agents/iu);
  }
});

test('eval template exposes repetition coverage and cross-session memory evidence', async () => {
  const template = await read('evals/results/TEMPLATE.md');
  for (const term of ['Provider', 'Model / version', 'Date', 'N', 'Pass / N', 'NOT RUN']) {
    assert.match(template, new RegExp(term, 'iu'));
  }
  for (const caseId of ['A1', 'A6', 'B1', 'B3', 'C1', 'C4', 'D1', 'D3']) {
    assert.match(template, new RegExp(`\\| ${caseId} \\|`, 'u'));
  }

  const cases = await read('evals/cases.md');
  for (const term of ['Session A', 'Session B', 'persistence evidence', 'PASS:', 'FAIL:']) {
    assert.match(cases, new RegExp(term, 'iu'));
  }
});

test('adapter guidance assigns one owner to host-native capabilities', async () => {
  const adapters = await read('skills/step-beyond/references/adapters.md');
  for (const term of [
    'When the host already has memory, verification, or skills',
    'Claude Code',
    'Cursor',
    'one owner per record',
    'one verification record per material claim',
  ]) {
    assert.match(adapters, new RegExp(term, 'iu'));
  }
});

test('slop reference defines detection and repair per domain', async () => {
  const slop = await read('skills/step-beyond/references/slop.md');
  for (const domain of ['Text', 'Code', 'Web / Design', 'Image', 'Data / Chart']) {
    const section = slop.match(
      new RegExp(`## \\d+\\. ${domain}(?<body>[\\s\\S]*?)(?=\\n## \\d+\\.|$)`, 'u'),
    )?.groups?.body ?? '';
    assert.match(section, /\| Pattern \| Detect \| Repair \|/u, `${domain} needs an operational table`);
  }
});

test('README surfaces share version capabilities lifecycle and evidence limits', async () => {
  const files = await Promise.all(['README.md', 'README_PL.md', 'README_CHATGPT.md'].map(read));
  for (const content of files) {
    for (const term of [
      '4.0.0-alpha.3',
      'RECALL',
      'SCAN',
      'EXPAND',
      'POLISH',
      'EXTEND',
      'ANTICIPATE',
      'VERIFY',
      'SELF-IMPROVE',
      'prompt-only',
      'runtime-backed',
    ]) {
      assert.match(content, new RegExp(term, 'u'));
    }
    assert.match(
      content,
      /CONTEXT → INTENT → DECIDE → BUILD → INITIATIVE → EXECUTE → VERIFY → DELIVER → LEARN/u,
    );
    assert.match(content, /evals\/README\.md/u);
  }
  for (const content of files.slice(0, 2)) {
    assert.match(content, /https:\/\/www\.aievolutionpolska\.pl\//u);
    assert.match(content, /https:\/\/aievolutionlabs\.io\//u);
    assert.match(content, /Created with obsessive attention to detail by/u);
  }
});

test('release metadata uses one version across packages and skills', async () => {
  const expectedVersion = '4.0.0-alpha.3';
  const packagePaths = [
    'package.json',
    'packages/runtime-core/package.json',
    'packages/runtime-store/package.json',
    'packages/adapter-reference/package.json',
    'evals/runner/package.json',
  ];
  for (const path of packagePaths) {
    const manifest = JSON.parse(await read(path)) as { version?: string };
    assert.equal(manifest.version, expectedVersion, `${path} version drifted`);
  }
  const plugin = JSON.parse(await read('.claude-plugin/plugin.json')) as { version?: string };
  assert.equal(plugin.version, expectedVersion, 'plugin manifest version drifted');
  for (const path of [
    'skills/step-beyond/SKILL.md',
    'skills/step-beyond-chatgpt/SKILL.md',
    'skills/step-beyond-chatgpt/SKILL_PL.md',
  ]) {
    assert.match(await read(path), /^version: 4\.0\.0-alpha\.3$/mu);
  }
});

test('portable instructions carry the next-move ladder and prompt upgrade', async () => {
  const [spec, skill, core, anticipation, upgrade] = await Promise.all([
    read('SPEC.md'),
    read('skills/step-beyond/SKILL.md'),
    read('skills/step-beyond/templates/core-injection.txt'),
    read('skills/step-beyond/references/anticipation.md'),
    read('skills/step-beyond/references/prompt-upgrade.md'),
  ]);
  for (const rung of ['do_ahead', 'prepare', 'propose', 'hold']) {
    assert.match(spec, new RegExp(`\`${rung}\``, 'u'), `SPEC.md must define ${rung}`);
  }
  for (const content of [skill, core, anticipation]) {
    for (const rung of ['DO_AHEAD', 'PREPARE', 'PROPOSE']) assert.match(content, new RegExp(rung, 'u'));
    assert.match(content, /permission/iu);
  }
  for (const source of ['explicit', 'open_loop', 'trajectory', 'artifact_gap', 'session_arc', 'domain_prior']) {
    assert.match(spec, new RegExp(source, 'u'));
    assert.match(anticipation, new RegExp(source, 'u'));
  }
  for (const slot of ['Goal', 'Audience', 'Deliverable', 'Quality bar', 'Constraints', 'Done-state']) {
    assert.match(upgrade, new RegExp(`\\| ${slot} \\|`, 'u'));
  }
  assert.match(skill, /Step beyond:/u);
});

test('the portable skill is self-contained and every reference it names exists', async () => {
  const skill = await read('skills/step-beyond/SKILL.md');
  assert.doesNotMatch(skill, /\]\(\.\.\//u, 'skill must not link outside its own directory');
  const named = [...skill.matchAll(/`(references\/[a-z-]+\.md)`/gu)].map((match) => match[1]!);
  assert.ok(named.length >= 10);
  for (const path of new Set(named)) await read(`skills/step-beyond/${path}`);
});

test('host guide and installer cover Claude Code, Codex, and Hermes', async () => {
  const [hosts, installer, hook] = await Promise.all([
    read('skills/step-beyond/references/hosts.md'),
    read('scripts/install.sh'),
    read('hooks/hooks.json'),
  ]);
  for (const term of ['## Claude Code', '## Codex', '## Hermes', '.claude/skills', '.agents/skills', '.hermes/skills', 'AGENTS.md', 'SOUL.md']) {
    assert.ok(hosts.includes(term), `hosts.md must mention ${term}`);
  }
  for (const term of ['.claude/skills/step-beyond', '.agents/skills/step-beyond', '.hermes/skills/step-beyond', 'step-beyond:core:start']) {
    assert.ok(installer.includes(term), `installer must handle ${term}`);
  }
  const parsed = JSON.parse(hook) as { hooks: { SessionStart: unknown[] } };
  assert.equal(parsed.hooks.SessionStart.length, 1);
  assert.match(hook, /core-injection\.txt/u);
});

test('eval catalog and template cover the prediction series', async () => {
  const [cases, template] = await Promise.all([read('evals/cases.md'), read('evals/results/TEMPLATE.md')]);
  for (const id of ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']) {
    assert.match(cases, new RegExp(`### ${id} ·`, 'u'));
    assert.match(template, new RegExp(`\\| ${id} \\|`, 'u'));
  }
  assert.match(template, /prediction hit rate/iu);
});

test('README surfaces lead with the Step Beyond product promise and its boundary', async () => {
  // Each README words it differently, but all three must keep the promise, the
  // limit on extra work, and the disclosure of what was or was not checked.
  const surfaces = [
    {
      path: 'README.md',
      phrases: [
        '## Every task. One step further.',
        'It takes extra action when it is useful, within scope, and authorized',
        'what was checked and what remains uncertain',
      ],
    },
    {
      path: 'README_PL.md',
      phrases: [
        '## Każde zadanie. Jeden krok dalej.',
        'Działa dodatkowo wtedy, gdy ma to sens, mieści się w zakresie i jest dozwolone',
        'co sprawdził i czego jeszcze nie udało się potwierdzić',
      ],
    },
    {
      path: 'README_CHATGPT.md',
      phrases: [
        '## Every task. One step further.',
        'Extra work happens only when it is useful, safe, permitted, and verifiable.',
        'What evidence proves the result?',
      ],
    },
  ];
  for (const { path, phrases } of surfaces) {
    // Line wrapping is not part of the contract.
    const content = (await read(path)).replace(/\s+/gu, ' ');
    for (const phrase of phrases) assert.ok(content.includes(phrase), `${path} must say: ${phrase}`);
  }
});

test('active documentation does not bring back v3 concepts', async () => {
  // History stays as it was: the changelog, old eval runs, and design plans.
  const historical = /^(CHANGELOG\.md|docs\/superpowers\/|evals\/results\/|evals\/chatgpt\/(baseline|results)-)/u;
  const retired = [
    /\bL[123]\b/u,
    /Fresh-Eyes Protocol/iu,
    /Verify Loop/iu,
    /User Pattern File/iu,
    /self-notes/iu,
    /step-beyond\/patterns\.md/u,
    /\bEXTENDER\b/u,
    /v3\.0\.0/u,
  ];
  const files: string[] = [];
  for (const root of ['.', 'docs', 'evals', 'examples', 'skills']) {
    for (const entry of await readdir(root, { recursive: root !== '.', withFileTypes: true })) {
      const path = relative('.', join(entry.parentPath, entry.name)).replaceAll('\\', '/');
      if (entry.isFile() && /\.(md|txt|html|json)$/u.test(path) && !historical.test(path)) files.push(path);
    }
  }
  assert.ok(files.includes('docs/index.html') && files.includes('skills/step-beyond/references/onboarding.md'));
  for (const path of files) {
    const content = await read(path);
    for (const term of retired) assert.doesNotMatch(content, term, `${path} still uses ${term}`);
  }
});