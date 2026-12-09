# FinalsPlan

A low-input finals week planner for college students. Enter a course, exam date and rough current grade, and see:

1. The score you need on each final for each letter grade
2. Which courses are worth your study time, and which are locked in
3. (Phase 2) A day-by-day study schedule

All data stays in the browser (localStorage). No accounts, no database.

**Live:** https://gauss1033.github.io/finalsplan/

## Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # grade engine unit tests (Vitest)
npm run typecheck
```

## Deploy

Static export (`output: "export"`) published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`.
The workflow runs typecheck and tests first, and sets `PAGES_BASE_PATH=/finalsplan` for the build.
Phase 3 features that need a server (Canvas feed proxy, Claude parsing) will need a separate host.

## Layout

- `lib/engine/` — pure grade math, priority ranking, reason sentences, "sharpen this" nudges (fully unit-tested)
- `lib/storage.ts` — versioned localStorage store
- `components/` — quick-add form, course cards, tables, inputs
- `app/` — dashboard, course detail (`/course/?id=…`), GPA scale settings

## Priority formula

Baseline final score = current grade. Upside = GPA gained at +10 points, downside = GPA lost at −10 points.
Leverage = (upside + downside) × credit hours; locked courses get 0. Courses are sorted unlocked first,
then by leverage rounded to the nearest 0.5, then by the sooner exam.
