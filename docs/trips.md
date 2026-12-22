# Module 5 — Trips UI

[Module index aur shared setup](starter-setup.md) · [Module 4 — Home Rides](home-rides.md)

## API aur existing screens

- TripsScreen mein Upcoming se active list khulti hai. Completed aur Incomplete history ko filter karte hain.
  Har page mein 20 assignments hain. Scroll par agla page load hota hai.
- TripDetailsScreen booking ID se store ki row dikhata hai. Existing route card mein stops, wait,
  airport aur notes dikhte hain. Pickup se pehle footer ka primary button server ka next action submit karta hai.
  Opening time tak button disabled rehta hai. No-show ka reason aur action alag hain.
  Trip start hone ke baad dropoff navigation coordinates ya label se khulti hai.
- Standby aur history mein passenger phone aur actions hidden hain. Primary driver ke liye
  server label aur available_at se button aur swipe control update hote hain.
- No-show ke liye 1–1000 characters ka reason chahiye. Completion measurements optional hain.
  POST ke baad list reload hoti hai. 409 par latest state aur server reason check karo.
- Socket reconnect, foreground, push aur offer response par tripsStore REST lists refresh karta hai.
  Logout par private data aur retry keys clear hoti hain.

## Verification

Jest mein driver-trips-socket, trips-ui, home-ride-state aur home-ride-ui suites chalao.
Live workspace par reassignment, standby, no-show, completion aur history verify karna baaki hai.

## Theme and localization

Existing AppBackground, Card, Button, Text and Modal components are reused.
Colors come from the central theme; `successSurface` and `errorSurface` provide
matching status backgrounds in light and dark modes. SVG assets react to the same
theme. Responsive `wp`, `hp` and `fSize` sizing, safe areas, text scaling and touch
targets follow the shared UI rules.

The `trips` namespace in English, Hindi and Spanish covers labels, full sentences,
accessibility text, status names, plural counts. Display values use
interpolation rather than concatenated translated fragments.
