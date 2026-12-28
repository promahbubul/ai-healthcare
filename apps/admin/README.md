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

| Group | Page | What it does |
| --- | --- | --- |
| | Overview | Counts that need attention, appointments by outcome, sign-ups |
| Operations | Users | Search and filter patients, doctors and admins; suspend or reactivate with a reason |
| | Appointments | Monitor bookings by day and status; patients are masked and no clinical text is shown |
| | Support tickets | Questions, problems and appointment disputes: assign, reply, resolve, reopen |
| | Clinics & specialties | Add and edit clinics (activate / deactivate with a reason) and specialties (English + Bangla names, shown or hidden) |
| Trust & safety | Doctor verification | Compare the application with what AI read from the BMDC certificate (§4.14). AI only flags; the admin approves or rejects |
| | Review moderation | Flagged reviews from AI, rules and doctor reports (§4.15); publish or hide with a reason |
| AI | Safety incidents | Unsafe or wrong AI answers (§4.7), critical first; investigate, then resolve with root cause and action |
| | Knowledge sources | The reviewed library AI answers from (§4.2). New sources are drafts until a named clinician approves them; retire old ones |
| Configuration | Notification templates | Push, SMS and email text in English and Bangla with placeholder checks, live preview and SMS part counter |
| | Feature flags & settings | Gradual rollout per feature (§4.16); phase 3 AI features need a recorded clinical sign-off. App-wide values like OTP expiry and the emergency hotline |
| | Roles & permissions | What each admin role can do; sensitive permissions need an extra confirmation; super admin is locked |
| | Audit log | Every admin action with who, when, target and reason |

Every write asks for a reason and is written to the audit log. The backend must
check permissions on every request; hiding a page in this UI is not access control.

## Scripts

- `pnpm --filter admin dev`: dev server
- `pnpm --filter admin build`: type-check and production build into `dist/`
- `pnpm --filter admin typecheck`: type-check only
