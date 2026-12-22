# Module 1 — Splash aur Biometric: App Lock

Ye Module 1 ka biometric implementation guide hai.
[Module index aur splash/startup](starter-setup.md) ·
[Module 2 — Auth Flow](auth-flow.md).

## Active flow

Menu → Preferences mein Dark mode ke neeche Biometric toggle hai.
Default OFF hai. Device par biometric enrollment chahiye. ON karne par
Keychain protected credential save aur verify hota hai. Verification ke baad
hi preference save hoti hai. Cancel ya error par toggle OFF rehta hai.

- Restart par restored driver session ko unlock karna hota hai. Fresh password
  login apna verification karta hai. Logged-out aur registration screens public hain.
- Background se active hote hi unlock prompt aata hai. Native sheet ki temporary
  inactive state se duplicate prompt nahi aata. Purane prompt ka result nayi
  foreground event ko unlock nahi kar sakta.
- OS support par device PIN ya passcode bhi available hai. Cancel par existing
  BiometricLockScreen mein retry aur login ka option hai. Login fallback local
  session clear karta hai. Missing credential par dobara login karke toggle
  OFF aur phir ON karo.
- API session expire hone par login zaroori hai. App lock session renew nahi karta.

## Storage aur implementation

- App.tsx mein BiometricAppLockGate preference load karke Application mount karta hai.
  Driver session useAuthStore se milta hai. Logout par protected content aur lock hat jaate hain.
- MenuPreferences aur useBiometricAppLockPreference shared Switch use karte hain.
  BIOMETRIC_APP_LOCK_ENABLED device preference hai. Driver session aur biometric
  credential ke Keychain records alag hain. Existing v1 records supported hain.
- Android permission react-native-keychain se merge hoti hai.
  iOS Face ID usage text ios/UniRidePartner/Info.plist mein hai.

## Verification

Jest mein biometric-app-lock, biometric-app-lock-gate, menu-screen aur App suites
chalao. Enrolled device par ON, cancel, retry, background, cold start, logout
aur OFF ke baad restart verify karo.
