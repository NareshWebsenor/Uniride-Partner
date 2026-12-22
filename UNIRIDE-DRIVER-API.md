# Uniride Driver API • React Native handoff

21 December 2026 · Backend revision `d091cc2` · Source reviewed, live integration unverified

**Start here.** Configure the gateway origin and workspace code for the target environment. For an approved test driver, start at section 2. For a new applicant, follow section 1. Examples use placeholders and abbreviated responses.

| Screen | What to load |
|---|---|
| Sign up and resume | §1 · Email verification, preferences, dynamic forms |
| Login and home | §2 · Session, profile, trips, offers |
| My profile | §3 · Edit details, photo, documents and vehicle |
| Go online | §4 · Availability and GPS |
| Incoming offer | §5 · Countdown and response |
| Upcoming, details and history | §6 · Stops, navigation, standby |
| Active trip | §7 · Server-provided actions and timing |
| Notifications and logout | §8 · WebSocket, Firebase and session cleanup |
| Error handling and QA | §9 · Recovery and acceptance checks |

### Request conventions

- Use the HTTPS gateway origin without a trailing slash. All paths below include `/v1`. Send `X-Uniride-Workspace: <workspace-code>` on requests, including registration and login. The development workspace example is `uniride`. Confirm the current host before testing.
- Use `Content-Type: application/json` for JSON bodies. File uploads use the actual MIME type and raw bytes. Keep tokens in secure device storage and omit them from logs.
- Registration uses a temporary application token. After login use `Authorization: Bearer <session>` on protected calls, including private image fetches. Keep credentials scoped to the configured gateway.
- On offer responses and trip actions send `Idempotency-Key: <new UUID>`. Reuse that key only for a retry of the same request. Allowed characters are letters, digits, underscore and hyphen, up to 128 characters.

## 1. Registration and review

All routes in this section use the prefix `/v1/driver-registration`. An invited driver signs up with the invited email. Skip the invitation-code screen.

| Method and suffix | JSON body or header | Next step |
|---|---|---|
| POST /email-code | `{"email":"sam@example.com"}` | Request a four-digit code. Allow resend after 60 seconds. |
| POST /verify | `{"email":"sam@example.com","code":"0421"}` | Branch on `state` below. Keep the newest token. |
| POST /form | `{"token":"<token>"}` | On resume inspect `password_set` and saved preferences. |
| POST /phone | `{"token":"<token>","phone":"+919000000000"}` | Only when `phone_required && !phone_verified`. Check SMS delivery in the target workspace. |
| POST /phone/verify | `{"token":"<token>","code":"0123"}` | Continue on `phone_verified: true`. |
| POST /password | `{"token":"<token>","password":"<chosen password>"}` | Skip if set. Use 8–512 characters including a digit and a non-digit. |
| POST /drive-mode | `{"token":"<token>","drive_mode":"fleet_partner"}` | Company Vehicle uses `fleet_partner`. Own Vehicle uses `own_vehicle`. |
| POST /preferences | `{"token":"<token>","services":["ride","chauffeur"],"driver_type":"freelance"}` | Select one or both services. Staff = `salary`, Hybrid = `salary_commission`, Freelancer = `freelance`. Hide Staff for Own Vehicle. Admin confirms the final type. |

**Verify result.** For `invited` continue registration. For `changes_requested` show `reason` and prefill the saved application. For `pending_review` show the review screen. For `activation_pending` direct the driver to the activation email. For `active` open login. Repeating email verification resumes an application and replaces the previous token.

### Driver fields and uploads

`GET /driver-fields` with `X-Driver-Invitation: <token>`. Render enabled entries from `fields` in order and prefill from `answers`. Use the returned keys even when the workspace changes its form.

`POST /files` with the same invitation header and raw JPEG, PNG, WebP or PDF bytes, up to 5 MB. Save the returned `name` for that application. Use this upload for both driver and vehicle forms.

