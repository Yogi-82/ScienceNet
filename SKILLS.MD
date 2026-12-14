# Tools and documentation

- Use Tailwind CSS in the exact version installed in `Frontend/science-net/node_modules` (Tailwind CSS v4 via `@tailwindcss/turbopack`, configured CSS-first with `@import "tailwindcss"` and `@theme` in `Frontend/science-net/app/globals.css`).
- Build strictly from official documentation rather than assumptions from training data:
  - **Frontend (`Frontend/science-net/`, Next.js 16.5.1 + React 19.3.1 + TypeScript 5)**: read the relevant guide in `Frontend/science-net/node_modules/next/dist/docs/` (start with `index.md` or `llms.txt`; see `Frontend/science-net/AGENTS.md`) before writing Next.js code. Pay special attention to `cacheComponents` and `partialPrefetching` enabled in `Frontend/science-net/next.config.ts`.
  - **Backend (`Backend/`, Python + FastAPI)**: follow the official FastAPI documentation.
- **Antigravity skills**: whenever an installed Antigravity skill applies to the task, read its `SKILL.md` before proceeding.
