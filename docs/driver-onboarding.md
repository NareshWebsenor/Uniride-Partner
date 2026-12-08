# Module 3 — Driver Onboarding

[Module index](starter-setup.md) · [Module 2 — Auth Flow](auth-flow.md)

Status: API-driven registration form, document upload, vehicle catalog and submit
are integrated. Live-account completion is unverified. The original standalone
onboarding screens remain in the repository as inactive preview code.

## Active flow

Module 2 handles email sign-up, 4-digit email OTP, conditional phone + 4-digit
phone OTP (`phone_required: true`), and Create password. It then opens
`DriverRegistrationScreen`:

1. Company Vehicle (`fleet_partner`) or Own Vehicle (`own_vehicle`) → Continue
   saves `/drive-mode`. Invitations open by signing up with the invited email;
   there is no invitation code screen or endpoint.
2. Separate Services screen: Ride Booking and Chauffeur Service checkboxes;
   one or both required before Continue.
3. Separate Work Preference screen: Staff (`salary`), Hybrid
   (`salary_commission`), Freelancer (`freelance`). Own Vehicle hides Staff and
   switching from Company clears a previous Staff selection. Continue saves both
   preference screens together via `/preferences`; errors keep this screen open.
4. `GET /v1/driver-registration/driver-fields` loads enabled driver `fields` and
   prefills `answers`. A checklist groups them into separate category detail
   screens; correction reason remains visible.
   Category order follows first appearance; field order within each category is
   preserved. Both field GETs send `X-Driver-Invitation: <registration token>`; all calls
   send `X-Uniride-Workspace`. Detail Submit validates/saves locally and returns
   to the checklist; checklist Continue opens Terms & Privacy directly (no details review list).
   Consent stays above Back/Continue; Continue requires “I agree” and uses the
   existing driver submit and fleet-required routing. Legal links retain the
   existing unavailable message until destinations are configured.
5. Agree → `POST /v1/driver-registration/driver-fields/submit` sends
   `{ token, answers, accept_terms: true }`. Only current enabled keys are sent;
   verified email/phone and vehicle data are excluded.
6. Follow the submit response, not the local drive-mode snapshot:
   - `fleet_required: false`, `state: pending_review`: Company/Fleet Partner
     opens Home with a pending account without any vehicle GET/submit.
   - `fleet_required: true`, `state: invited | changes_requested`: keep the
     invitation and load `GET /v1/driver-registration/vehicle-fields`.
7. Own Vehicle opens its category checklist. Vehicle Model opens separate
   Type → Brand → Model → Category screens with two-column image cards and
   Continue. Back returns one selection step; changing type/brand/model clears
   dependent selections. The final input screen contains fuel, registration number,
   returned basic/detail fields and amenities. Missing catalog images use an icon. Each returned document and images group has its own
   detail screen. Detail Submit saves locally; checklist Submit sends the whole
   vehicle via
   `POST /v1/driver-registration/vehicle-fields/submit` with `{ token, vehicle }`.
   Only `pending_review` success opens Home with a pending account.

Deployment prerequisite: backend migration `0040_driver_fields_step.sql` and
backend deployment are still local-only (confirmed 2026-12-04). App integration
uses the new endpoints exclusively; no fallback to the old sequence. Live
verification remains pending deployment. Login/registration resume also reads
`driver-fields` for password/phone/status before selecting the appropriate screen.

The admin makes final service/work assignments on approval. These screens express
preferences, not final employment. Normal approval activates the account and adds
an Own Vehicle to the fleet automatically. Driver signs in with the existing app
password. Legacy invitations without a password may still require activation.

## Category detail screens

`RegistrationCategoryScreen.tsx` uses the existing onboarding layout, dynamic
renderers, theme and Zustand draft. Category selection is screen-local presentation
state with header/hardware Back returning to the checklist; leaving the checklist
uses the registration flow's existing Back behavior. The old preview-only store,
fixed document pages and bank form are not activated.