| `type` | Control | Value in `answers` |
|---|---|---|
| `text` | TextInput | `"string"` |
| `email` | TextInput (email keyboard) | `"string"` |
| `tel` | Phone input, with country code | `"+971501234567"` (5–30 chars) |
| `number` | Numeric keyboard | **string**: `"42"` |
| `date` | Date picker | `"YYYY-MM-DD"` |
| `select` | Picker using `options` | one of `options`, exact text |
| `checkbox` | Switch / checkbox | `true` / `false` (`required` means it must be `true`) |
| `address` | Address block (below) | object |
| `file` | Camera / gallery / document picker → upload | `{ "name": "<from upload>", "expires_on": "YYYY-MM-DD" }` |

- `required: true` → show a `*`, and don't send the form without it.
- `expiry: true` on a `file` field → also ask for an **expiry date** (`expires_on`). A past date is refused.
- `validation` (optional), to check on the client before sending: `minLength`/`maxLength` (characters), `minDigits`/`maxDigits` (digit count), `min`/`max` (numbers), `pattern` (JS RegExp source) with `patternMessage` as the error text. The server checks the same rules again.
- Any date field whose key contains `expiry` or `expires_on` (e.g. `licence_expires_on`) must not be in the past.


Address example: `{"line1":"12 Park Road","city":"Jaipur","country":"IN"}`. Optional keys are `line2`, `region` and `postcode` (text).

`POST /driver-fields/submit` after the driver accepts the terms. Replace the sample answers with all required responses.

```json
{"token":"<token>","answers":{"first_name":"Sam"},"accept_terms":true}
```

- `fleet_required: false` → `pending_review`. Stop here.
- `fleet_required: true` → application remains editable. Fetch the vehicle form next.

### Own Vehicle only

`GET /vehicle-fields` with `X-Driver-Invitation: <token>`. Filter `brands` by type and `models` by brand, then choose from the model's `fuel_types`. Use the returned `categories`, `amenities` and `form`. Fetch catalog images from the returned relative URLs with the workspace header.

`POST /vehicle-fields/submit` returns `pending_review` on success. Substitute real catalog IDs and uploaded filenames. Include only configured dynamic fields.

```json
{
  "token": "<token>",
  "vehicle": {
    "model_id": "…",
    "category_id": "…",
    "fuel_type_id": "…",
    "registration_number": "RJ14AB1234",
    "colour": "White",
    "year": 2022,
    "images": ["<upload name>.jpg"],
    "amenity_ids": ["…"],
    "documents": {
      "vehicle_registration": { "number": "RC-123", "valid_until": "2035-01-01", "file": "<upload name>" },
      "insurance": { "number": "POL-9", "valid_until": "2030-01-01", "file": "<upload name>" }
    },
    "details": { "vin": "…" }
  }
}
```

### Building the screen from `form`

| `group` / `key` | Control | In the payload |
|---|---|---|
| `basic` → `color` | text | `colour` |
| `basic` → `manufacturing_year` | number | `year` |
| `basic` → `images` | photo picker, up to 10 (JPEG/PNG/WebP) | `images` |
| `document` | one card showing only its `parts` | `documents.<key>` |
| `detail` (`vin`, `chassis_number`, `engine_number`, `depot`, `current_km`, `toll_tag_id`) | text (`current_km`: whole number) | `details.<key>` |

Document `parts`:

- `number`: text
- `issue_date`, `valid_until`: date (`YYYY-MM-DD`)
- `file`: upload with `POST /v1/driver-registration/files`, send the returned `name`
- `authority`: text
- Insurance only: `provider` (text), `policy_type` (`comprehensive` | `third_party` | `own_damage` | `other`), `coverage_amount` (number)

Rules:

- Mark the label with `*` when `required: true`.
- An optional document may be skipped. If you start one, send its number, expiry and file.
- An expiry date in the past returns 400.
- A key that `form` does not list returns 400.
- **Do not hard-code the fields; render `form`.** They change when the admin changes Settings → Vehicle Fields.


## 2. Login and home

`POST /v1/driver-auth/login` with `{"email":"sam@example.com","password":"<password>"}`. For an activation email flow only, `POST /v1/driver-auth/activate` accepts `{"token":"<activation token>","password":"<12+ characters>","accept_terms":true}`.

