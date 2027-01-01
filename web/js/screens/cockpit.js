/* The main cockpit. */
'use strict';
(function (IX) {
  const h = IX.h;
  let root, gauge, r = {}, sig = {};

  /* shared by cockpit and music screen: rebuild only when the track or source changes */
  IX.trackArt = (c, cls) => c && c.art
    ? h('img.art.' + cls, { src: c.art, alt: 'Album artwork' })
    : h('div.art.empty.' + cls, IX.iconEl('music'));

  function module(name, title, ...body) {
    return h('section.module.m-' + name, { 'data-panel': name }, title ? h('h3', title) : null, body);
  }

  function mount(el) {
    root = el;
    const gaugeHost = h('div.gauge-host');
    r.modeBtn = h('button.mode-chip', { type: 'button', onclick: IX.mode.choose });
    r.bars = h('span.bars', h('i'), h('i'), h('i'), h('i'));
    r.gpsText = h('span'); r.gpsAcc = h('small');
    r.gpsBtn = IX.button('Turn on GPS', 'gps', () => IX.gps.request(), 'primary');
    r.place = h('p.place'); r.coords = h('small.coords');
    r.placeBtn = h('button.textbtn', { type: 'button', onclick: askPlace }, 'Show street and city');
    r.tripDist = h('b'); r.tripTime = h('b'); r.tripMax = h('b'); r.tripAvg = h('b');
    r.music = h('div.mini-music');
    r.car = h('button.car-slot', { type: 'button', 'aria-label': 'Open vehicle screen', onclick: () => IX.go('vehicle') });
    r.favs = h('div.fav-row');

    root.append(
      h('div.cockpit',
        h('div.col.col-info',
          module('drive', null, r.modeBtn, h('div.gps-line', r.bars, r.gpsText), r.gpsAcc, r.gpsBtn),
          module('location', 'Location', r.place, r.coords, r.placeBtn),
          module('trip', 'This trip', h('dl.trip',
            h('div', h('dt', 'Distance'), h('dd', r.tripDist)), h('div', h('dt', 'Moving'), h('dd', r.tripTime)),
            h('div', h('dt', 'Top speed'), h('dd', r.tripMax)), h('div', h('dt', 'Average'), h('dd', r.tripAvg))))),
        h('div.col.col-gauge', gaugeHost, h('div.car-wrap', { 'data-panel': 'car' }, r.car)),
        h('div.col.col-side',
          module('music', null, r.music),
          module('nav', null, h('div.nav-quick',
            IX.button('Search destination', 'search', () => IX.navigate.search(), 'wide'),
            IX.button('Home', 'home', () => IX.navigate.saved('home')),
            IX.button('Maps', 'nav', () => IX.navigate.open())), r.favs))));

    gauge = IX.createGauge(gaugeHost);
    ['gps', 'mode', 'trip', 'media', 'apps'].forEach(t => IX.on(t, () => update(t)));
    IX.on('settings', () => update('all'));
    update('all');
  }

  function askPlace() {
    IX.sheet('Show place names', IX.h('p',
      'To name the street you are on, your position is sent to OpenStreetMap’s Nominatim service about once a minute while you move. You can turn this off in Settings.'),
      [['Not now'], ['Turn on', () => { IX.set('placeNames', true); IX.emit('gps'); }, 'primary']]);
  }

  function updateGps() {
    const g = IX.gps;
    const speed = IX.fmt.speed(g.status === 'live' ? g.speed : null);
    gauge.set(speed, speed == null ? g.statusText() : (g.accuracy > 25 ? 'Weak signal' : ''));
    r.bars.dataset.n = g.bars();
    IX.text(r.gpsText, g.status === 'live' ? g.quality() + ' GPS signal' : g.statusText());
    IX.text(r.gpsAcc, g.status === 'live' && g.accuracy != null ? 'Accurate to about ' + Math.round(g.accuracy) + ' m' : '');
    r.gpsBtn.hidden = !['off', 'denied', 'blocked'].includes(g.status);
    const fixed = g.lat != null && g.status === 'live';
    IX.text(r.place, fixed ? (IX.settings.placeNames && g.place ? g.place : 'Position fixed') : 'Not available');
    IX.text(r.coords, fixed ? `${g.lat.toFixed(4)}, ${g.lon.toFixed(4)}` : 'Waiting for a GPS fix');
    r.placeBtn.hidden = IX.settings.placeNames || !fixed;
  }

  function updateTrip() {
    const t = IX.trip, u = IX.fmt.speedLabel();
    IX.text(r.tripDist, IX.fmt.distance(t.distance));
    IX.text(r.tripTime, IX.fmt.duration(t.moving));
    IX.text(r.tripMax, t.max ? Math.round(IX.fmt.speed(t.max)) + ' ' + u : '–');
    IX.text(r.tripAvg, t.moving > 30 ? Math.round(IX.fmt.speed(t.distance / t.moving)) + ' ' + u : '–');
  }

  function updateMusic() {
    const c = IX.media.current();
    const key = c ? [c.title, c.artist, c.art, c.playing, c.source].join('|') : 'none';
    if (sig.music !== key) {
      sig.music = key;
      IX.clear(r.music);
      r.music.append(
        h('button.mini-head', { type: 'button', onclick: () => IX.go('music') },
          IX.trackArt(c, 'small'),
          h('span.mini-meta',
            h('b', c ? c.title || 'Unknown title' : 'Nothing playing'),
            h('small', c ? [c.artist, c.source].filter(Boolean).join(' · ') : (IX.native.available ? 'Start a music app, or choose files' : 'Choose music from this device')))),
        h('div.progress.mini', r.prog = h('i')),
        h('div.transport',
          IX.iconButton('Previous track', 'prev', IX.media.prev),
          IX.iconButton(c && c.playing ? 'Pause' : c ? 'Play' : 'Choose music files', c && c.playing ? 'pause' : c ? 'play' : 'folder', IX.media.toggle, 'main'),
          IX.iconButton('Next track', 'next', IX.media.next)));
      IX.$$('.transport .iconbtn:not(.main)', r.music).forEach(b => { b.disabled = !c; });
    }
    r.prog.style.transform = `scaleX(${c && c.duration > 0 && isFinite(c.position) ? Math.min(c.position / c.duration, 1) : 0})`;
  }

  function updateCar() {
    const key = IX.settings.carColor;
    if (sig.car !== key) { sig.car = key; r.car.innerHTML = IX.carArt('side'); }
  }

  function updateFavs() {
    IX.clear(r.favs);
    (IX.apps ? IX.apps.favourites().slice(0, 4) : []).forEach(a =>
      r.favs.appendChild(h('button.fav', { type: 'button', 'aria-label': 'Open ' + a.name, title: a.name, onclick: () => IX.apps.open(a) }, IX.apps.glyph(a))));
  }

  function update(topic) {
    if (topic === 'all') { gauge.refresh(); updateCar(); updateFavs(); }
    if (topic === 'all' || topic === 'gps' || topic === 'mode') updateGps();
    if (topic === 'all' || topic === 'mode') IX.text(r.modeBtn, IX.mode.label());
    if (topic === 'all' || topic === 'trip') updateTrip();
    if (topic === 'all' || topic === 'media') updateMusic();
    if (topic === 'apps') updateFavs();
  }

  IX.screens.cockpit = { title: 'Cockpit', icon: 'cockpit', driving: true, mount, rebuildGauge: () => gauge && gauge.refresh(true) };
})(window.IX);