- Driver categories: Personal details, profile photo, each returned document
  family, bank and payment details. Unknown fields remain in Personal details.
- No returned fields means no category row/detail. Disabled fields, verified
  contact inputs and dedicated terms keys do not create categories.
- Bank appears only for returned bank fields; current `bank_account` remains one
  text input. Account holder, account number and IBAN are never invented. Bank
  belongs before driver submission because its answers belong to that endpoint;
  there is no unconditional third-stage bank form after vehicle submission.
- Vehicle Model always includes the fixed API-required choices; optional vehicle
  document/image categories exist only when returned in `form`. No front/back
  upload controls are invented when only one file part is returned.
- Detail Submit validates only that category and waits for local draft persistence.
  A storage failure stays on the detail screen and shows the existing save error.
  It never submits the application; file uploads still happen when a file is chosen.
- Completed rows reflect valid filled/prefilled answers or a locally submitted
  optional section. Edits invalidate completion when their current values fail
  validation. Optional empty categories do not block final submission. The
  progress segments represent actual categories, not a hard-coded three steps.
- The checklist routes invalid sections back to their detail screen. Final driver
  and vehicle submissions still revalidate all of their respective fields.
- Empty uploads use dashed camera tiles (larger for profile photo). Selected images
  stay inside the same tile, with a top-right delete icon and no filename row.

## Schema and validation

`RegistrationFields.tsx` renders text, email, telephone, number, date, select,
checkbox, address and file controls from `fields`. Labels/options are backend
content. Verified email is read-only. Numeric answers remain strings; selects
preserve the exact option text; required checkboxes must be true.

The client enforces required values, lengths, digit counts, numeric limits and
patterns; server `patternMessage` is shown unchanged. Date keys containing
`expiry`, `expires_on` or `valid_until` cannot be in the past. Ordinary dates allow past dates.
Address answers require line1, city and an uppercase ISO alpha-2 country; postcode
stays text. Unknown field types fail closed instead of being silently submitted.

Validation runs on Continue and final submit. Editing an answer immediately clears
that field's previous validation error, including dates, selections, addresses and
successful uploads. Vehicle edits clear displayed errors; Submit revalidates
and submits the changed vehicle. Invalid or cleared values are checked again on
the next Continue, so hiding a stale error never bypasses submission validation.

Only enabled schema keys cross the submit boundary, excluding phone/mobile and
verified contact keys, which are handled by Module 2's dedicated phone endpoint.
Other generic `tel` fields render and validate normally.
First/last name and agreement from the preserved entry screens prefill matching enabled keys when the
server has no value. They are not injected if the workspace omits them. No live
workspace schema has been inspected yet.

## Uploaded documents

Each file uploads first to `POST /v1/driver-registration/files` with
`X-Driver-Invitation` and the supported MIME as Content-Type. The service sends raw
bytes, not multipart. Accepted types: JPEG, PNG, WebP and PDF; maximum five MB.
The server enforces ownership, actual file bytes and the 100-upload/application
limit. A successful returned filename becomes the answer; local URIs are not
submitted as filenames and files are never marked externally verified by the UI.

`RegistrationFileField.tsx` keeps the field title visible above one dashed box.
Empty document fields use Upload front (Upload back where the returned key names
that side), camera icon and picker hint. Profile photo uses its own upload title.
The upload box opens one source sheet with Camera, Gallery and Files; no separate
document button appears outside it. Files accepts images/PDF for documents and
images only for profile/vehicle photo fields, using the existing upload validation.
Selected JPEG/PNG/WebP files display inside that box during upload (with a loading
indicator) and remain there after API success
with `resizeMode="contain"` and clipped boundaries. Delete sits at the top-right,
clears the answer/expiry and hook retry/error state, and restores the empty tile.
It removes the form selection, not the stored server file. Each field uses its own
answer and only resolves preview metadata for its current server filename.

