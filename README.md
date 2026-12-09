# FinalsPlan

A low-input finals week planner for college students. Enter a course, exam date and rough current grade, and see:

1. The score you need on each final for each letter grade
2. Which courses are worth your study time, and which are locked in
3. (Phase 2) A day-by-day study schedule

All data stays in the browser (localStorage). No accounts, no database.

## Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # grade engine unit tests (Vitest)
npm run typecheck
```

## Layout

- `lib/engine/` — pure grade math, priority ranking, reason sentences, "sharpen this" nudges (fully unit-tested)
- `lib/storage.ts` — versioned localStorage store
- `components/` — quick-add form, course cards, tables, inputs
- `app/` — dashboard, course detail (`/course/[id]`), GPA scale settings

## Priority formula

Baseline final score = current grade. Upside = GPA gained at +10 points, downside = GPA lost at −10 points.
Leverage = (upside + downside) × credit hours; locked courses get 0. Courses are sorted unlocked first,
then by leverage rounded to the nearest 0.5, then by the sooner exam.
