/** Annotations, the job summary and boolean inputs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ACTION = fileURLToPath(new URL('../index.cjs', import.meta.url));
const GOOD = JSON.stringify({ type: 'bug', message: 'm' });

function run(files, requireScreenshot = '') {
  const dir = mkdtempSync(join(tmpdir(), 'bugbottle-reporting-'));
  try {
    mkdirSync(join(dir, 'reports'));
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, 'reports', name), content);
    const summaryFile = join(dir, 'summary.md');
    const env = {
      ...process.env,
      'INPUT_REPORTS-GLOB': 'reports/*',
      'INPUT_REQUIRE-SCREENSHOT': requireScreenshot,
      GITHUB_STEP_SUMMARY: summaryFile,
    };
    delete env.GITHUB_OUTPUT;
    const result = spawnSync(process.execPath, [ACTION], { cwd: dir, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.stderr, '');
    return {
      code: result.status,
      errors: result.stdout.split('\n').filter((line) => line.startsWith('::error')),
      summary: existsSync(summaryFile) ? readFileSync(summaryFile, 'utf8') : '',
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const [label, content, line] of [
  ['a trailing comma', '{\n"type": "bug",\n}', 3],
  ['a truncated file', '{\n"type": "bug",\n"message":\n', 3],
  ['text after the report', `${GOOD}\nx`, 2],
]) {
  test(`${label} is annotated on line ${line}`, () => {
    const { errors } = run({ 'a.json': content });
    assert.equal(errors.length, 1);
    assert.ok(errors[0].startsWith(`::error file=reports/a.json,line=${line}::reports/a.json: `), errors[0]);
  });
}

test('a line number quoted from the report is not used; line 1 is the fallback', () => {
  const { errors } = run({ 'a.json': 'x (line 9 column 9)' });
  assert.ok(errors[0].startsWith('::error file=reports/a.json,line=1::'), errors[0]);
});

test('a report with several problems gets one annotation', () => {
  assert.deepEqual(run({ 'a.json': '{}', 'b.json': GOOD }).errors, [
    '::error file=reports/a.json,line=1::reports/a.json: type must be one of bug, idea, other; message missing or too long',
  ]);
});

test('a comma or colon in a file name cannot add annotation properties', () => {
  const { errors } = run({ 'a,line=7:.json': '{}' });
  assert.ok(errors[0].startsWith('::error file=reports/a%2Cline=7%3A.json,line=1::'), errors[0]);
});

test('the summary counts the files and lists failed ones first with the reason', () => {
  const { code, summary } = run({ 'a.json': GOOD, 'b.json': '{"type":"bug"}' });
  assert.equal(code, 1);
  assert.equal(summary, `### BugBottle reports

| Checked | Passed | Failed |
| ---: | ---: | ---: |
| 2 | 1 | 1 |

| File | Result | Reason |
| --- | --- | --- |
| <code>reports/b&#46;json</code> | ❌ Failed | <code>message missing or too long</code> |
| <code>reports/a&#46;json</code> | ✅ Passed |  |

`);
});

test('file names and report content cannot add markup to the summary', () => {
  const { summary } = run({ 'a|`<b>\n@x.json': '![x](//e.test)</code>\n| y |' });
  const row = summary.split('\n')[8];
  assert.match(row, /^\| <code>[^<>|`\[\]@!]*<\/code> \| ❌ Failed \| <code>[^<>|`\[\]@!]*<\/code> \|$/);
  assert.equal(summary.split('\n').length, 11);
});

test('the summary stays below the 1 MiB limit and says how many files it leaves out', () => {
  const files = Object.fromEntries(Array.from({ length: 1500 }, (_, i) => [`${i}${'.'.repeat(200)}`, GOOD]));
  const { code, summary } = run(files);
  assert.equal(code, 0);
  assert.ok(Buffer.byteLength(summary) < 1024 * 1024);
  const rows = summary.match(/✅ Passed/g).length;
  assert.ok(rows > 0 && rows < 1500);
  assert.ok(summary.includes(`\n${1500 - rows} more file(s) not shown.`));
});

for (const value of ['true', 'True', 'TRUE']) {
  test(`require-screenshot: ${value} requires a screenshot`, () => {
    const { code, errors } = run({ 'a.json': GOOD }, value);
    assert.equal(code, 1);
    assert.match(errors[0], /screenshot required but absent/);
  });
}

for (const value of ['false', 'False', 'FALSE', '']) {
  test(`require-screenshot: '${value}' does not require a screenshot`, () => {
    assert.equal(run({ 'a.json': GOOD }, value).code, 0);
  });
}

for (const value of ['yes', '1', 'tRUE', ' true', 'on']) {
  test(`require-screenshot: '${value}' fails before any report is checked`, () => {
    const { code, errors, summary } = run({ 'a.json': GOOD }, value);
    assert.equal(code, 1);
    assert.deepEqual(errors, [`::error::configuration error: require-screenshot must be true or false, got '${value}'`]);
    assert.equal(summary, '');
  });
}