`useRegistrationUpload` copies Files-provider selections to app cache using the
already installed picker (`keepLocalCopy`); camera/gallery paths come from the
installed image picker. Only after upload success does it register `{ uri, mime }`
in the existing Zustand registration store, scoped to the invitation. This map is
memory-only, separate from persisted answers and API payloads; category remounts
keep previews, and terminal submission/clearing registration clears the map.
Deletion does not remove shared cached metadata that another field may reference.
Temporary cache files remain OS-managed; no new filesystem dependency was added.

PDF uploads render a document indicator inside the box. A server-only restored
answer, expired cache URI or image load error renders an uploaded/preview-unavailable
fallback, still deletable. The backend returns only a filename, not an authorized
download URL: the client never invents a public file URL. After process restart,
image previews require reselecting the file or a future backend download contract.
Required validation and any returned expiry requirements remain unchanged.

Camera/gallery compresses photos to roughly 1600px at 0.7 quality. JPEG, PNG, WebP
and PDF remain capped at five MB; profile/vehicle-image fields still reject PDFs.
Files-provider MIME and size are checked before copying; raw bytes are checked by
the existing binary upload service. Failed/cancelled uploads do not commit an answer
or a successful preview. Uploading blocks submit, repeated picks and deletion.
The user-approved iOS camera/photo-library usage descriptions are now in
`ios/UniRidePartner/Info.plist`, with English/Hindi/Spanish `InfoPlist.strings`
resources registered in the existing Xcode project; rebuilding iOS is required.
The inactive preview-only `UploadField` also uses contained images/top-right delete
and the same supported formats/five-MB limit, without introducing an API call.

## Own vehicle branch

`vehicle-fields` returns active types/brands/models/fuel types/categories,
`amenities`, and the admin's `form`. An empty
`form: []` is authoritative: no default documents/colour/year are added.

`RegistrationVehicle.tsx` and the document/photo helpers render the schema:

- Always: model, category and registration number (2–20 characters, uppercase).
  Type/brand are inferred from model and excluded from the payload.
- Fuel is required when the chosen model has options; otherwise its screen hides.
- Basic `color` → `colour`, `manufacturing_year` → integer `year` (1950–next year),
  `images` → up to ten uploaded JPEG/PNG/WebP names.
- Each document renders only its listed `parts`; required fields show `*`.
  Required documents need every listed part. Optional documents may be skipped;
  once started, all parts except issue date and authority are required. Clear
  document lets a driver skip an optional block. Expiry cannot be in the past.
- Details use their schema keys; `current_km` is a non-negative whole number.
  Insurance policy types use the exact API enum; coverage amount is numeric.
- Colour is at most 40 characters; VIN is 17 permitted letters/digits; chassis
  and engine numbers are at most 30 characters. Amenities allow up to 50 IDs.

`buildVehicle` allowlists against the current schema, excluding removed fields,
unknown/stale document parts and legacy `answers`. Vehicle choices are submitted
only after driver submission permits the vehicle step. Catalog images use the API origin and workspace header.
Changed upstream catalog choices clear dependent brand/model/fuel values.

## Drafts, corrections and state

`registrationStore.ts` owns one workspace/origin-scoped AsyncStorage draft:
application identity, email, answers, drive mode, services, work preference,
vehicle and display status.
There is no draft-save API. Tokens are persisted only in Keychain; passwords/OTP never
enter this draft. Files already uploaded remain application-owned on the server.

Draft reuse requires the same application/email and server baseline. Changes to
schema version, driver/vehicle fields, server driver answers or correction reason
replace a stale local baseline. Saving mode/preferences/vehicle does not discard
unsent driver answers when the server baseline is unchanged. Resume with
`driver_fields_submitted: true` and `fleet_required: true` opens the vehicle step;
otherwise it prefills preferences and returns to Services after a saved mode; an unsaved changed mode returns to vehicle choice. Reinstallation can
recover server-held answers/files, but unsent local-only changes are not promised
after app removal. Storage failures are visible and do not pretend a crash-safe
save succeeded.

