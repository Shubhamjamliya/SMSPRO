# Material supply and suppliers — implementation plan

Written 2026-12-25 against branch `construction`, commit `b90e1f4`. 

**Status (2026-12-25):** all four phases are built. Phases 1–3 are `b860f8b`, `b99a5e9` and `a0617c4`; Phase 4 (Tasks 9–12) is the commit after them.

Checks, all on a throwaway local database: `verify-construction-material-supply.js`, `-supplier-orders.js`, `-supplier-app.js` (real HTTP), `-supplier-bookings.js` and the existing booking-flow script. The main admin, contractor, customer and supplier screens were clicked through in a browser. Not tried in a browser: uploads, the map, push notifications and supplier self-registration.

On a customer's booking, supplier prices include GST, because the booking's own prices are all-in. On a project, amounts are compared before GST.

D4 was built as a choice: when a project is cancelled, the office enters how much to keep for delivered material, up to what the customer was charged for it.


Search by function name. The ground rules in `IMPLEMENTATION_PLAN.md` also apply here.

## What we are building

1. In the site report and quotation, say **who supplies each material**: contractor, company (us) or customer.
2. Pay the contractor only for their part when the company supplies the material.
3. Keep a list of **material suppliers** and send them orders, by hand at first.
4. Give suppliers their own login: a fifth card in the partner app.
5. Send customers' material bookings to nearby suppliers who sell those materials.

"Supplier" is used everywhere, never "seller": the Seller App is quick commerce and stays separate.

## How it works today

- Rate card items and quotation lines have a `costType`: `material`, `labour`, `composite` (work with materials) or `other`. Nothing says who supplies the material.
- The site report lists materials with quantities and no price.
- `sendContract` → contractor confirms (`pending_contractor`) → customer accepts → `createProjectFromPackageContract`. AMC skips the contractor step.
- The contractor is paid **the whole stage amount** less retention and commission (`approveStage`, `releaseStagePayout`).
- `releaseRetention` pays the contractor **everything still held** on the project.
- A material booking goes `new → quoted → accepted → dispatched → delivered`. The office does every step. **No payment is taken or recorded.**
- `MaterialsCheckout.jsx` collects a map pin but does not send it, and `MaterialRequest.delivery` has no place for it.

## Admin settings: what the office controls

Everything below is changed from the admin panel, with no new release. Each phase ships its own settings **and their screen**; a setting nobody can edit does not count as done.

### New settings section `materialSupply`
Page "Material Supply" beside "Quotation Setup".

| Setting | Default | Phase |
|---|---|---|
| Company can supply material (on/off, per project type) | Off | 1 |
| Customer can supply material (on/off, per project type) | Off | 1 |
| Who supplies by default, per project type | Contractor | 1 |
| Contractor may suggest a supplier in the site report | On | 1 |
| Discount on a mixed job: shared, or carried by the company (D1) | Shared | 1 |
| Contractor sees the price of company material (D2) | Off | 1 |
| Commission also counts company material (D3) | Off | 1 |
| Quotation terms for each kind of supply (contractor / company / customer) | Built-in text | 1 |
| Low-money warning before an order: % of the order that must be funded | 100% | 2 |
| Smallest margin before a warning | 0% | 2 |
| Delivery photo required | On | 2 |
| Reasons for a short, damaged or rejected delivery | Built-in list | 2 |
| Order terms and WhatsApp message, with fill-ins such as `{orderNumber}` and `{items}` | Built-in text | 2 |
| Suppliers can register themselves; approval is always by the office | Off | 3 |
| Documents a supplier must upload | GST certificate | 3 |
| Send customer bookings to suppliers | Off | 4 |
| Search distance (km) | 10 | 4 |
| How many suppliers to ask, and rounds before it goes to the office | 5 and 2 | 4 |
| Hours a supplier has to reply | 2 | 4 |
| How replies are sorted: price, distance or delivery date | Price | 4 |
| Advance a customer pays on a material booking | 0% | 4 |

Default terms today say "the contractor is responsible for materials and labour unless stated otherwise". That is wrong on a company-supplied job, so the terms follow the kind of supply.

### Lists the office manages
- Already there, reused: materials, brands, categories, units, rate card, payment stages, commission per project type.
- New: suppliers, and which materials, brands and area each one covers.