```json
{"session":"<JWT>","token_type":"Bearer","expires_in":43200,"user":{"actor_type":"driver","driver_id":"<uuid>"}}
```

Save the session. Load profile, active trips and offers, then connect the socket and register the device. Reauthenticate on expiry. The session lasts 12 hours.

## 3. My profile

`GET /v1/driver/me` returns a single object. Read identity from `driver_id`, `code`, `name`, `email`, `phone`. Use `status`, `availability`, `driver_type`, `drive_mode`, `service_eligibility` and `preferences` for account details.

- `photo` and file references use `{name,url}` or null. Fetch `GET /v1/driver/files/:name` with the session.
- `licence.expires_on` and `documents[].valid_until` use date strings. Display `expiry_status` as supplied (`valid`, `expiring`, `expired` or null).
- `vehicle` may be null. Show the assigned vehicle's `registration_number`, `name`, `insurance` and optional `image_url` via `GET /v1/driver/vehicle/image`. Also handle `other_vehicles`, `zones`, nullable `compensation` and masked bank and tax details.

`PATCH /v1/driver/me` accepts any nonempty subset of these fields. Use a configured gender option and a valid date of birth (age 16–100). Omit unchanged fields.

```json
{
  "phone":"+919000000000",
  "address":{"line1":"12 Park Road","city":"Jaipur","country":"IN"},
  "emergency_contact":"Sam +919000000001",
  "date_of_birth":"1995-04-15",
  "gender":"<workspace option>"
}
```

`PUT /v1/driver/me/photo` takes raw JPEG, PNG or WebP up to 2 MB. Both edit operations return the updated profile. Replace the cached profile on success.

## 4. Availability and location

`POST /v1/driver/availability` with `{"availability":"available"}`. The only other accepted value is `offline`. The server sets `on_trip` automatically. Never POST it. Use the returned `{driver_id,availability}`. An expired licence returns “Update your driving licence before going online.” A started trip returns “Complete your current trip before changing availability.”

`POST /v1/driver-trips/location` with a fresh device fix. Generate the timestamp from the actual reading, including timezone. Valid age is up to 120 seconds with 30 seconds of future clock tolerance. Optional `accuracy_m` ranges from 0 to 10000.

```ts
const body = {
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  recorded_at: new Date(position.timestamp).toISOString()
}
```

Expect `{"updated":true}`. Request location permission and discard stale fixes when reconnecting.

## 5. Incoming offers

`GET /v1/driver-trips/offers` returns `{data:[...]}` ordered by earliest expiry. Each row includes `offer_id`, `booking_id`, `booking_reference`, `pickup_label`, `dropoff_label`, `pickup_at`, `passengers`, `expires_at` and `distance_m`.

`POST /v1/driver-trips/offers/:offer_id/respond` with an idempotency key and `{"action":"accept"}` or `{"action":"decline"}`. The response contains `booking_id` and `state`. Disable repeat taps. Refresh offers and trips after responding or on expiry.

## 6. Upcoming trips, details and history

`GET /v1/driver-trips?page=1&page_size=20` lists active assignments, soonest first. Add `&history=true` for past assignments, newest first. Page size is 1–100. Use the selected row for details.

```json
{
  "data":[{
    "booking_id":"<booking UUID>",
    "booking_reference":"EXAMPLE-001",
    "assignment_id":"<assignment UUID>",
    "role":"driver",
    "trip_state":"assigned",
    "pickup_at":"2026-12-22T09:00:00Z",
    "pickup_location":{"lat":26.9124,"lng":75.7873},
    "dropoff_location":null,
    "stops":[],
    "next_actions":[{"action":"en_route","label":"On the way","available_at":"2026-12-22T07:00:00Z"}]
  }],
  "total":1,"page":1,"page_size":20
}
```

