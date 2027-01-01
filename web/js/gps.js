/* GPS, trip computer and driving-mode logic.
   Rule: speed comes only from the receiver's own speed value. Nothing is estimated or simulated. */
'use strict';
(function (IX) {
  const STALE_MS = 6000;
  const MAX_ACCURACY = 60;      /* metres; above this a speed reading is not trusted */
  const DRIVE_AT = 10 / 3.6;    /* m/s */
  const STOP_AT = 3 / 3.6;
  const DRIVE_HOLD_MS = 2500;
  const STOP_HOLD_MS = 120000;

  const gps = IX.gps = {
    status: 'off', speed: null, accuracy: null, lat: null, lon: null, heading: null, at: 0, place: null
  };
  let watchId = null, staleTimer = null, lastPoint = null, lastSave = 0;

  const freshTrip = () => ({ distance: 0, moving: 0, max: 0, since: Date.now() });
  IX.trip = Object.assign(freshTrip(), IX.store.get('trip', {}));
  IX.resetTrip = () => { IX.trip = freshTrip(); IX.store.set('trip', IX.trip); IX.emit('trip'); };

  gps.statusText = () => ({
    off: 'GPS off',
    requesting: 'Waiting for permission',
    searching: 'Searching for satellites',
    live: gps.speed == null ? 'Position fixed, no speed yet' : 'GPS live',
    stale: 'GPS signal lost',
    denied: 'Location permission denied',
    unavailable: 'No GPS on this device',
    blocked: 'GPS blocked in this preview'
  })[gps.status];

  /* 0 to 4 bars from the reported horizontal accuracy */
  gps.bars = () => {
    if (gps.status !== 'live' || gps.accuracy == null) return 0;
    return gps.accuracy <= 8 ? 4 : gps.accuracy <= 20 ? 3 : gps.accuracy <= MAX_ACCURACY ? 2 : 1;
  };
  gps.quality = () => ['No signal', 'Poor', 'Fair', 'Good', 'Excellent'][gps.bars()];

  function setStatus(s) { gps.status = s; if (s !== 'live') gps.speed = null; IX.emit('gps'); updateMode(); }

  function onPosition(pos) {
    const c = pos.coords;
    const now = pos.timestamp || Date.now();
    gps.lat = c.latitude; gps.lon = c.longitude;
    gps.accuracy = c.accuracy;
    gps.heading = c.heading != null && !isNaN(c.heading) ? c.heading : null;
    let speed = c.speed != null && !isNaN(c.speed) && c.speed >= 0 ? c.speed : null;
    if (speed != null && c.accuracy > MAX_ACCURACY) speed = null;
    if (speed != null && speed < 0.6) speed = 0; /* receiver jitter while standing still */
    gps.speed = speed;
    gps.status = 'live';
    gps.at = Date.now();
    accumulate(speed, now);
    clearTimeout(staleTimer);
    staleTimer = setTimeout(() => { setStatus('stale'); lastPoint = null; IX.toast('GPS signal lost.', 'warn'); }, STALE_MS);
    IX.emit('gps');
    updateMode();
  }

  function accumulate(speed, now) {
    if (speed != null && lastPoint != null) {
      const dt = (now - lastPoint) / 1000;
      if (dt > 0 && dt <= 5 && speed > 0) {
        IX.trip.distance += speed * dt;
        IX.trip.moving += dt;
        IX.trip.max = Math.max(IX.trip.max, speed);
        if (Date.now() - lastSave > 5000) { IX.store.set('trip', IX.trip); lastSave = Date.now(); }
        IX.emit('trip');
      }
    }
    lastPoint = speed != null ? now : null;
  }

  function onError(err) {
    if (err.code === 1) {
      stopWatch();
      setStatus(window.IX_PREVIEW ? 'blocked' : 'denied');
      IX.set('gpsEnabled', false);
    } else if (gps.status !== 'live') setStatus('searching');
  }

  function stopWatch() {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    clearTimeout(staleTimer);
  }

  gps.start = () => {
    if (window.IX_PREVIEW) { setStatus('blocked'); return; }
    if (!('geolocation' in navigator) || window.isSecureContext === false) { setStatus('unavailable'); return; }
    stopWatch();
    setStatus('requesting');
    watchId = navigator.geolocation.watchPosition(onPosition, onError,
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
    IX.set('gpsEnabled', true);
  };
  gps.stop = () => { stopWatch(); lastPoint = null; IX.set('gpsEnabled', false); setStatus('off'); };

  /* Explain first, then ask the system for permission. */
  gps.request = () => {
    if (window.IX_PREVIEW) {
      IX.sheet('GPS is blocked in this preview', IX.h('p',
        'This preview page is not allowed to read your location. Host the web folder on an HTTPS address, or install the Android app, to get live speed.'), [['Close']]);
      return;
    }
    IX.sheet('Turn on GPS', [
      IX.h('p', 'IGNIS X uses your location to show speed, trip distance, position and local weather.'),
      IX.h('p', 'Speed and trip data stay on this device. Weather sends your approximate position to Open-Meteo. Place names are a separate option that is off until you turn it on.')
    ], [['Not now'], ['Continue', gps.start, 'primary']]);
  };

  /* ---------- place name, only when the driver has opted in ---------- */
  let placeAt = null, placeTime = 0;
  function metres(a, b) {
    const R = 6371000, r = Math.PI / 180;
    const x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * R;
  }
  IX.on('gps', () => {
    if (!IX.settings.placeNames || gps.status !== 'live' || !IX.system.online) return;
    const here = { lat: gps.lat, lon: gps.lon };
    if (Date.now() - placeTime < 60000) return;
    if (placeAt && metres(placeAt, here) < 250) return;
    placeAt = here; placeTime = Date.now();
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${here.lat.toFixed(5)}&lon=${here.lon.toFixed(5)}`)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => {
        const a = j.address || {};
        const parts = [a.road || a.neighbourhood || a.suburb, a.city || a.town || a.village || a.county].filter(Boolean);
        gps.place = parts.join(', ') || j.name || null;
        IX.emit('gps');
      })
      .catch(() => { placeAt = null; });
  });

  /* ---------- driving / parked mode ---------- */
  const mode = IX.mode = { detected: 'unknown', effective: 'unknown' };
  let fastSince = null, slowSince = null;

  function updateMode() {
    const now = Date.now();
    if (gps.status === 'live' && gps.speed != null) {
      if (gps.speed >= DRIVE_AT) {
        slowSince = null;
        fastSince = fastSince || now;
        if (now - fastSince >= DRIVE_HOLD_MS) mode.detected = 'driving';
      } else {
        fastSince = null;
        if (gps.speed <= STOP_AT) {
          slowSince = slowSince || now;
          if (mode.detected === 'unknown') mode.detected = 'parked';
          else if (mode.detected === 'driving' && now - slowSince >= STOP_HOLD_MS) mode.detected = 'parked';
        } else slowSince = null;
      }
    } else {
      /* Lost signal never unlocks the full interface. */
      fastSince = slowSince = null;
      if (mode.detected === 'parked') mode.detected = 'unknown';
    }
    const set = IX.settings.modeSetting;
    const next = set === 'auto' ? mode.detected : set;
    if (next !== mode.effective) { mode.effective = next; IX.emit('mode'); }
  }
  mode.update = updateMode;
  mode.label = () => {
    const manual = IX.settings.modeSetting !== 'auto';
    const name = { driving: 'Driving', parked: manual ? 'Parked' : 'Stationary', unknown: 'Motion unknown' }[mode.effective];
    return manual ? name + ' (manual)' : name;
  };
  mode.choose = () => {
    const pick = v => () => { IX.set('modeSetting', v); updateMode(); IX.emit('mode'); };
    IX.sheet('Interface mode', IX.h('p', 'Automatic uses GPS speed. Manual modes stay until you change them.'), [
      ['Automatic', pick('auto'), IX.settings.modeSetting === 'auto' ? 'primary' : ''],
      ['Driving', pick('driving'), IX.settings.modeSetting === 'driving' ? 'primary' : ''],
      ['Parked', () => {
        if (gps.speed != null && gps.speed >= DRIVE_AT) {
          IX.sheet('The car is moving', IX.h('p', 'Only a passenger should unlock the full interface while moving.'),
            [['Stay in driving mode', pick('driving'), 'primary'], ['I am a passenger', pick('parked')]]);
        } else pick('parked')();
      }, IX.settings.modeSetting === 'parked' ? 'primary' : '']
    ]);
  };
  IX.on('settings', k => { if (k === 'modeSetting' || k === '*') updateMode(); });
  setInterval(updateMode, 1000);
})(window.IX);
