---
name: testing
description: Testing conventions for this project (Jest). Use when writing or changing unit or integration tests, spec files, mocks, or test configuration.
---

# Testing

- Specs live in `tests/`, mirroring the source tree. Do not put them next to
  the code.
- `npm test` runs the full suite and requires `WALLET_TEST_DATABASE_URL`.
  Apply the migrations to a separate PostgreSQL database first.
- `npm run test:unit` runs the tests that do not need PostgreSQL.
  `npm run test:integration` runs the PostgreSQL suites only. Integration
  suites fail with a clear message when the database URL is missing instead of
  silently skipping.
- Configure Jest with `"rootDir": "."` and `"roots": ["<rootDir>/tests"]`.
  Run integration suites with `--runInBand` because they share one database.
- Keep a full-seed regression test next to the focused wallet tests. It should
  cover every seeded user, account, history count and monthly stats row.
