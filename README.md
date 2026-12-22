# Bugbottle Report Validator (GitHub Action)

Validate bug reports collected by [bugbottle](https://github.com/mahope/bugbottle)
inside a CI workflow — e.g. reports exported from your endpoint as JSON files in
the repository or an artifact. Fails the job when a report is malformed, so bad
data never reaches your issue tracker.

## Usage

```yaml
- uses: mahope/bugbottle-action@v1
  with:
    reports-glob: "reports/*.json"     # required
    require-screenshot: false          # fail reports without a screenshot
    max-report-size-kb: 4096           # reject oversized report files
```

Outputs `valid-count` and `invalid-count`. The job fails if any report is
malformed or no files match. Zero dependencies — installs in about a second.

## Inputs

| Input | Required | Default | Description |
|-------|----------|---------|-------------|
| `reports-glob` | yes | — | Glob pattern for JSON report files to validate |
| `require-screenshot` | no | `false` | Fail reports that carry no screenshot |
| `max-report-size-kb` | no | `4096` | Fail any single report file larger than this. Whole positive number; anything else fails the step |

In `reports-glob`, `*` and `?` stay within one directory and `**/` matches any
number of directories including none, so `reports/**/*.json` covers both
`reports/a.json` and `reports/2026/12/a.json`.

## Changes since v1.0.3

These are on `main` and not yet part of a release:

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
commit, so don't edit them here. The few intentional differences (escaping, the
`node24` runtime, the Marketplace description) are listed in `scripts/sync.mjs`.

```sh
node scripts/sync.mjs           # vendor the pinned commit
node scripts/sync.mjs --check   # fail if the files differ from it (runs in CI)
node --test tests/*.test.*      # Node 24
```

To update, change `COMMIT` in `scripts/sync.mjs`, run it and commit the result.
A weekly workflow fails when `main` in mahope/bugbottle has moved on.

## Related

- [bugbottle](https://github.com/mahope/bugbottle) — the in-app collector that produces the reports this action validates; product page at [bugbottle.dev](https://bugbottle.dev/)
- [Live demo](https://mahope.tools/bugbottle-demo.html) — see what a collected report looks like
- [Clean Copy CLI](https://github.com/mahope/clean-copy-cli) and other free tools at [mahope.tools/free-tools](https://mahope.tools/free-tools)

## License

MIT — same as the bugbottle library.

## Author

Built by Mads Holst Jensen — developer and technical partner for small businesses, Odense, Denmark. https://mahoje.dk
