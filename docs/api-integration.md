# API integration map

Which backend API each screen of the mobile app and the admin dashboard uses, and what the
frontend has to change when it stops using demo data (`USE_MOCK_API` and the local demo stores).

Backend: `D:\ai-healthcare-backend` (branch `shihab10`), base path `/api/v1`. Every response is
`{ success, data }` or `{ success: false, error: { code, message, details? } }`. The backend
README lists every route.

Status:

- **ok**: exists, same path and shape.
- **adapt**: exists, but under another path or shape. Change the frontend call.
- **new**: built on `shihab10` for this integration.
- **missing**: not built yet (see the end).

## Mobile app: patient

| Screen / feature | Frontend today | Backend | Status |
|---|---|---|---|
| Sign up, OTP, login | auth-store (demo) | `POST /auth/register`, `verify-otp`, `resend-otp`, `login` (field `identifier` = phone or email), `refresh`, `logout` | adapt: login sends `identifier` |
| Forgot / reset password | demo | `POST /auth/forgot-password`, `reset-password` | ok |
| Accept terms | demo | `POST /auth/accept-terms` | ok |
| Profile (incl. emergency contact relation, height) | auth-store | `GET/PATCH /patients/me` (`emergencyContactRelation`, `heightCm` added) | new fields |
| Allergies, conditions, medications | demo | `POST/DELETE /patients/me/allergies`, `me/conditions`, `GET/POST/DELETE me/medications` | ok |
| Family members | mock-data | `GET/POST /patients/me/family`, `PATCH/DELETE /patients/me/family/:id` (max 10; cannot remove one with an upcoming visit: `409 HAS_UPCOMING_APPOINTMENTS`) | new |
| Specialties | `/specialties` | `GET /specialties` (active only) | ok |
| Doctor list / search | mock-data | `GET /doctors?q=&specialtyId=` (needs sign-in) | ok. Now also returns `onlineFee`, `registrationNumber`, `specialistDegree`, `sessionTypes`, `rating {average, count}` |
| Doctor details | mock-data | `GET /doctors/:id`, `GET /doctors/:id/reviews`, `GET /doctors/:id/availability` | ok (same new fields) |
| Find the right doctor (AI) | `/doctors/match` | `POST /ai/doctor-match` | adapt: path |
| Book a visit (session / serial) | appointments-store | `POST /appointments/holds`, `DELETE holds/:id`, `POST /appointments` (`familyMemberId` optional) | ok; book for a family member is new |
| Pay for an online visit | `lib/payments.ts` | `POST /appointments` returns `payment.payUrl`; `POST /appointments/:id/payment` for a new payment page | ok |
| My appointments | appointments-store | `GET /appointments?scope=upcoming\|past\|all`, `GET /appointments/:id` | ok. Has `familyMember` when booked for one |
| Reschedule / cancel (60 min) | appointments-store | `PATCH /appointments/:id/reschedule`, `POST /appointments/:id/cancel` | ok |
| Video visit (Meet link, queue) | demo | `GET /appointments/:id`, the video routes | ok |
| Pre-visit questions | `/intake/questions`, `PUT`, `/submit` | `GET /appointments/:id/intake`, `POST /appointments/:id/intake`, `POST /appointments/:id/intake/answers` | adapt: paths |
| After-visit summary | `/after-visit-summary` | `GET /appointments/:id/visit-summary` | adapt: path |
| Rate the doctor | `POST /reviews` | `GET/POST /appointments/:id/review` | adapt: path |
| Prescriptions | mock-data | `GET /prescriptions`, `GET /prescriptions/:id` | ok |
| Medical records | mock-data | `/medical-records` (upload-signature, complete-upload, list, share, access log) | ok |
| Consent management: doctors with access | demo | `GET /medical-records/shares`, `POST /medical-records/shares/revoke { doctorId }` | new |
| Lab report explained by AI | demo | `GET /medical-records/:id/explanation`, `POST /medical-records/:id/explain { language?, refresh? }` (needs AI consent; result kept) | new |
| Health tracking | health store | `/health-metrics` (types, add, list, summary, series) | ok |
| Medication reminders | demo | `/medication-reminders` (+ `schedule`, `logs`, `adherence`) | ok |
| Medicine search (brands / generics) | mock-data | `GET /medicines/search?q=` (2+ letters) returns `{ brands, generics }`; `GET /medicines/:id` | new |
| Drug interaction check | `/ai/drug-check` | `POST /ai/medicines/check` | adapt: path |
| Medicine guide | demo | `POST /ai/medicines/explain { medicineName }` | adapt |
| Symptom triage | `/ai/triage` | `POST /ai/triage` | ok |
| AI chat | mock-data | `/ai/consent`, `/ai/conversations`, `.../messages`, `POST /ai/messages/:id/feedback` | ok |
| Report an unsafe AI answer | demo | `POST /ai/messages/:id/report` (opens an AI incident for admins) | new |
| Notifications | notifications-store | `GET /notifications`, `POST /:id/read`, `POST read-all`, `DELETE /notifications/:id`, devices, preferences | ok; delete is new |
| Settings: language, notification types | settings-store | `GET/PUT /notifications/preferences`; language on `PATCH /patients/me` | ok |
| Support tickets | `/support/tickets` | `/support/tickets` | ok |
| Support phone / email, emergency hotline | hard-coded | `GET /config` → `settings` | new |
| Export my data, delete account | demo | `GET /me/export`, `GET/POST/DELETE /me/deletion-request` | ok |