Each submit revalidates its own fields and builds an allowlisted payload. Driver
submit with `fleet_required: true` retains editing state. If the following vehicle
GET fails, retry fetches vehicle fields without repeating driver submission.
Only the final branch success transitions to `pending_review`. The app saves terminal display state, removes the
consumed registration token and opens `MainStack` (Home, pending account). Terminal local
state discards form/vehicle drafts. 401/409 returns to fresh email verification;
429 blocks actions using the server retry deadline. A failed submission does not
navigate to success or issue a login session.

## Code boundaries

- `interface/driverRegistration.type.ts`: shared API/schema/draft types.
- `service/config.ts`: centralized registration/auth endpoints.
- `service/rest/auth.ts`, `registrationResponse.ts`, `driverClient.ts`: auth API
  functions, schema validation and Axios transport via shared helpers. Raw
  responses are validated before reaching the UI; `driverRegistration.ts` remains
  a compatibility export.
- `hooks/useDriverRegistration.ts`: loading, steps, errors and submission.
- `store/registrationStore.ts`, `service/registrationEntry.ts`: non-secret drafts
  and entry-prefill candidates. `service/driverSession.ts`: secure credentials.
- `components/driverOnboarding/RegistrationFields.tsx`,
  `RegistrationFileField.tsx`, `RegistrationVehicle.tsx`, `RegistrationPreferences.tsx`:
  themed dynamic form and preference controls.
- `utils/registrationValidation.ts`, `registrationVehicle.ts`: validation and
  submit allowlists. `OnboardingLayout` supplies background/scroll/footer behavior.

English/Hindi/Spanish app copy, safe areas, text scaling and existing Light/Dark
palettes remain supported. API labels and user-entered values are not translated
as resource keys. Logs contain event/error codes only, not profile/document data.

## Retained preview screens and unavailable fields

The previous `DrivingPreferenceScreen`, `EarningLocationScreen`,
`ChooseVehicleTypeScreen`, `ProfileScreen`, individual document/model screens and
`BankDetailsScreen` are preserved but are not the active API registration path.
Their `driverOnboardingStore`, local-completed flags and old year/bank validation
describe the inactive preview only. Their upload limit is now also five MB; they
must not override the active API schema or submission requirements.

The user requested preserving product fields/screens. City, referral and bank
fields need an enabled workspace form schema or an explicit backend endpoint/
payload. They are not currently hard-coded into API submission, and no bank
verification is claimed. Module 2 creates the password through `/password`; resumed applications use
`/driver-fields.password_set` to skip that step once complete.

Legacy Menu document/vehicle preview sources are separate from this integration;
authenticated document downloads and live profile/vehicle retrieval need their
own driver endpoints. This change does not claim that uploading registration
papers populates every Menu screen with verified backend data.

## Verification

2026-12-04 contained-preview update: 127/127 focused API/upload/draft/UI tests
pass across six suites. Coverage includes provider cache copies, filename-only
callbacks, upload-in-progress state, image containment, independent delete/reset,
category remount, invitation isolation, PDF fallback and unreadable local URIs.
Full suite before the final loading-overlay refinement: 440 passed, eight failed
in the same seven unrelated logout/UI/biometric/Firebase suites. Type-check still
reports only the existing TextArea/CardImageComponent errors; `git diff --check`
and plist/project/localized-resource syntax validation pass.

Native build attempted (exit 65):

```sh
xcodebuild -workspace ios/UniRidePartner.xcworkspace -scheme UniRidePartner \
  -configuration Debug -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath /tmp/uniride-preview-ios CODE_SIGNING_ALLOWED=NO build
```

