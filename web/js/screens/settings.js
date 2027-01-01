/* Settings and About. */
'use strict';
(function (IX) {
  const h = IX.h;
  let host;
  const group = (title, ...body) => h('section.group', h('h2', title), body);
  const choice = (label, key, options, after) => h('div.field-row', h('span', label),
    IX.segmented(options, IX.settings[key], v => { IX.set(key, v); if (after) after(v); }, label));

  function render() {
    const s = IX.settings;
    const scroll = host.scrollTop;
    IX.clear(host).append(
      group('Units and time',
        choice('Speed', 'speedUnit', [['kmh', 'km/h'], ['mph', 'mph']]),
        choice('Temperature', 'tempUnit', [['c', '°C'], ['f', '°F']]),
        choice('Clock', 'clock24', [[false, '12-hour'], [true, '24-hour']]),
        h('div.toggles', IX.toggle('Show seconds', s.clockSeconds, v => IX.set('clockSeconds', v)))),

      group('Driving',
        choice('Interface mode', 'modeSetting', [['auto', 'Automatic'], ['driving', 'Driving'], ['parked', 'Parked']]),
        h('p.hint', 'Automatic switches to driving above 10 km/h and unlocks again after two minutes standing still.'),
        h('div.toggles', IX.toggle('Keep screen on', s.wakeLock, v => { IX.set('wakeLock', v); IX.wake.apply(); }, IX.wake.supported ? null : 'Not supported by this browser'))),

      group('Privacy and location',
        h('div.toggles',
          IX.toggle('GPS', s.gpsEnabled, v => { if (v) { IX.gps.request(); render(); } else IX.gps.stop(); }, 'Speed, trip, position and local weather'),
          IX.toggle('Street and city names', s.placeNames, v => { IX.set('placeNames', v); if (!v) IX.gps.place = null; IX.emit('gps'); }, 'Sends your position to OpenStreetMap while you move')),
        IX.button('Reset trip', 'refresh', () => IX.sheet('Reset trip?', h('p', 'Distance, time and top speed return to zero.'), [['Cancel'], ['Reset trip', () => { IX.resetTrip(); IX.toast('Trip reset.'); }, 'primary']]))),

      group('Sound',
        h('div.toggles', IX.toggle('Interface sounds', s.sounds, v => { IX.set('sounds', v); if (v) { IX.sound.unlock(); setTimeout(IX.sound.confirm, 80); } }, 'Startup, button and confirmation tones. Off silences all of them.')),
        h('div.field-row', h('span', 'Sound level'), h('input.range', { type: 'range', min: 0, max: 100, value: Math.round(s.volume * 100), 'aria-label': 'Interface sound level',
          style: `--fill:${s.volume * 100}%`, oninput: e => e.target.style.setProperty('--fill', e.target.value + '%'),
          onchange: e => { IX.set('volume', e.target.value / 100); IX.sound.confirm(); } }))),

      group('App',
        h('div.row-buttons',
          IX.button('Full screen', 'expand', IX.fullscreen),
          IX.button('Reset all settings', 'refresh', () => IX.sheet('Reset all settings?', h('p', 'Appearance and behaviour return to the Original preset. Saved places and shortcuts stay.'),
            [['Cancel'], ['Reset settings', () => { IX.gps.stop(); IX.resetSettings(); render(); IX.toast('Settings reset.'); }, 'primary']])),
          IX.button('About IGNIS X', 'info', () => IX.go('about')))));
    host.scrollTop = scroll;
  }

  IX.screens.settings = {
    title: 'Settings', icon: 'settings',
    mount(el) {
      host = h('div.settings');
      el.appendChild(host);
      IX.on('screen', s => { if (s === 'settings') render(); });
      IX.on('gps', () => {
        if (IX.current !== 'settings') return;
        const box = IX.$('input[type=checkbox]', host.children[2]);
        if (box) box.checked = IX.settings.gpsEnabled;
      });
      render();
    }
  };

  const WEB = ['GPS speed, trip computer and driving mode', 'Five speedometer faces and six presets', 'Music from files on the device, with tags, artwork and visualiser',
    'Google Maps hand-off, saved places, position preview', 'Weather and six-day forecast', 'OBD-II readings through Bluetooth LE adapters (Chrome)', 'Offline use of clock, speed and settings after the first hosted visit'];
  const NATIVE = ['Control of Spotify, YouTube Music and other players', 'List of installed apps and system settings shortcuts', 'Classic Bluetooth OBD-II adapters',
    'Bluetooth connection status and notifications', 'Google Maps guidance mirrored from its notification'];
  const HARDWARE = ['Speed needs a GPS receiver with a view of the sky', 'Engine readings need an ELM327 adapter and a car that answers it'];
  const LIMITS = ['No routing of its own: Google Maps does it', 'No phone calls or message replies', 'No clearing of fault codes', 'No reading of air conditioning, doors or other body systems'];

  IX.screens.about = {
    title: 'About', icon: 'info',
    mount(el) {
      const list = (title, items) => h('section.group', h('h2', title), h('ul.plain', items.map(i => h('li', i))));
      const badge = h('div.about-car', { html: IX.carArt('front') });
      el.appendChild(h('div.about',
        h('header', badge, h('div', h('h1.wordmark', 'IGNIS X'), h('p', 'Toyota Belta Ultimate'), h('p.hint', 'Intelligence in motion. Version ' + IX.VERSION + '.'))),
        h('div.about-grid', list('Works in the browser', WEB), list('Needs the Android app', NATIVE), list('Needs hardware', HARDWARE), list('Not included', LIMITS)),
        h('p.hint', 'A personal project. Not made or endorsed by Toyota; Toyota and Belta are trademarks of Toyota Motor Corporation. Typefaces: Inter, DM Sans and Montserrat (SIL Open Font License).')));
      IX.on('screen', s => { if (s === 'about') badge.innerHTML = IX.carArt('front'); });
    }
  };
})(window.IX);
