/** Hostile reports and file names must not be able to emit workflow commands. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ACTION = fileURLToPath(new URL('../index.cjs', import.meta.url));
const GOOD = JSON.stringify({ type: 'bug', message: 'm' });

function run(name, content, glob = 'reports/*') {
  const dir = mkdtempSync(join(tmpdir(), 'bugbottle-escape-'));
  try {
    mkdirSync(join(dir, 'reports'));
    writeFileSync(join(dir, 'reports', name), content);
    const env = { ...process.env, 'INPUT_REPORTS-GLOB': glob };
    delete env.GITHUB_OUTPUT;
    delete env.GITHUB_STEP_SUMMARY;
    const result = spawnSync(process.execPath, [ACTION], { cwd: dir, env, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.stderr, '');
    // The runner treats \r, \n and \r\n as line ends.
    return { code: result.status, lines: result.stdout.split(/\r\n|\r|\n/).filter(Boolean) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const SUMMARY_INVALID = 'bugbottle: 0 valid, 1 invalid of 1 report(s)';
const SUMMARY_VALID = 'bugbottle: 1 valid, 0 invalid of 1 report(s)';

for (const [label, eol, escaped] of [['\\n', '\n', '%0A'], ['\\r', '\r', '%0D'], ['\\r\\n', '\r\n', '%0D%0A']]) {
  test(`report content with ${label} stays inside its own error command`, () => {
    const { code, lines } = run('h.json', `x${eol}::warning::INJ${eol}`);
    assert.equal(code, 1);
    assert.equal(lines.length, 2, lines.join('\n'));
    assert.ok(lines[0].startsWith('::error file=reports/h.json,line=1::reports/h.json: unreadable or oversized ('), lines[0]);
    assert.ok(lines[0].includes(`x${escaped}::warning::INJ${escaped}`), lines[0]);
    assert.equal(lines[1], SUMMARY_INVALID);
  });
}

test('percent signs are escaped first, so encoded newlines stay literal', () => {
  const { lines } = run('h.json', 'x%0A::warning::INJ');
  assert.ok(lines[0].includes('x%250A::warning::INJ'), lines[0]);
  assert.equal(lines.length, 2);
});

test('hostile file name is escaped when the report is invalid', () => {
  const { code, lines } = run('a\r\n::warning::INJ%', '{}');
  assert.equal(code, 1);
  assert.deepEqual(lines, [
    '::error file=reports/a%0D%0A%3A%3Awarning%3A%3AINJ%25,line=1::reports/a%0D%0A::warning::INJ%25: '
      + 'type must be one of bug, idea, other; message missing or too long',
    SUMMARY_INVALID,
  ]);
});

test('hostile file name is escaped when the report is valid', () => {
  assert.deepEqual(run('a\n::warning::INJ', GOOD).lines, ['ok: reports/a%0A::warning::INJ', SUMMARY_VALID]);
  assert.deepEqual(run('##[warning]INJ', GOOD).lines, ['ok: reports/##%5Bwarning]INJ', SUMMARY_VALID]);
});

test('hostile glob is escaped in the no-match error', () => {
  assert.deepEqual(run('a.json', GOOD, 'x\n::warning::INJ').lines, [
    "::error::no report files matched 'x%0A::warning::INJ'",
  ]);
});