The existing workspace lacks `ios/Pods/Target Support Files/Pods-UniRidePartner/Pods-UniRidePartner.debug.xcconfig`
and associated file lists. `bundle exec pod install --deployment` first hit the
system-Ruby Bundler mismatch; retry with installed Ruby 3.2/Bundler 2.7.1 then
reported missing locked gems (including CocoaPods 1.15.2). No dependency versions
or signing settings were changed. This is an environment/dependency blocker,
not a compiler failure introduced by the permission strings. iOS runtime preview
verification remains pending a working Pods environment. The Android emulator
was on a registration-request error screen during this task; a live upload preview
was not claimed as visually verified.


2026-12-04 category UI update: full Jest run reports 37 passing suites and the
same seven unrelated failing suites (434 passed / eight failed tests). All
registration/API/auth suites pass, including category grouping, absent/disabled
fields, bank's single returned input, local-only detail Submit, validation and
Back navigation. Type-check still reports only the two untouched
TextArea/CardImageComponent errors. No native files/dependencies changed.

The running Android emulator rendered the actual driver-fields response as a
category checklist, and the profile-photo detail was visually inspected against
the reference (large dashed upload tile, Required label, guidance and footer).
This confirms this session can read the new driver-fields endpoint; it does not
prove all migration/deployment environments or final vehicle submission. No new
application was submitted during visual checks. Physical-device and complete
Own Vehicle live submission verification remain pending.


2026-12-04 split-fields handoff: 208/208 tests pass across ten focused suites
(API, partner auth, registration flow/mode/fields/validation/vehicle/vehicle UI,
upload hook and draft). Run with `yarn test --runInBand --watchman=false` and the
corresponding `__tests__` paths. Coverage includes invitation GET headers/no body,
both submit contracts, Fleet Partner zero vehicle calls, correction/resume,
vehicle-GET retry without duplicate driver submission, dynamic payload filtering,
image-only profile photo, generic tel fields and document expiry validation.

Full suite: 36 passing and seven failing suites, 428 passed and eight failed tests
(before the final additional profile-photo UI test). Failures remain in logout,
shared UI, biometric lock, and three Firebase-dependent menu/navigation suites.
`yarn type-check` reports the same two untouched TextArea/CardImageComponent
errors; `yarn lint` cannot find ESLint configuration. `git diff --check` passes.
Only an emulator is attached; no physical-device or live backend flow was verified.
Backend migration/deployment remains required before shared-environment testing.


December 2026 contract update (2026-12-03): 235/235 focused tests pass across
14 API/auth/registration/upload/session/theme/language suites. Full command
`yarn test --watchman=false --runInBand` reports 417 passed, 8 failed, with
36 passing suites and 7 failing suites (three fail to load Firebase native mocks).
All seven unrelated failing suites reproduce against a separate snapshot of the
pre-task Git index: legacy logout, shared UI, biometric lock, menu details,
menu screen and main tabs. These failures were not bulk-fixed.

`yarn type-check` reports only existing `TextArea.tsx:58` and
`CardImageComponent.tsx:30` errors; both reproduce on that same baseline.
`yarn lint` exits 2 because ESLint configuration is missing. `yarn check:ui`
and `git diff --check` pass. Logs for this run are in
`/private/tmp/uniride-registration-focused.log`,
`/private/tmp/uniride-registration-tests-final.log`, and
`/private/tmp/uniride-registration-baseline-tests.log`.

Coverage includes separate preference screens, checkbox/radio validation,
Company-to-Own Staff invalidation, Back/restart prefill, password resume,
preference failures/retries, empty vehicle schema, current catalog validation,
document parts, optional-document clearing, ten-photo/image-only limits,
vehicle save before driver-only submit, and secret-free draft persistence.
Existing Metro was available on port 8081; ADB listed only emulator-5554.
No physical-device or live-account registration was performed. No native files,
dependencies, permissions or signing changed; a native rebuild was not run.


