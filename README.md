# Poker OS

Canonical repository: [github.com/griff843/PokerOS](https://github.com/griff843/PokerOS)

Poker OS is a TypeScript `pnpm` monorepo for a coach-like poker training system.

The repo is organized around one rule:

- `packages/core` owns business logic
- `packages/db` owns persistence
- `apps/table-sim` owns app wiring and UI
- `content` owns authored training truth

## Workspace Map

- `apps/table-sim`
  - Next.js product app
  - renders Command Center, study, review, growth, weakness, and real-hand surfaces
  - should consume structured data from `@poker-coach/core` instead of recomputing coaching logic in JSX
- `apps/cli`
  - CLI entrypoint for local workflows and repo utilities
- `packages/core`
  - canonical drill schema
  - scoring and answer resolution
  - diagnostics
  - drill coaching snapshot generation
  - adaptive coaching and learner modeling
  - intervention planning
  - real-hand concept extraction
- `packages/db`
  - SQLite access
  - migrations
  - repository helpers
- `content`
  - authored drills and other strategic truth inputs
- `docs`
  - constitution, roadmaps, architecture notes, and product standards
- `.local`
  - local runtime data such as `coach.db`
- `out`
  - generated reports and proof artifacts

## Run It

You need Node 20 or newer and pnpm.

```bash
git clone https://github.com/griff843/pokeros.git
cd pokeros
pnpm install
pnpm dev
```

Open http://localhost:3030. The first load creates `.local/coach.db` and deals your first twelve hands. There is nothing else to set up.

For daily use, build once and start the faster version:

```bash
pnpm build:web
pnpm start
```

Everything you do is saved in `.local/coach.db`. Back up that one file and you have backed up your training. Set `COACH_DB_PATH` to keep it somewhere else.

There is no login on your own computer. The app only listens on this machine. Before you host it anywhere, set `COACH_APP_PASSCODE` in `apps/table-sim/.env.local`, which turns the login page on.

## The Daily Loop

- **Today**: twelve hands. Act, say how sure you are, say why. Wrong answers get a second look at the range before the answer appears.
- **Mistakes**: every miss returns as a different hand after 1, 3, 7 and 21 days. The last two need an explanation in your own words. Then it counts as fixed.
- **Ratings**: one line per skill. No rating shows until there are eight spaced hands across five spots.

Only hands with a confirmed basis and an edited explanation are dealt, 58 so far. Run `pnpm audit:truth` to see how each one is confirmed. No solver has been run on any of them.

## Common Commands

- `pnpm dev`
  - start the Table Sim app in dev mode
- `pnpm dev:table-sim`
  - same as above, explicit app target
- `pnpm build`
  - build the Table Sim app
- `pnpm typecheck`
  - run the workspace TypeScript check
- `pnpm test`
  - run Vitest suites across apps and packages
- `pnpm verify`
  - run typecheck, tests, and the app build
- `pnpm start`
  - run the built app
- `pnpm audit:truth`
  - say how far each drill's answer can be trusted
- `pnpm coach`
  - run the CLI entrypoint

## Ownership Rules

- Put coaching, learner modeling, diagnostics, scoring, and intervention logic in `packages/core`.
- Put database schema, migrations, and raw persistence helpers in `packages/db`.
- Keep `apps/table-sim` focused on routes, adapters, state wiring, and rendering.
- Keep authored poker truth in `content`, not in UI components.
- Treat `.local`, `.tmp`, `.pnpm-home`, `.next`, and `out` as local/generated state, not product source.

## Key Docs

- [Docs Index](docs/README.md)
- [Product Constitution](docs/constitution/POKER_OS_PRODUCT_CONSTITUTION.md)
- [Master Roadmap](docs/roadmaps/MASTER_ROADMAP.md)
- [Coach Equivalence Roadmap](docs/roadmaps/COACH_EQUIVALENCE_ROADMAP.md)
- [Coach Equivalence Requirements](docs/roadmaps/COACH_EQUIVALENCE_REQUIREMENTS.md)
- [Coach Equivalence Gap Tracker](docs/roadmaps/COACH_EQUIVALENCE_GAP_TRACKER.md)
- [Repo Setup And Ownership](docs/architecture/REPO_SETUP.md)

## Practical Standard

Poker OS should feel like a coaching product, not a bag of features.

When adding code, prefer deeper truth and cleaner seams over wider surface area.

