import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

// On Windows `bash` may be WSL, which ignores this HOME and would touch the real one.
const skip = process.platform === 'win32' ? 'needs a native POSIX shell' : false;
const START = '<!-- step-beyond:core:start -->';
const END = '<!-- step-beyond:core:end -->';

async function withHome(content: string | null, body: (run: () => ReturnType<typeof spawnSync>, file: string, dir: string) => Promise<void>) {
  const home = await mkdtemp(join(tmpdir(), 'step-beyond-install-'));
  try {
    const dir = join(home, '.claude');
    const file = join(dir, 'CLAUDE.md');
    await mkdir(dir);
    if (content !== null) await writeFile(file, content);
    const run = () => spawnSync('bash', ['scripts/install.sh', '--host', 'claude', '--always-on'], {
      env: { ...process.env, HOME: home }, encoding: 'utf8',
    });
    await body(run, file, dir);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

test('installer creates the block and a second run changes nothing', { skip }, async () => {
  await withHome(null, async (run, file, dir) => {
    assert.equal(run().status, 0);
    const first = await readFile(file, 'utf8');
    assert.ok(first.startsWith(START) && first.trimEnd().endsWith(END));
    assert.equal(run().status, 0);
    assert.equal(await readFile(file, 'utf8'), first);
    assert.ok(!(await readdir(dir)).includes('CLAUDE.md.step-beyond.bak'));
  });
});

test('installer replaces an old block, keeps user content, and leaves a backup', { skip }, async () => {
  const original = `# Mine\nbefore\n\n${START}\nold text\n${END}\nafter\n`;
  await withHome(original, async (run, file) => {
    assert.equal(run().status, 0);
    const updated = await readFile(file, 'utf8');
    assert.ok(updated.includes('before') && updated.includes('after'));
    assert.ok(!updated.includes('old text'));
    assert.equal(updated.split(START).length, 2);
    assert.equal(await readFile(`${file}.step-beyond.bak`, 'utf8'), original);
  });
});

for (const [name, content] of [
  ['end', `before\n${START}\nold text\nmy own rules\n`],
  ['start', `before\n${END}\nmy own rules\n`],
] as const) {
  test(`installer leaves the file untouched when the ${name} marker is missing`, { skip }, async () => {
    // `end` missing used to delete everything below the start marker.
    await withHome(content, async (run, file) => {
      const result = run();
      assert.equal(result.status, 1);
      assert.match(String(result.stderr), /SKIPPED/u);
      assert.equal(await readFile(file, 'utf8'), content);
    });
  });
}
