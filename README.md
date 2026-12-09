# Clutch

Know what you need on every final, where your study hours actually count, and get a calm plan for finals week.

A low-input finals week planner for college students. Enter a course, exam date and rough current grade, and see:

1. The score you need on each final for each letter grade
2. Which courses are worth your study time, and which are locked in
3. A day-by-day study schedule, with done/skip and automatic re-planning

All data stays in the browser (localStorage). No accounts, no database.

**Live:** https://gauss1033.github.io/clutch/

## Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # grade engine unit tests (Vitest)
npm run typecheck
```

## Deploy

Static export (`output: "export"`) published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`.
The workflow runs typecheck and tests first, and sets `PAGES_BASE_PATH=/clutch` for the build.
Phase 3 features that need a server (Canvas feed proxy, Claude parsing) will need a separate host.

## Layout

- `lib/engine/` — pure grade math, priority ranking, reason sentences, "sharpen this" nudges (fully unit-tested)
- `lib/schedule/` — study planner, crunch detection, .ics export (fully unit-tested)
- `lib/storage.ts` — versioned localStorage store
- `components/` — quick-add form, course cards, tables, inputs
- `app/` — dashboard, course detail (`/course/?id=…`), study plan (`/schedule/`), GPA scale settings

## Priority formula

Baseline final score = current grade. Upside = GPA gained at +10 points, downside = GPA lost at −10 points.
Leverage = (upside + downside) × credit hours; locked courses get 0. Courses are sorted unlocked first,
then by leverage rounded to the nearest 0.5, then by the sooner exam.

## Study planner

- **Hours per course:** each day's available hours are split among courses that can still use it,
  in proportion to priority weight ÷ days left (a sooner exam gets more of today). Weight is leverage
  (min 0.6) × confidence (1 → 1.3×, 5 → 0.8×). Locked courses get nothing unless opted in, then ≤ 2 h.
- **Blocks:** 60–90 minutes with 15-minute breaks; at most 3 h of one course per day when others share
  the day; no blocks after 11pm the night before any exam; study ends 30 min before the course's exam;
  every exam blocks out 1 h before and 3 h after. The last block before each exam is review.
- **Re-planning:** marked and already-started blocks stay put. Skipping re-plans the future with the
  same targets, so skipped time moves to later days; what can't fit before an exam is shown as a cut.
  Changing courses or your time builds a fresh plan.
