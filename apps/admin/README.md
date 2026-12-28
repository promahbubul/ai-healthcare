# Admin dashboard

Web console for AI Healthcare staff (readme §13). Vite + React + TypeScript,
MUI, TanStack Query, React Router, React Hook Form + Zod, Recharts and MUI Data Grid.

## Run

```bash
pnpm install          # from the repo root
pnpm dev:admin        # http://localhost:5173
```

With no API configured it runs on built-in demo data. Sign in with
`admin@aihealthcare.test` / `Admin@123`. Demo data lives in memory, so a
reload starts over and signs you out.

To use the real backend, copy `.env.example` to `.env` and set `VITE_API_URL`
(for example `http://localhost:5000`). The endpoints and response shapes are in
`src/api/endpoints.ts` and `src/api/types.ts`.

## Pages

| Page | What it does |
| --- | --- |
| Overview | Counts that need attention, appointments by outcome, sign-ups |
| Users | Search and filter patients, doctors and admins; suspend or reactivate with a reason |
| Doctor verification | Compare the application with what AI read from the BMDC certificate (§4.14). AI only flags; the admin approves or rejects |
| Review moderation | Flagged reviews from AI, rules and doctor reports (§4.15); publish or hide with a reason |
| Appointments | Monitor bookings by day and status; patients are masked and no clinical text is shown |
| Audit log | Every admin action with who, when, target and reason |

Not built yet (readme §13): clinics and specialties, support tickets, AI
knowledge sources, AI safety incidents, notification templates, roles and
permissions, feature flags.

## Scripts

- `pnpm --filter admin dev`: dev server
- `pnpm --filter admin build`: type-check and production build into `dist/`
- `pnpm --filter admin typecheck`: type-check only
