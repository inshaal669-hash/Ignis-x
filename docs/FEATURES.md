# What works, what needs more, and what has been tested

## Tested in headless Chromium (simulated inputs)
- Startup sequence, and that it can be skipped by a tap or switched off
- Speed display in km/h and mph; dashes when GPS is off, lost, inaccurate or reports no speed
- Driving mode engaging with speed, staying on after signal loss or a short stop, manual override
- Trip distance, local music playback with ID3 title and artist, pause
- Weather screen from a sample response
- OBD-II decoding against a scripted adapter, including fault codes and a car that does not answer
- Shortcut add, remove, reorder; saved places; six presets; settings after reload
- Layouts at 667×375, 844×390, 1024×600, 1280×720, 1280×800, 1920×720, 390×844, 800×1280
- Reload with no network after one hosted visit

## Written but NOT yet tested
- **The Android app has not been compiled or run.** There was no Android SDK where it was written.
  Expect to possibly fix build errors on the first build.
- Anything on a real phone or in a real car: GPS behaviour, audio, Bluetooth adapters, screen wake lock
- Live responses from Open-Meteo, Nominatim, OpenStreetMap and Google Maps
- Bluetooth LE adapter connection from Chrome

## Works in the browser
Speed, trip, driving modes · five speedometer faces · six presets and personalisation · local music with artwork and
visualiser · Google Maps hand-off and saved places · position preview · weather · OBD-II over Bluetooth LE · offline shell

## Needs the Android app
Control of other music players · installed app list · system settings shortcuts · classic Bluetooth OBD-II adapters ·
Bluetooth connection status · notification list · mirroring Google Maps guidance (depends on what Maps puts in its notification)

## Needs hardware
GPS receiver with sky view · ELM327 adapter for engine data · a car that answers it

## Not included
Own routing or map engine · distance/ETA except as mirrored from Maps · phone calls and message replies ·
clearing fault codes · body systems (doors, air conditioning) · background trip recording
(the trip counts only while IGNIS X is on screen)

## Internet needed for
Weather, town search, street names, map preview, Google Maps, web shortcuts
