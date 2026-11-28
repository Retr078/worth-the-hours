# Time-Cost

See what a purchase really costs in hours of work.

## What it does

1. Enter your **hourly rate**.
2. Add an item with a **title**, a **price**, and a **tag** (rent, bills, food, entertainment, eating out, etc.).
3. The app shows how many hours you'd have to work to pay for it.
4. Choose **Buy** or **Skip**. Each choice is recorded as time and money spent or saved.
5. Review your history in an **analytics panel**, broken down by tag and by period (last 7 days, each month, each year).

## Tech

TypeScript, React, Next.js (App Router), Tailwind CSS, Zod, Recharts. Data is stored in your browser (localStorage). Tests use Vitest and React Testing Library.

## Getting started

Requires Node 22 or newer.

```bash
npm install
npm run dev        # start the dev server at http://localhost:3000
npm test           # run unit tests
npm run lint       # lint
npm run typecheck  # type check
npm run build      # production build
```

## Status

Early development. The project is scaffolded; features are being built next (money and hours logic, analytics, then the UI).
