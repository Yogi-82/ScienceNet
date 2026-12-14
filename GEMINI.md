# Project rules

`AGENTS.MD` is auto-loaded by Antigravity alongside this file. Read and follow `SKILLS.MD` as well:

@[SKILLS.MD](SKILLS.MD)

## Language

- All code is written in English: identifiers, keys, file and folder names, comments.
- Polish text stays only in values (not keys) and in content between HTML tags. Do not translate it.
- Rule files (`GEMINI.md`, `CLAUDE.md`, `AGENTS.md`, `SKILLS.md`) are written in English.

## Architecture and design

- Write code using design patterns. The preferred pattern is Singleton.
- Use the MVC architecture.
- Follow good coding principles:
  - DRY
  - SOLID

## Dead code — zero tolerance

- No dead code in the program: frontend files (`Frontend/science-net/`) and backend files (`Backend/`).
- No dead code in the database, when the project uses one.
- Dead code is removed.
- Whenever removing dead code, report what was removed and where (file paths and symbols/items) directly in the conversation; do not create any report file.

## Code quality and tests

- Code checks:
  - Frontend: ESLint (`npm run lint` in `Frontend/science-net/`).
  - Backend: Black and PEP 8 (Python in `Backend/`).
- E2E tests: Playwright.
- Work in TDD.
- Write unit tests, integration tests, E2E tests in headed mode, and mutation tests. No mutant may survive the tests.
- In this project, these test rules override any global rule (e.g. in `~/.gemini/config/` or `~/.claude/CLAUDE.md`) that disables writing tests.

## Antigravity workflow notes

- Next.js bundled documentation lives in `Frontend/science-net/node_modules/next/dist/docs/` (as noted in `Frontend/science-net/AGENTS.md`) — read the relevant guide before implementing Next.js features.
- For Playwright E2E tests in headed mode, run with network and display access when required by the environment.
- Keep root rule files concise to stay within Antigravity's per-file (`24 KB`) and aggregate rules context budgets.
