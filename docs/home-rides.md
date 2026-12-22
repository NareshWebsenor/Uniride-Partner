# Module 4 — Home Rides

[Module 4 — Home aur Bottom Tabs](main-tabs.md) aur [Module 5 — Trips UI](trips.md)

Driver API integration active hai. Live workspace par end-to-end verification pending hai.

## Existing panels

- IdleRidePanel mein sirf available aur offline POST hote hain. Server on_trip set karta hai.
  Daily earnings, online time aur daily trip count handoff mein nahi hain. Cards mein dash dikhta hai.
- RequestRidePanel server offer aur expires_at se countdown dikhata hai. Accept ya decline
  par offer ID aur idempotency key jaati hai. Same request retry par key reuse hoti hai.
  Response ya expiry ke baad offers aur assignments reload hote hain.
- ActiveRidePanel mein rider, map, call aur SwipeAction existing controls hain.
  Action aur opening time next_actions se aate hain. Ride OTP ka endpoint nahi hai.

## GPS aur notifications

- Android foreground service aur iOS Core Location visible app se start hote hain.
  Available driver ya primary active trip ke liye background mein tracking chalti hai.
  JS suspend ya app terminate hone par delivery guaranteed nahi hai. Permission deny
  hone par device settings check karo. Logout ya offline par tracking aur REST upload rukte hain, chahe purani trip list abhi cached ho.
- Fix upload ke beech kam se kam 10 seconds ka gap hai. 120 seconds se purani
  ya 30 seconds se zyada future reading discard hoti hai.
- Android mein android/app/google-services.json aur iOS app bundle mein GoogleService-Info.plist
  chahiye. iOS push ke liye APNs aur signing setup verify karo. Config files commit mat karo.
  Login aur token rotation par device register hota hai. Logout mein pehle device remove hota hai.
- Socket, foreground aur notification events REST refresh trigger karte hain.
  Test workspace mein do offers, expiry, offline reconnect aur logout ke baad GPS stop verify karo.

## Map setup

Driver GPS aur trip coordinates available hone par existing map route dikhata hai.

Add `GOOGLE_MAP_API_KEY=your_android_maps_key` to the ignored root `.env`.
Add `GOOGLE_ROUTES_API_KEY=your_routes_key` for road geometry and enable
**Routes API** in the associated Google Cloud project.
The public variable is documented in `.env.example`; do not commit real keys.
Enable **Maps SDK for Android** in Google Cloud and apply Android app restrictions
for package `com.uniride.partner` and the appropriate signing certificate SHA-1.
Places API is for place search/details; this screen does not need that endpoint.
See [Google Android SDK key setup](https://developers.google.com/maps/documentation/android-sdk/get-api-key).
Route requests follow [Google Compute Routes](https://developers.google.com/maps/documentation/routes/compute_route_directions).

`service/rest/googleRoutes.ts` uses a dedicated transport, without the app API's
authentication headers. Only polyline geometry is requested. `useDrivingRoute`
loads when a ride needs a route, cancels work when hidden/unmounted, ignores stale
responses, and caches successful geometry for five minutes in component memory.
The service limits requests to ten seconds and validates decoded coordinates.
Missing/invalid keys, HTTP failures and unavailable routes show translated retry
feedback over the real map; no fabricated road route is substituted. Errors log
safe codes/status only, never keys, raw responses or location data.

Mobile env values are public bundle configuration. For production dispatch,
move Routes requests to the backend and apply appropriate key restrictions;
the Maps SDK key and REST key have different application restriction needs.

`android/app/build.gradle` reads this variable from the process environment or
root `.env` and passes it to manifest `com.google.android.geo.API_KEY`.
The existing react-native-dotenv setup supplies the JS value. Native and JS builds
must use the same key/configuration. After changing the key, rebuild/install:

```sh
cd android
./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

Install the resulting debug APK on the matching device and reload the existing
Metro bundle; if dotenv stays cached, restart that Metro process with reset-cache.
Do not start a second Metro server. Restore `adb reverse tcp:8081 tcp:8081` after
reconnect. Use the connected device's ABI if it differs from this example.

Missing Android key renders a labelled vector demo map without mounting native
Google Maps. Configured maps wait for `onMapLoaded`; after twelve seconds a retry
action remounts the native map. They do not silently fall back to the vector demo.
Some authorization/tile failures require native diagnostics; the load callback
cannot diagnose every credential failure. Google Maps on iOS still requires
separate native setup/key and was not added in this Android integration.
