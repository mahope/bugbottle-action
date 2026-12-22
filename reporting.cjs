/**
 * How results are reported on GitHub: annotations and the job summary.
 *
 * Maintained here. index.cjs is vendored from mahope/bugbottle and calls into
 * this file through the edits in scripts/sync.mjs.
 */
'use strict';
const fs = require('fs');

// GitHub drops a step's whole summary when it is larger than 1 MiB.
const MAX_SUMMARY_BYTES = 1000 * 1024;

/** Escapes workflow-command data the way GitHub's runner decodes it. */
function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

/** Property values also end at a colon or a comma. */
function escapeProperty(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/** The runner also accepts the legacy ##[command] form anywhere in a plain log line. */
function escapeLog(value) {
  return escapeData(value).replace(/##\[/g, '##%5B');
}

/**
 * Prints an error; with a file it becomes an annotation on that file. Without a
 * line GitHub records line 0, which is not in any diff, so line 1 is the fallback.
 */
function fail(msg, file, line = 1) {
  const properties = file === undefined ? '' : ` file=${escapeProperty(file)},line=${line}`;
  process.stdout.write(`::error${properties}::${escapeData(msg)}\n`);
}

/** Same spellings as YAML 1.2 and @actions/core; null means not a boolean. */
function parseBoolean(value) {
  if (['true', 'True', 'TRUE'].includes(value)) return true;
  if (['false', 'False', 'FALSE'].includes(value)) return false;
  return null;
}

/** The line of a JSON syntax error, or undefined when the parser does not tell. */
function errorLine(error, source) {
  if (!(error instanceof SyntaxError)) return undefined;
  if (error.message === 'Unexpected end of JSON input') return source.trimEnd().split('\n').length;
  // Anchored, because other messages quote a piece of the report.
  const match = /JSON at position \d+ \(line (\d+) column \d+\)$/.exec(error.message);
  return match ? Number(match[1]) : undefined;
}

/** Text from reports and file names must not become markdown, HTML, links or mentions. */
function codeCell(value) {
  const text = value.replace(/[^\p{L}\p{N} /,()-]/gu, (char) => `&#${char.codePointAt(0)};`);
  return `<code>${text}</code>`;
}

/** Appends a table of all files to the job summary, failed files first. */
function writeSummary(results) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  const failed = results.filter((result) => result.reason);
  const passed = results.filter((result) => !result.reason);
  let summary = '### BugBottle reports\n\n'
    + '| Checked | Passed | Failed |\n| ---: | ---: | ---: |\n'
    + `| ${results.length} | ${passed.length} | ${failed.length} |\n\n`
    + '| File | Result | Reason |\n| --- | --- | --- |\n';
  let bytes = Buffer.byteLength(summary);
  let shown = 0;
  for (const { file, reason } of [...failed, ...passed]) {
    const row = `| ${codeCell(file)} | ${reason ? '❌ Failed' : '✅ Passed'} | ${reason ? codeCell(reason) : ''} |\n`;
    bytes += Buffer.byteLength(row);
    if (bytes > MAX_SUMMARY_BYTES) break;
    summary += row;
    shown++;
  }
  if (shown < results.length) summary += `\n${results.length - shown} more file(s) not shown. See the log for all of them.\n`;
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, 'utf8');
}

module.exports = { errorLine, escapeLog, fail, parseBoolean, writeSummary };