Use `pickup_label` and `dropoff_label` if coordinates are missing. Render `stops` in sequence, including optional `location`, `wait_minutes`, `airport` and `notes`. Show `passenger_name`, `passengers`, `luggage`, `vehicle_label`, `trip_notes`, `pax_notes` and `meet_and_greet` when present. Hide call buttons without a phone number. Only the active primary driver receives passenger phone and alternate contact details. Standby and history have empty `next_actions`.

## 7. Trip actions

Render `next_actions[]` using the returned `label`. Null `available_at` means enabled now. For a timestamp, show the local opening time and refresh when due. The server validates eligibility and timing.

| Current trip_state | Button action | Earliest opening |
|---|---|---|
| assigned | en_route | 120 minutes before pickup |
| en_route | arrived | 120 minutes before pickup |
| arrived | start | 15 minutes before pickup |
| arrived | no_show | Pickup time, with a reason |
| in_progress | complete | Pickup time, after start |

`POST /v1/driver-trips/:booking_id/actions` with an idempotency key. Use the booking UUID. Send one request per tap.

| Example | JSON body |
|---|---|
| Start trip | `{"action":"start"}` |
| Passenger absent | `{"action":"no_show","reason":"Passenger did not arrive"}` |
| Complete with measurements | `{"action":"complete","distance_km":12.4,"duration_minutes":32,"waiting_minutes":3}` |

The reason is limited to 1000 characters. Only completion accepts measurements. Send all three together or omit all three. Manual, fixed-price and luxury bookings retain their agreed fare. The server handles fare calculation.

Response example: `{"booking_id":"<uuid>","state":"<booking state>","trip_status":"in_progress"}`. Reload the list for `trip_state` and new actions. Do not assume a fare is returned.

## 8. Live updates, notifications and logout

Open a native WebSocket to `wss://<gateway-host>/v1/driver-socket`. Pass the bearer session in the upgrade headers. Example for React Native:

```js
const socket = new WebSocket(origin.replace(/^https:/, 'wss:') + '/v1/driver-socket', [], {
  headers: { Authorization: 'Bearer ' + session, 'X-Uniride-Workspace': workspace }
})
```

- On connect, reconnect and app foreground, reload trips and offers. Messages missed while offline are recovered by reading the current lists.
- On `offer.new` refresh offers. On `trip.assigned`, `trip.updated`, `trip.unassigned`, `trip.reminder` or `trip.late` refresh trips. Coalesce duplicate socket and notification updates.
- On `session.ended` or close code `4001`, stop automatic reconnect and check session validity. For transient disconnects retry with increasing delays.

**Firebase Cloud Messaging.** After login and on token rotation, send `POST /v1/driver-trips/devices` with `{"token":"<FCM device token>","platform":"android","app_version":"1.0.0"}`. Use `ios` on iPhone. Version is optional. Check `{"registered":true,"push_enabled":true}`. If push is disabled, verify workspace Firebase configuration. Refresh REST data when a notification opens the app.

**Logout order**

1. Send `DELETE /v1/driver-trips/devices` with JSON `{"token":"<FCM device token>"}` while authenticated. Expect `{"registered":false}`.
2. Send `POST /v1/driver-auth/logout` with the bearer session and no body. Expect `{"logged_out":true}`.
3. Close the socket, stop location updates and clear credentials and private cached data, including on an expired session.

## 9. Recovery and acceptance checks

Read `error.message` for the user and retain `error.request_id` for support when present. On 400 correct the input. On 401 during registration recheck the code or resume by email. On protected REST 401 clear the expired session and return to login. On 403 check driver access. On 404 check workspace and resource. On 409 reload state and show the server reason. On 429 respect `Retry-After`.

**Run against the target workspace before release**

- [ ] Confirm gateway host, workspace, email and optional SMS delivery. Test Company Vehicle and Own Vehicle, corrections and approval.
- [ ] Verify login, profile update, protected photos, online status and a fresh GPS fix.
- [ ] Accept and decline separate offers. Test expiry, duplicate taps, a standby assignment and a reassignment.
- [ ] Exercise the full trip, disabled buttons, no-show on a separate booking and history after completion.
- [ ] Verify reconnect, foreground refresh, background Firebase delivery and logout on Android and iOS.
