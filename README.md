# Bugbottle Report Validator (GitHub Action)

[![CI](https://github.com/mahope/bugbottle-action/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mahope/bugbottle-action/actions/workflows/ci.yml)
[![Self-test](https://github.com/mahope/bugbottle-action/actions/workflows/self-test.yml/badge.svg?branch=main)](https://github.com/mahope/bugbottle-action/actions/workflows/self-test.yml)
[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Bugbottle%20Report%20Validator-blue?logo=github)](https://github.com/marketplace/actions/bugbottle-report-validator)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Checks the JSON bug reports in your repository, collected with
[BugBottle](https://bugbottle.dev/), and fails the job when one is malformed.

Save this as `.github/workflows/bug-reports.yml`:

```yaml
name: Bug reports

on:
  pull_request:
    paths:
      - 'reports/**'

permissions:
  contents: read

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: mahope/bugbottle-action@v1
        with:
          reports-glob: reports/**/*.json
```

Each invalid report becomes an annotation on its file, and the job summary lists
every file with its result and the reason. The action has no dependencies.

## Inputs

| Input | Required | Default | Description |
|-------|----------|---------|-------------|
| `reports-glob` | yes | — | Glob pattern for JSON report files to validate |
| `require-screenshot` | no | `false` | Fail reports that carry no screenshot. `true` or `false` (also `True`/`TRUE` and `False`/`FALSE`); anything else fails the step |
| `max-report-size-kb` | no | `4096` | Fail any single report file larger than this. Whole positive number; anything else fails the step |

In `reports-glob`, `*` and `?` stay within one directory and `**/` matches any
number of directories including none, so `reports/**/*.json` covers both
`reports/a.json` and `reports/2026/12/a.json`.

## Outputs

| Output | Description |
|--------|-------------|
| `valid-count` | Number of valid reports |
| `invalid-count` | Number of invalid reports |

Both are also set when the step fails because of invalid reports, so a later step
with `if: always()` can read them. They are empty when an input is invalid or no
file matches.

## Sample report

```json
{
  "type": "bug",
  "message": "The checkout button does nothing when I click it",
  "context": {
    "url": "https://example.com/checkout",
    "viewport": "1280x800",
    "userAgent": "Mozilla/5.0"
  },
  "console": [
    {
      "ts": "2026-12-22T09:14:03.120Z",
      "level": "error",
      "message": "TypeError: cart is undefined"
    }
  ]
}
```

Only `type` and `message` are required. A screenshot goes in `screenshotDataUrl`
as a PNG data URL.

## What it checks

- The file is valid JSON, holds one object and is within the size limit.
- `type` is `bug`, `idea` or `other`.
- `message` is not blank and has at most 4000 characters.
- `context.url`, `context.viewport` and `context.userAgent` are strings when present.
- `console` is a list of entries with `ts`, `level` and `message` strings when present.
- `screenshotDataUrl` is a PNG of at most 2 MB when present, and present when
  `require-screenshot` is on.
- At least one file matches `reports-glob`.

Annotations point to a line when the JSON parser reports where a syntax error is,
and otherwise to line 1 of the file. GitHub shows at most 10 error annotations per
step; the job summary and the log have the rest.

## Changes since v1.0.3

These are on `main` and not yet part of a release:

- Invalid reports are annotated on their file, on the line of a JSON syntax error
  when the parser reports it and otherwise on line 1. A report with several
  problems gets one error instead of one per problem.
- The job summary shows a table of the files checked, passed and failed, with the
  reason.
- `require-screenshot` accepts `True` and `TRUE`, which were silently ignored
  before. Anything that is not true or false fails the step.
- **Security:** `%`, carriage returns and newlines from reports, file names and
  inputs are escaped in the log. Before, a crafted report could emit its own
  workflow commands.
- `reports/**/*.json` now also matches files directly in `reports/`. Files that
  were skipped before are validated now, so a job may start to fail on them.
- An invalid `max-report-size-kb` (such as `abc`, `0` or `1.5`) fails the step
  with a clear message instead of disabling the limit.
- `?` in a glob no longer matches `/`.
- Outputs are written to `$GITHUB_OUTPUT` instead of the deprecated
  `::set-output` command.
- Inputs are read only from the variables the runner sets
  (`INPUT_REPORTS-GLOB`). The underscore form (`INPUT_REPORTS_GLOB`) is gone,
  which only matters if you run `index.cjs` by hand.

## Development

The logic is maintained in [`action/` in mahope/bugbottle](https://github.com/mahope/bugbottle/tree/main/action).
`index.cjs`, `action.yml` and `tests/action.test.ts` are vendored from a pinned
commit, so don't edit them here. The intentional differences (reporting, strict
booleans, the `node24` runtime, the Marketplace description) are listed in
`scripts/sync.mjs`. Annotations, escaping and the job summary are maintained here,
in `reporting.cjs`.

```sh
node scripts/sync.mjs           # vendor the pinned commit
node scripts/sync.mjs --check   # fail if the files differ from it (runs in CI)
node --test tests/*.test.*      # Node 24
```

To update, change `COMMIT` in `scripts/sync.mjs`, run it and commit the result.
A weekly workflow fails when `main` in mahope/bugbottle has moved on.

`self-test.yml` runs the action itself on `tests/fixtures`. Its error annotations
come from the invalid fixtures and are expected.

## Related

- [bugbottle](https://github.com/mahope/bugbottle) — the in-app collector that produces the reports this action validates; product page at [bugbottle.dev](https://bugbottle.dev/)
- [Live demo](https://mahope.tools/bugbottle-demo.html) — see what a collected report looks like
- [Clean Copy CLI](https://github.com/mahope/clean-copy-cli) and other free tools at [mahope.tools/free-tools](https://mahope.tools/free-tools)

## License

MIT — same as the bugbottle library.

## Author

Built by Mads Holst Jensen — developer and technical partner for small businesses, Odense, Denmark. https://mahoje.dk