### Rules for every setting
- **Frozen when used.** A quotation copies the settings it was made with, and the project copies them from the quotation. Changing a setting affects new quotations only, never an agreed price or a contractor's pay.
- **Checked on the server** for limits and sensible combinations, e.g. the default supplier must be switched on.
- **Recorded** in the Activity Record: who changed what, and the old and new value. `updateSettings` already does this.
- **Switched off means hidden** in all apps, and refused by the API. Work already under way can still finish.
- Money settings (discount, commission, contractor's price view, margin, advance) need `construction::payments`; the rest need `construction::settings`.
- The contractor, customer and supplier apps get only the settings they need. Commission and margin settings are never sent to them.

### Not settings, on purpose
These protect money and privacy, so no switch can turn them off:
- Totals are worked out on the server, and the parts always add up to what the customer pays.
- Old projects keep the pay they were agreed on.
- Suppliers never see the customer's price or your margin, and see customer contact details only once the order is theirs.
- The office approves every supplier.

### Code
- `models/constructionSettings.model.js` (new section), `validators/settings.validator.js`, and `SECTIONS` in `services/settings.service.js`.
- `getSettings` must fill in defaults for `materialSupply` the way it does for `quotation`, because the saved settings row predates it.
- New page `admin/pages/MaterialSupplySettings.jsx`, its route and sidebar entry.

## Decisions needed from the owner

Each has a suggested answer. D1–D3 are now settings, so only their **starting value** needs confirming. The others can wait for their phase.

| # | Question | Suggested answer | Needed for |
|---|---|---|---|
| D1 | Discount and contingency when the company supplies material: who carries them? | Shared in proportion to each side's lines | Phase 1 |
| D2 | Can the contractor see the customer's price for company-supplied material? | No. They see item and quantity, and their own earnings | Phase 1 |
| D3 | Is commission charged on company-supplied material? | No, only on the contractor's part | Phase 1 |
| D4 | Project cancelled after the company bought material: who pays? | Customer pays for material already delivered; the rest is refunded | Phase 2 |
| D5 | May we make the small changes outside construction listed in Phase 3? | Yes, additions only | Phase 3 |
| D6 | How does a customer pay for a material booking? | Office records the payment first; online payment later | Phase 4 |
| D7 | May the supplier phone the customer? | Only the chosen supplier, after the customer accepts | Phase 4 |

---

## PHASE 1 — who supplies the material, and correct contractor pay

Not for AMC. AMC projects must behave exactly as before.

### Task 0. Settings first
- Add the `materialSupply` section with its Phase 1 settings, and the admin page.
- With both switches off, the module behaves exactly as today. That makes it safe to release and turn on for one project type at a time.

### Task 1. Site report: suggested supplier
- `siteMaterialSchema`: add `suggestedSupplier` (`contractor | company | customer | ''`, default `''`). Add it to `materialSchema` in `validators/packageVisit.validator.js`.
- Contractor report form: an optional "Who should supply this?" choice on each material. It is only a suggestion.

### Task 2. Quotation: the office decides
- `quoteLineSchema`: add `suppliedBy` (`contractor | company`, default `contractor`). Old lines have no value and mean `contractor`.
- `contractSchema`: add `customerMaterials` (description, unit, quantity, specification; **no price**), `contractorValue` and `companyMaterialValue`. Put the same fields in `quoteRevisionSchema` and `revisionSnapshot`.
- Admin quotation builder: one switch for the whole job (contractor / company / customer), plus a choice on each material line. Start from the contractor's suggestions.
- Rules checked on the server:
  - Only `material` lines can be company-supplied. A `composite` line must first be split into material and labour, because its rate mixes both.
  - Choosing "customer" moves the line to `customerMaterials`, so it is never charged.
  - A lump-sum quotation has no lines, so it is always contractor-supplied.
  - The contractor's part must be more than zero.
- `computeQuotation` (still pure, still server-side):

  ```
  ratio                = contractor lines total / subtotal
  contractorValue      = round2(total x ratio)
  companyMaterialValue = total - contractorValue
  ```

  Discount, contingency and GST are therefore shared in proportion (D1). With no company lines the ratio is 1 and nothing changes.
  If the discount setting is "carried by the company", work out `contractorValue` from the contractor's lines without the discount, and refuse the quotation if that is more than `total`.
- Copy the settings used (discount rule, commission rule, price view) onto the quotation, then onto the project.
- The builder shows three figures: customer pays, contractor's part, company material.

### Task 3. Contractor pay
- Project: add `contractorValue` and `companyMaterialValue`, frozen in `createProjectFromPackageContract`.
- Stage: add `contractorAmount`, set in `buildStages` in proportion, with the last stage corrected so the amounts add up exactly. `stage.amount` stays what the customer pays.
- One helper, `contractorAmountOf(stage)`: returns `contractorAmount`, or `amount` when it is missing. **Old projects have no value and keep today's pay.**
- Places to change:

| Where | Change |
|---|---|
| `stageCommission` | Work from the contractor's amount. For a `fixed` rule, divide by `contractorValue`. If the project's copied setting counts company material, work from the whole stage as today |
| `approveStage` | Retention and the "nothing is payable" check use the contractor's amount |
| `releaseStagePayout` | See the formula below |
| `resolveDispute` | On a stage dispute, the contractor's share cannot exceed `contractorAmountOf(stage)`. Add an "amount to company" for material, so a split still accounts for all the frozen money |
| `earnings.service.js`, `dashboard.service.js` | "Payable" uses the contractor's amount |
| `project.controller.js`, `getProjectForContractor`, `getProjectMoney` | The contractor sees their own amounts |
| `paymentLedger.model.js` | Add `companyMaterialAmount` beside `commissionAmount` on the payout row |
| `reconcileProjectMoney` | Check it still balances; no change expected |

  Payout of one stage:

  ```
  leaves the project's holding = stage.amount - retained
  company material             = stage.amount - contractorAmount
  contractor is paid           = contractorAmount - retained - commission
  ```

  The company's material money must leave the holding **with the stage**. If it stayed behind, `releaseRetention` would pay it to the contractor at the end.

**Example** (no GST, 10% commission, 5% retention, a 30% stage of a ₹10,00,000 job with ₹6,00,000 company material)

| | Amount |
|---|---|
| Customer pays for the stage | ₹3,00,000 |
| Company material | ₹1,80,000 |
| Contractor's part | ₹1,20,000 |
| Commission (10%) | ₹12,000 |
| Retention held (5%) | ₹6,000 |
| **Contractor is paid now** | **₹1,02,000** |

### Task 4. What each person sees
- **Contractor:** "You will earn ₹X" before confirming, and "Supplied by the company" with no price on those lines (unless the setting shows it). Cover `contractorDetailView`, the `sendContract` message, stages, project pages and quotation changes. Removing the price only on the screen is not enough: take it out of the API answer.
- **Customer:** their total, who supplies what, and a "You will buy" list. They never see the contractor's earnings or commission. Same on the quotation PDF.
- **Admin:** everything.

**Phase 1 is done when**
- An old project and a new contractor-supplied project pay exactly the same as before.
- The example above gives exactly those figures, through to retention release, with nothing left over.
- Stage amounts and contractor amounts both add up exactly on odd totals (e.g. ₹10,00,001 over 3 stages).
- Dispute, contractor change and cancellation work on a mixed project.
- AMC is unchanged.
- The contractor's API answers contain no company material price while that setting is off.
- With both switches off, nothing has changed anywhere.
- Changing any setting leaves existing quotations and projects untouched.

---

## PHASE 2 — suppliers and orders, sent by hand

### Task 5. Supplier list
- New `models/materialSupplier.model.js`: business name, owner, phone, GST number, address, `baseLocation` (lat, lng, city, area), `deliveryRadiusKm`, `materials` (ids of `ConstructionMaterial`), `categories`, `brands`, bank details, `status` (`pending | approved | rejected`), `isActive`, soft-delete and actor fields.
- Admin page "Suppliers": add, edit, approve, switch off, search by material or area. Reuse `ComboBox`, `BrandLogo` and `BaseLocationField`.
- Permission: the existing `construction::settings` key, same as materials. Buying prices, margins and payments need `construction::payments`.

### Task 6. Supplier orders
- New `models/supplierOrder.model.js`, used for projects **and** customer bookings:
  - `number` (SO-…), `supplierId`, `source` (`project | material_request`) with its id
  - `items`: source line, name, brand, unit, quantity, `buyRate`, amount
  - transport charge, GST, total, delivery address and date
  - `status`: `draft → sent → confirmed → dispatched → delivered`, or `rejected` / `cancelled`
  - `receipt`: quantity received, short or damaged, photos, who confirmed
  - `payments`: amount, date, method, reference; paid, part-paid or unpaid is worked out from these
- Project page: a "Company materials" list showing needed, ordered and received for each line.
- One line can be split over several orders and suppliers. Never allow more than the remaining quantity without a reason. Check this in the database write, so two people cannot order the same material.
- Send: an order PDF (same method as `quotationDocument.service.js`) and a ready-written WhatsApp message. The office presses send, then marks it sent.
- Warn, but do not block, when the money funded on the project does not cover the order.
- Paying a supplier is a record only. It never touches the contractor's wallet or the project's holding.

### Task 7. Receiving, cancelling and profit
- The contractor confirms what arrived, with photos, and reports short or damaged items. The office is alerted.
- Contractor changed mid-project: received material stays with the project, and the new contractor sees the list.
- Project cancelled: show open orders and delivered material, and settle by D4 before `cancelProject` refunds the rest.
- Profit per job for the admin: material charged − material bought + commission. Compare amounts without GST.

**Phase 2 is done when** one project can order from two suppliers, receive a short delivery, reorder the balance and show the right profit.

---

## PHASE 3 — Material Supplier login (needs D5)

### Task 8. Supplier app
- Route `/material-supplier/*`. **It must not start with `/seller`**: `axios.js` and `AuthContext.jsx` treat every such address as the quick commerce seller.
- Screens in `Frontend/src/modules/construction/supplier/`: login (phone and OTP), registration, status, orders, order detail, my materials, payments, profile.
- The supplier can accept or reject an order, mark it dispatched with vehicle details and upload a bill. A supplier without the app still works: the office does these steps.
- API under `/construction/supplier/*`, with its own guard modelled on `contractorGuard.middleware.js`. Every query is limited to the signed-in supplier.
- The supplier never sees the customer's price, the margin or other suppliers.

### Files outside construction (additions only)

| File | Addition |
|---|---|
| `Frontend/src/modules/common/pages/VendorAppsScreen.jsx` | Fifth card |
| `Frontend/src/app/routes.jsx` | `/material-supplier/*` route |
| `Frontend/src/core/api/axios.js` | Supplier token, and API and page matching |
| `Backend/src/core/auth/auth.service.js` | `MATERIAL_SUPPLIER` role |
| `Backend/src/core/notifications/` (`firebase.service.js`, `notification.service.js`, `models/notification.model.js`) | Supplier as someone who can be notified |

Check each file again before starting; login may need one or two more.

**Phase 3 is done when** a supplier can log in and complete an order, and the logins and logouts of the other four partner apps still work.

---

## PHASE 4 — customer bookings go to nearby suppliers

### Task 9. Save the location
- Send the pin that `MaterialsCheckout.jsx` already collects. Add optional `delivery.lat` and `delivery.lng` to the model and validator. Older bookings fall back to pincode, then city.

### Task 10. Ask suppliers for a price
- New `models/supplierEnquiry.model.js`: one per booking and supplier, with the items asked for, `expiresAt`, and the reply (available or not, rate per item, transport, delivery date).
- New `services/supplierDispatch.service.js`. Follow the pattern in `packageDispatch.service.js` (distance, limits, expiry), but keep it separate so contractor matching is not touched.
- Match suppliers who are approved, active, sell the item and deliver to that address. Different items can go to different suppliers.
- On/off, distance, number of suppliers, rounds and reply time all come from the Phase 4 settings above.
- Before the customer accepts, suppliers see only items, quantity and area. No name, phone or full address.
- Nobody found, or nobody replied in time: alert the office, which carries on by hand as today.

### Task 11. Choose, quote, confirm
- Admin compares replies side by side and picks a supplier for each item, then sends the customer quotation with the existing `sendMaterialQuotation`. Show the margin and warn if it is a loss.
- The customer accepts → create the supplier orders (Task 6) → tell the chosen suppliers → close the other enquiries.
- Supplier backs out: offer the order to the next best reply. The customer's accepted price does not change.
- With several suppliers, the booking is `dispatched` when the first order leaves and `delivered` only when all have arrived.

### Task 12. Customer payment (D6)
- Record payments on the booking: amount, method, date, reference. Show paid and due to the customer and the office.
- Warn before confirming a supplier order when nothing has been paid.

**Phase 4 is done when** a cement and steel booking goes to two suppliers, is quoted, accepted and delivered, and a booking with no supplier nearby still works by hand.

---

## PHASE 5: Supplier price list

A supplier keeps their own price for each material they sell. The office checks it before it is used. Off until switched on.

**Two prices, never mixed.** The supplier's price is what the company pays. The customer's price stays on the material and only the office changes it. The supplier never sees the customer's price; the customer never sees the supplier's.

| Step | Rule |
|---|---|
| Supplier enters or changes a price | Waits for approval. The old approved price stays in use meanwhile |
| Small change | Approved by itself when within the admin's limit of the last price a person approved, so many small steps still get checked. 0 = check everything |
| First price of an item | Always checked by a person |
| Office approves | It approves the price it saw. If the supplier changed it since, it must look again |
| Office rejects | With a reason, which the supplier sees |
| Price gets old | After the admin's number of days it is not used until the supplier confirms it. They are reminded once |
| Customer books | A nearby supplier with a current price for everything they sell on the booking is answered from the list at once. Others are asked as before |
| Customer accepts | That order's price is fixed, as before |

The price is for one unit, **with GST and delivery** inside the supplier's own delivery distance, so it compares directly with a booking's price.

**Office buying price.** `buyingPrice` on each material (optional): what the company is ready to pay, with GST and delivery. It is used for a supplier with no usable price of their own: none entered, first one waiting or rejected, too old, or stopped. The supplier sees it and may send their own price or decline the order; until they answer, the office sees "not confirmed". It is hidden by default in the model, so customers and contractors can never receive it.

- New `models/supplierPrice.model.js` (one row per supplier and material), `services/supplierPrice.service.js`.
- Settings in `materialSupply`: `supplierPriceList` (false), `supplierPriceAutoPercent` (0), `supplierPriceValidDays` (7, 0 = never too old).
- Supplier app: a **Prices** tab. Admin: a **Supplier Prices** page beside Suppliers. The Suppliers page says how many are waiting (a menu badge needs a line in the shared sidebar file).
- Seeing and deciding prices needs the payments permission.

**Phase 5 is done when** an approved price answers a booking by itself, a waiting, rejected or old one does not, and with the switch off nothing has changed.

---

## PHASE 6: First supplier to accept

Off until switched on. **Do not switch it on for customers before step 2 or an advance is set:** without either, suppliers deliver before anybody has paid.

1. **First to accept (built).** The checkout asks the server whether this basket can have a fixed price at this address: every item needs a nearby supplier whose usable price leaves the minimum margin. If so the customer sees one price with GST and delivery and books it; otherwise the booking is quoted as always. The booking starts as `accepted`, and once the advance (if any) is in, all those suppliers are offered it. Each item goes to whoever takes it first, and what nobody takes in time goes to the office.
   - "First" is decided by the supplier order's own transaction, which never lets a booking be over-ordered.
   - Files: `models/supplierOffer.model.js`, `services/firstAccept.service.js`. Settings: `firstAccept`, `firstAcceptMinutes`, `firstAcceptMaxTotal`.
2. **Online payment** by the customer for a material booking.
3. **Delivery OTP and supplier wallet (built).** Off until switched on: `deliveryOtp`, `supplierWallet`, `walletHoldHours` (24).
   - A booking's order placed while codes are on gets a 6-digit code, shown only to the customer. The supplier enters it with what arrived. Five wrong tries lock it until the customer asks for a new one. The office can confirm with a reason.
   - A wallet credit is a payment on the supplier order marked `wallet`, so it can never be paid twice. Only good goods, less anything paid by hand; all of a booking's supplier payments stay within what the customer has paid. A struck-out customer payment takes credit back.
   - Money can be taken out after the waiting time. The customer can complain during it, which holds the money until the office decides.
   - Project orders are unchanged: the site confirms them and the office pays by hand.
4. **Withdrawals (built).** The supplier asks (Payments screen), the office approves, pays the bank by hand and enters the reference (Supplier Withdrawals page). New or changed bank details must be marked checked first.

Files: `services/supplierDelivery.service.js`, `services/supplierWallet.service.js`, `models/supplierWithdrawal.model.js`; checks in `scripts/verify-construction-supplier-wallet.js`. All inside construction: the core wallet and payment code are not used.

---

## Later, not now
- Choosing the supplier automatically.
- Online payment for material bookings, and automatic supplier payouts.
- Supplier ratings.
- Turning a "You will buy" list into a material booking with one tap.

## Testing
- Use a throwaway local database. **Never `Backend/.env`**: it points at the live remote database with live keys.
- Run `npm run test:construction-booking` before and after each phase. Add mixed-supply cases to that script.
- Test the money in `computeQuotation` and `stageCommission` first; they need no database.
- Build the frontend and click through the admin, contractor and customer screens.

## Order and links to the other plan
1. Phase 1 → 2 → 3 → 4. Phase 1 is a must before any company-supplied project goes live.
2. If selling material to customers is more urgent, Tasks 5 and 6 (for bookings only) and Phases 3–4 can come before Phase 1.
3. Task 6 (change orders) in `IMPLEMENTATION_PLAN.md` changes the same money code. Do it after Phase 1 here, and give its lines `suppliedBy` too.
4. Commit after each task. Ask before every push or deploy.
