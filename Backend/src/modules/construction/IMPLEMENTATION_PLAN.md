# Construction module — implementation plan

Written 2026-12-16 against branch `construction`, commit `dbeca6e`. Line numbers are approximate; search by function name.

## Ground rules (read first)
- Touch **only** the construction module: `Backend/src/modules/construction/**`, `Frontend/src/modules/construction/**`, and `Backend/scripts/*construction*`. If something outside is truly needed, stop and ask.
- Report every action taken. Do **not** push or deploy without asking. Commit only when the user asks.
- Before any `npm install` / `npm run`, check `package.json` and new files for injected init payloads (the repo's branches were hit by malware before).
- `notify()` (services/notify.service.js) is best-effort: never let it throw or block the main action. Call it without `await` blocking the response, like the existing call sites do.
- Existing notification `source` values (core enum, do not edit core): `NEW_LEAD`, `SITE_VISIT_REMINDER`, `QUOTATION_RECEIVED`, `STAGE_SUBMITTED`, `STAGE_APPROVED`, `PAYMENT_RELEASED`, `STAGE_DELAYED`, `PROJECT_STATUS`, `MATERIAL_DELIVERY`. Use only these.
- Before each task, read the functions named in it fully. Keep idempotent paths (e.g. `alreadyReleased`) from sending duplicate notifications.
- New settings go in `models/constructionSettings.model.js` **and** `validators/settings.validator.js`, with safe defaults, and show in the admin settings screen.

## How it works today (short)
1. Customer books package → pays visiting fee (`awaiting_payment`) → `dispatchRequest` offers to top `matching.shortlistSize` (5) contractors for 60 s (`PACKAGE_OFFER_SECONDS`). Commercial → office directly. AMC → all contractors.
2. All decline / expire → `backToOffice()` (services/packageDispatch.service.js) → `dispatch.state = awaiting_admin`, admin alerted. **Customer not told. Only one wave.**
3. Accepted → journey → OTP → visit report (services/packageVisit.service.js).
4. Office builds itemised quotation (services/quotation.service.js) → `sendContract` → customer accepts → **then** contractor confirms (`confirmContractByContractor`) → `createProjectFromPackageContract`.
5. Project `awaiting_funding` → customer funds escrow → stages: submit → customer approves (or escalation / auto-approve via `escalateStaleApprovals`) → **admin releases payout by hand** (`releaseStagePayout`).
6. Handover → retention held → released by cron → admin pays out.

---

## PHASE 1 — fix the current flow

### Task 1. Automatic next dispatch wave before going to the office
**Now:** one batch of 5, then `backToOffice()`.
**Change:**
- Settings: `matching.maxDispatchWaves` (default 3), `matching.lastWaveRadiusMultiplier` (default 1.5; 1 = off).
- PackageRequest: `dispatch.wave` (Number, default 1).
- New `dispatchNextWave(request)` in packageDispatch.service.js: `rankNearbyContractors(request, { excludeIds: <all already offered> })`, take `shortlistSize`, create offers the same way `dispatchRequest` does (reuse its offer-building code — extract a helper, don't copy). On the last wave, widen the radius by the multiplier (add an optional radius param to `matchNearbyContractors`).
- In `expireStalePackageOffers` and `declineOffer`: when no open offers remain → if `wave < maxDispatchWaves` and the request was not office-chosen (`offers.some(o => o.byOffice)` is false) and not commercial/AMC → `dispatchNextWave`; if no candidates found, or waves used up → `backToOffice()` as now.
- Use a conditional update on `dispatch.wave` so two sweeps can't fire the same wave twice.
**Done when:** a request where everyone declines gets offered to the next 5, then the next, and only then reaches the admin. Commercial, AMC and office-chosen behave as before.

### Task 2. Keep the customer informed while finding a contractor
- When a request goes to `awaiting_admin` / `no_contractors` / `unassigned` (non-commercial): notify USER, source `NEW_LEAD`, "We're finding the right contractor for you — we'll confirm within X hours". Once per request (stamp `dispatch.customerWaitNotifiedAt`).
- Settings: `matching.assignSlaHours` (default 4).
- Cron (pipeline.cron.js, 15-min job): requests unassigned past the SLA → `notifyAdmins` (urgent) + notify customer once more that the office is assigning personally and a refund is available on request (stamp `dispatch.slaBreachedAt`). Refund stays the existing admin action `refundVisitingFee`.
- When the admin assigns (`assignContractor`), make sure the customer gets "A contractor will visit your site" (check whether it already does; `acceptOffer` does at ~line 717).

### Task 3. Contractor agrees to the quote BEFORE the customer sees it — ⚠️ ASK USER FIRST
This changes the contract flow in three apps. Confirm with the user before starting.
**Proposed:**
- Add contract status `pending_contractor` to `CONTRACT_STATUSES`.
- `sendContract` → status `pending_contractor`, notify contractor (not customer).
- Contractor confirms (reuse `confirmContractByContractor`, change its precondition) → status `sent`, notify customer "Your contract is ready" (source `QUOTATION_RECEIVED`).
- Contractor declines (`declineContractByContractor`) → back to office with the note; customer not involved.
- Customer accepts → `createProjectFromPackageContract` immediately (contractor already agreed).
- Customer views (`toCustomerView`, `getCustomerRequest`) must hide `pending_contractor` contracts.
- Contracts already in flight (`accepted` but contractor not yet confirmed) keep working on the old path — no data migration needed, just don't break that branch.
- Frontend: contractor app (confirm screen appears earlier), admin panel (new status label/filter), customer app (no change apart from not seeing pending ones).

### Task 4. Deadlines (SLAs) with alerts and an overdue view
- Settings block `slas`: `visitWithinHours` (48), `quoteWithinHours` (48, from visit report), `payoutWithinHours` (24, from stage approval).
- Cron (15-min): find overdue items, alert once each (stamp fields):
  - Visit not reported in time → `notifyAdmins` + contractor (`SITE_VISIT_REMINDER`). Field: `visit.overdueAlertedAt`.
  - Quote not sent in time → `notifyAdmins`. Field: `contract.quoteOverdueAlertedAt`.
  - Stage approved but payout not released → `notifyAdmins`. Field on ProjectStage: `payoutOverdueAlertedAt`.
- dashboard.service.js: add overdue counts (visits, quotes, payouts) + admin endpoint listing them; show as badges/list in the admin construction dashboard.
- First check what `matching.leadResponseHours` already does so it isn't duplicated.

### Task 5. Customer notifications that are missing
Add notify USER (customer = `project.customerId`, link via the customer project path helper in notify.service.js — export it if needed):

| Where | When | Source | Message idea |
|---|---|---|---|
| stage.service `approveStage` | approver is NOT the customer (supervisor/admin/auto) | `STAGE_APPROVED` | "Stage X approved by our supervisor" |
| stage.service `escalateStaleApprovals` | auto-approve path — make sure it goes via `approveStage` or notify here | `STAGE_APPROVED` | "Stage X auto-approved after N days" |
| stage.service `rejectStage` | rejecter is NOT the customer | `STAGE_DELAYED` or `PROJECT_STATUS` | "Stage X sent back for rework: reason" |
| stage.service `releaseStagePayout` | real release (not `alreadyReleased`) | `PAYMENT_RELEASED` | "₹A released to contractor for stage X. In escrow: ₹B" |
| project.service `verifyProjectFundPayment` | payment verified | `PROJECT_STATUS` | "₹A received and held safely in escrow" |
| project.service `holdProject` / `resumeProject` / `cancelProject` | each | `PROJECT_STATUS` | with reason |
| project.service `reassignContractor` | done | `PROJECT_STATUS` | "Your project has a new contractor: name" |
| handover.service `releaseRetention` | released | `PAYMENT_RELEASED` | "Defect period over, retention released" |
| packageVisit.service `sendContract` | `revision > 1` | `QUOTATION_RECEIVED` | "Revised quotation (R2): total changed by ±₹X" |

Also check the webhook path for funding (if any) so payment-received isn't sent twice.

### Phase 1 verification
- `node --check` every changed file.
- Run `Backend/scripts/verify-construction-booking-flows.js` against a **local/dev** DB only (read it first; ask before running anything touching a shared DB).
- Manually walk: book → all decline → wave 2 → wave 3 → admin; quote → (task 3) → accept → fund → submit → approve → payout; check customer inbox at each step.
- Frontend: `npm run build` in Frontend (after the malware check) and lint changed files.

---

## PHASE 2 — complete the construction flow

### Task 6. Change orders (variation orders)
**Now:** none (removed); project price frozen in `agreedValue`.
- New model `models/projectVariation.model.js`: `projectId`, `number` (VO-1…), `raisedBy {type: customer|contractor|admin, id}`, `reason`, `kind: add|deduct`, `lineItems` (same shape as quotation lines, from the rate card), `gstPercent` (from project), `subtotal/gstAmount/total` (server-computed — reuse the line maths from `computeQuotation`, extract a helper), `daysImpact`, `status: draft|pending_customer|approved|rejected|cancelled`, `stageId`, timestamps, actor fields.
- Flow: contractor or admin raises → admin reviews/prices (contractor-raised ones are `draft` until admin sends) → customer approves/rejects → on approve (`add`): create a new ProjectStage "Variation VO-n" with amount = total, customer funds it via the existing fund flow, then it runs the normal stage lifecycle.
- Project: add `variationValue` (approved adds minus deducts). Contract value = `agreedValue + variationValue`. **Read `reconcileProjectMoney`, `getProjectMoney`, paymentSchedule.service.js and commission.service.js first** and update every place that treats `agreedValue` as the total. `agreedValue` itself stays frozen.
- `deduct`: only allowed against stages not yet released; reduce that stage's amount, refund any excess escrow through the existing refund path. If this gets complicated, ship `add` first and ask the user about `deduct`.
- Routes/controllers/validators for customer, contractor, admin; notifications both ways; screens in all three apps (list on project page, detail with lines, approve/reject).

### Task 7. Show what changed between quotation revisions
- In `sendContract`, when `revision > 1`, diff against the previous revision (check what the revisions schema at ~line 156 of packageRequest.model.js stores; add `lineItems`/`total` to it if missing): lines added, removed, qty/rate changed, total delta. Store `contract.changesFromPrevious`.
- Customer contract screen: "What changed" section. Also used by the Task 5 revision notification.

### Task 8. Weekly progress summary to the customer
- Cron weekly (Monday 09:00 IST) for `active` projects: stages progressed this week, latest submission photos count, overall %, money from `getProjectMoney` (paid in, escrow, released, balance), next stage + target date, delays.
- Notify USER `PROJECT_STATUS` with a link to a new "Weekly update" view (customer project page) that renders the same data live.
- Setting `notifications.weeklyDigestEnabled` (default true).

### Task 9. Inclusions / exclusions on the contract
- Contract fields `inclusions: [String]`, `exclusions: [String]`. Prefill from the package (check if the package model has an includes list) and a default exclusions list in quotation settings.
- Admin quote builder inputs; customer contract screen; the PDF in quotationDocument.service.js.

---

## PHASE 3 — later (plan only, confirm with user before starting)
- Upgrade options per quote line (alternative spec + price difference, customer picks before accepting).
- Quoted vs actual: link material deliveries / stage submissions to quotation lines and show "quoted 4.2 t, delivered 3.1 t".
- WhatsApp channel for money and approval notifications (needs a provider — outside the module, ask user).

## Order
Task 5 → 1 → 2 → 4 → (ask) 3 → 7 → 9 → 8 → 6. Small, low-risk notification work first; change orders last because they touch the money logic.