## Mobile app: doctor

All paths in `lib/api/practice.ts` already match the backend. New:

- `PATCH /doctors/me` accepts `onlineFee` (fee for online visits; empty means the in-person fee).
- The day's list and the video queue show the family member's name when a visit was booked for one.

## Admin dashboard

Connected to the API when `VITE_API_URL` is set (`apps/admin/src/api/live.ts` maps each response to the
page's shape; `live-auth.ts` signs in). Sign-in:

- Email and password, then the 6-digit code from an authenticator app, or a recovery code.
- An admin without two-factor sign-in is walked through setup on first sign-in (QR code, first code,
  recovery codes shown once). Admins must have it (`MFA_REQUIRED_ROLES=ADMIN`).
- The access token stays in memory; the refresh token is the backend's httpOnly cookie, so a reload
  keeps the admin signed in.
- Pages a staff member has no permission for are hidden (`GET /admin/roles/me`).

Not in the API, so hidden when connected: rollout percent of a feature flag (flags are on or off),
editing the cancel window, code expiry and upload size (set on the server), "used by" on a knowledge
source (every approved source feeds the assistant).

| Page | Frontend today | Backend | Status |
|---|---|---|---|
| Login | `/auth/admin/login` | `POST /auth/login`, then `POST /auth/mfa/verify` (admins must use two-factor) | adapt |
| Overview | `/admin/overview` | `GET /admin/overview`: totals plus 14 days of `appointmentsByDay` and `signupsByDay`. Needs `appointments.view`, so support staff get 403: open the Support page for them, using `GET /admin/roles/me` | new fields |
| Users | `/admin/users` | `GET /admin/users`, `GET /admin/users/:id`, `PATCH users/:id/status`, `PUT users/:id/roles` | adapt: map the user shape |
| Doctors, add a doctor | `/admin/doctors` | `POST /admin/doctors`, documents routes | ok |
| Verifications | `/admin/doctors/verifications` | `GET /admin/doctors/verifications?status=` (any status); decide with `POST /admin/doctors/:id/verify { decision: APPROVE\|REJECT, notes }` | list new; decision adapt |
| Appointments | `/admin/appointments` | `GET /admin/appointments`, `GET /admin/appointments/:id` | adapt: map the shape |
| Reviews | `PATCH /admin/reviews/:id` | `GET /admin/reviews`, `POST /admin/reviews/:id/moderate` | adapt |
| Payments, commission, refunds | `/admin/payments*` | same paths | ok |
| Support tickets | `/admin/support/tickets` | same | ok |
| Feature flags | `PATCH /admin/feature-flags/:key` | `GET /admin/feature-flags`, `PUT/DELETE /admin/feature-flags/:key` | adapt: PUT; no rollout % yet |
| AI knowledge sources | `/admin/ai/sources` | same, plus `POST /:id/approve`, `POST /:id/retire` | adapt: review actions |
| AI incidents | `/admin/ai/incidents` | `GET/POST /admin/ai/incidents`, `PATCH /admin/ai/incidents/:id` | new |
| Specialties | `/admin/specialties` | `GET/POST /admin/specialties`, `PATCH/DELETE /admin/specialties/:id` (doctor count, `isActive`) | new |
| Notification texts | `/admin/notification-templates` | `GET`, `PUT /:key`, `POST /:key/reset` (English and Bangla; security texts cannot be switched off) | new |
| Settings | `/admin/settings` | `GET/PATCH /admin/settings` (support email/phone, hotline editable; enforced rules read-only) | new |
| Roles and permissions | `/admin/roles` | `GET /admin/roles`, `PATCH /admin/roles/:id`, `GET /admin/roles/me` (ADMIN fixed; SUPPORT editable) | new |
| Clinics | `/admin/clinics` | `GET /admin/clinics`, `PATCH /admin/clinics/:id { status }` | adapt |
| Audit log | `/admin/audit-logs` | same | ok |
| SMS & phone codes | `/admin/sms` | `GET/PUT /admin/sms`, `POST /admin/sms/test { phone }` (`settings.manage`; API key and secret stored encrypted, never returned) | new |

### Phone verification and SMS

- Sign-up codes go to the phone number. Until the admin switches SMS on (Admin → SMS & phone codes),
  the server is in **test mode**: nothing is sent and the code is always `123456`.
  `POST /auth/register` returns `testCode`, and `GET /config` returns `phoneCodes: { sms: false, testCode }`,
  so the app shows the code on the OTP screen.
- The test code works only for sign-up and phone-number change. Password reset by phone is refused in
  production until SMS is on, so nobody can take over an account with the fixed code.
- The admin page has presets for BulkSMSBD, Alpha SMS and SSL Wireless, but any HTTP gateway works:
  URL, GET/POST, form or JSON, parameters and headers with `{to}`, `{message}`, `{apiKey}`,
  `{apiSecret}`, `{senderId}` and `{id}`. Send a test SMS, then switch SMS on.
- If the gateway fails, the code is not saved (no resend wait) and the app gets 503.

## Not built yet

- **Feature flag rollout**: rollout percent, phase and sign-off from the dashboard. The backend flags are on or off only.
- **Doctor's patient chart per family member**: the doctor's patient list still groups visits by the account holder, not the family member.
- **Medicine catalog**: only a starter list (17 generics, 20 brands). A licensed DGDA list must be imported before launch.
- **Automatic AI incidents**: the safety filter does not open incidents by itself yet. Patients and admins open them.