Stale-field-error fix (2026-11-19): regression coverage verifies error clearing
for text/date/email/number/select/checkbox/address/file answers, untouched-error
preservation, vehicle/document edits, and revalidation on Continue. Full
`yarn test --runInBand`: 336 passed, 8 previously documented failures across
logout/shared-UI/biometric suites. `yarn type-check` still reports only the two
existing TextArea/CardImageComponent errors; `yarn lint` still lacks config.
This fix has no fresh native interaction verification.

Focused mocked tests cover dynamic validation, raw uploads and cancellation,
vehicle cascade/date/catalog constraints, token consumption, fleet/own payloads,
401/409 recovery, 429 cooldown, draft persistence and stale-admin-revision reset.
Final focused run: 138/138 pass across 13 auth/registration/menu suites. Full
regression: 311 pass, 8 existing legacy logout/shared-UI/biometric failures.
`yarn type-check` has the existing
TextArea/CardImageComponent issues; `yarn lint` lacks repository configuration.

Android emulator auth entry was inspected; the backend returned 401 to an
unauthenticated driver/me probe. No approved test email/account was available,
so real registration uploads, submit, approval/corrections and activated login
remain unverified. Physical device and iOS account flows were not exercised.
The historical `/private/tmp/uniride-onboarding-*.png` captures belong to the old
preview and are not evidence of this API integration.

Device setup/build/recovery remains in [shared setup](starter-setup.md).


## Pending Home entry (2026-12-05)

Final successful submission opens the existing Home and all five tabs unchanged.
A terminal registration draft permits local main-screen navigation without creating
an authenticated session. Authenticated API calls still require a real session.
Startup restores this pending UI; logout clears it.

The terminal draft retains only a display name and backend field labels/uploaded
flags for My Documents. Answers, document numbers, files and preview URIs are
cleared as before. Cards show Pending; no per-document verification is inferred
from upload success or account activation. Existing submissions without a saved
summary show the pending message without fabricated uploaded documents.
A download/view API is still needed to display server-owned submitted files.

Go Online requires a non-expired login session, backend profile status `active`,
and no pending application. Missing/unknown/pending status blocks the transition
and shows the translated “Your account is not verified.” toast. The store also
guards incoming orders; loss of session/approval resets local online state.
The existing local ride preview remains unchanged; this is not a live dispatch
integration. Backend availability/dispatch must enforce approval independently.

As agreed, approval refresh uses login (existing logout/login flow), not a new
polling endpoint. Login clears the previous profile before loading the new one.
Home layout, tabs, stats and ride panels have not been redesigned.

Upload preview boxes remain tappable after selection: Camera/Gallery/Files opens
again for replacement. The delete control remains a separate sibling target;
failed/cancelled replacement preserves the previous answer. The retained local
upload component uses the same source sheet for empty and populated boxes.

Fuel type on the final vehicle-input screen uses the existing inputs/Dropdown
adapter with floating presentation: a modal popup anchors below the field
(or above near the bottom edge), showing at most five rows before scrolling.
Selected options have a highlight/checkmark. Selection, outside tap and Android
Back dismiss the popup. Other canonical sheet dropdowns retain their behavior.

The custom inputs/Dropdown adapter now uses the installed react-native-select-dropdown
(v4) with renderButton/renderItem as requested. Original item objects, required
labels, disabled/error/default selection and optional search are retained. Row
height determines a five-item menu cap. No negative margin is used; the library
positions its modal above/below the trigger. Fuel payload remains fuel_type_id.

Compatibility: SelectDropdown v4 receives search=true or undefined, never false.
Its internal search && [0] must not pass boolean false as FlatList stickyHeaderIndices
on the current React Native version. Search-off behavior remains unchanged.

Dropdown Android modal uses statusBarTranslucent so measured trigger coordinates
match the modal window (avoids a status-bar-sized gap). Open trigger has a primary
border; the same-width outlined menu uses a light selected row and bold label.
