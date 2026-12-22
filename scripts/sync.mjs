#!/usr/bin/env node
/**
 * Vendors the action from mahope/bugbottle, where its logic is maintained.
 *
 *   node scripts/sync.mjs                     write the vendored files
 *   node scripts/sync.mjs --check             fail if they differ from the pinned commit
 *   node scripts/sync.mjs --check --ref main  fail if they differ from upstream main
 *
 * To update: set COMMIT to the new upstream commit, run without flags, commit.
 */
import { readFile, writeFile } from 'node:fs/promises';

const COMMIT = 'ccf6ff6198c3c2cb39862780f79034db12802266';

/**
 * Everything that intentionally differs from upstream, as [from, to] pairs.
 * Each `from` must occur exactly once, so an upstream change to one of these
 * places stops the sync instead of silently dropping the edit.
 */
const FILES = [
  {
    from: 'action/index.cjs',
    to: 'index.cjs',
    edits: [
      ['#!/usr/bin/env node\n', '#!/usr/bin/env node\n// Vendored from mahope/bugbottle by scripts/sync.mjs. Do not edit by hand.\n'],
      [
        'function fail(msg) {\n  process.stdout.write(`::error::${msg}\\n`);\n}\n',
        "const { errorLine, escapeLog, fail, parseBoolean, writeSummary } = require('./reporting.cjs');\n",
      ],
      [
        "  const requireScreenshot = String(setInput('require-screenshot', 'false')) === 'true';\n",
        `  const requireScreenshotInput = setInput('require-screenshot', 'false');
  const requireScreenshot = parseBoolean(requireScreenshotInput);
`,
      ],
      [
        "  if (!glob) {\n",
        `  if (requireScreenshot === null) {
    fail(\`configuration error: require-screenshot must be true or false, got '\${requireScreenshotInput}'\`);
    process.exit(1);
  }

  if (!glob) {
`,
      ],
      ['  let invalid = 0;\n', '  let invalid = 0;\n  const results = [];\n'],
      ['    let report = null;\n', "    let report = null;\n    let source = '';\n"],
      [
        "      report = JSON.parse(fs.readFileSync(file, 'utf8'));\n",
        "      source = fs.readFileSync(file, 'utf8');\n      report = JSON.parse(source);\n",
      ],
      [
        '      fail(`${rel}: unreadable or oversized (${e.message})`);\n',
        `      const reason = \`unreadable or oversized (\${e.message})\`;
      fail(\`\${rel}: \${reason}\`, rel, errorLine(e, source));
      results.push({ file: rel, reason });
`,
      ],
      [
        '      process.stdout.write(`ok: ${rel}\\n`);\n',
        '      process.stdout.write(`ok: ${escapeLog(rel)}\\n`);\n      results.push({ file: rel });\n',
      ],
      [
        // One annotation per report: GitHub shows at most 10 errors per step.
        '      for (const p of problems) fail(`${rel}: ${p}`);\n',
        `      const reason = problems.join('; ');
      fail(\`\${rel}: \${reason}\`, rel);
      results.push({ file: rel, reason });
`,
      ],
      [
        "  setOutput('invalid-count', String(invalid));\n",
        "  setOutput('invalid-count', String(invalid));\n  writeSummary(results);\n",
      ],
    ],
  },
  {
    from: 'action/action.yml',
    to: 'action.yml',
    edits: [
      // GitHub Marketplace limits the length of the description.
      [
        /^description: >\n(?: {2}.*\n)+/gm,
        "description: 'Validate bugbottle bug reports in CI and fail the job when a report is malformed.'\n",
      ],
      ["using: 'node20'", "using: 'node24'"],
    ],
  },
  {
    from: 'tests/action.test.ts',
    to: 'tests/action.test.ts',
    edits: [
      ['"../action/index.cjs"', '"../index.cjs"'],
      // The guard must let index.cjs load reporting.cjs.
      ['file === ${JSON.stringify(ACTION)} ?', "String(file).endsWith('.cjs') ?"],
      // Keep the runs in these tests out of the CI job's own summary.
      ['      GITHUB_OUTPUT: outputFile,\n', '      GITHUB_OUTPUT: outputFile,\n      GITHUB_STEP_SUMMARY: "",\n'],
      ['/::error::reports\\/bad\\.json: type', '/::error file=reports\\/bad\\.json,line=1::reports\\/bad\\.json: type'],
    ],
  },
];

function applyEdits(text, { from: file, edits }) {
  for (const [from, to] of edits) {
    const count = typeof from === 'string' ? text.split(from).length - 1 : (text.match(from) ?? []).length;
    if (count !== 1) {
      throw new Error(`${file}: expected exactly one match for ${JSON.stringify(String(from))}, found ${count}. Upstream changed here; update the edits in scripts/sync.mjs.`);
    }
    text = text.replace(from, () => to);
  }
  return text;
}

async function vendored(file, ref) {
  const url = `https://raw.githubusercontent.com/mahope/bugbottle/${ref}/${file.from}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return applyEdits(await response.text(), file);
}

const args = process.argv.slice(2);
const check = args.includes('--check');
const refIndex = args.indexOf('--ref');
const ref = refIndex === -1 ? COMMIT : args[refIndex + 1];
if (!ref || (refIndex !== -1 && !check)) {
  throw new Error('--ref needs a value and only works with --check; edit COMMIT to vendor another commit');
}

const root = new URL('../', import.meta.url);
let diverged = false;
for (const file of FILES) {
  const expected = await vendored(file, ref);
  const target = new URL(file.to, root);
  if (!check) {
    await writeFile(target, expected);
    console.log(`wrote ${file.to}`);
  } else if ((await readFile(target, 'utf8')) === expected) {
    console.log(`in sync: ${file.to}`);
  } else {
    diverged = true;
    console.error(`diverged: ${file.to} does not match mahope/bugbottle@${ref} ${file.from}`);
  }
}
if (diverged) {
  console.error('Change the logic in mahope/bugbottle, then update COMMIT and run: node scripts/sync.mjs');
  process.exitCode = 1;
}
