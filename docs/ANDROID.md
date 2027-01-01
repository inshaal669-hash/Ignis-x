# Android notes

## How it fits together
`MainActivity` serves `web/` from `https://appassets.androidplatform.net` inside a WebView.
`web/js/platform.js` talks to `Bridge.java` through one message channel that only that origin's main frame can use,
so the embedded map cannot reach Android. External links open in other apps.

| Feature | Android API |
|---|---|
| GPS | WebView geolocation with runtime location permission |
| Music apps | `MediaSessionManager` (needs notification access) |
| Volume | `AudioManager` |
| App launcher | `PackageManager` with a `<queries>` launcher intent |
| OBD-II | Bluetooth serial profile (`ObdLink.java`), read-only commands |
| Notifications, Maps guidance | `NotificationListenerService` |

## OBD-II and the Belta: read before buying an adapter
The Belta was a Japanese-market name. Japanese domestic cars of that period may use a manufacturer or JOBD variant
that generic ELM327 adapters read only partly or not at all. If your car is an import from Japan:
- Ask a workshop or a friend to try a generic OBD-II scanner on your car first, or buy from a seller who accepts returns.
- A cheap adapter that says "ELM327" varies a lot in quality.
- Fuel level and control-module voltage are often not provided. IGNIS X shows "Not supported by this car" instead of guessing.

Android app: pair a classic Bluetooth adapter in system settings first.
Chrome: only Bluetooth **LE** adapters work.
Unplug the adapter when the car will sit for days, as some draw current continuously.

## Next steps toward a car head unit
Test on the actual screen, then consider a signed release build, starting on boot, and a foreground service
so the trip keeps counting while Google Maps is in front.
