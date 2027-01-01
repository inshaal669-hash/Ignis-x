/* Navigation: routing is always done by Google Maps. This screen starts it, keeps places,
   previews the current position on OpenStreetMap and, in the Android app, mirrors Maps' guidance. */
'use strict';
(function (IX) {
  const h = IX.h;
  let r = {}, previewAt = null;

  const places = () => IX.store.get('places', { home: null, work: null, list: [] });
  const save = p => { IX.store.set('places', p); IX.emit('places'); };

  IX.navigate = {
    open() {
      IX.openExternal('https://www.google.com/maps/' + (IX.gps.lat != null ? `@${IX.gps.lat},${IX.gps.lon},15z` : ''));
    },
    to(destination) {
      const url = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(destination);
      IX.openExternal(url);
    },
    search() {
      const input = h('input.field', { type: 'search', placeholder: 'Place or address', 'aria-label': 'Destination', enterkeyhint: 'go' });
      const go = () => { const v = input.value.trim(); if (!v) return IX.toast('Type a destination first.', 'warn'); IX.closeSheet(); IX.navigate.to(v); };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      const sheet = IX.sheet('Where to?', [input, h('p.hint', 'Opens Google Maps with directions.'), IX.button('Get directions', 'nav', go, 'primary wide')]);
      input.focus();
      return sheet;
    },
    saved(slot) {
      const p = places()[slot];
      if (p) IX.navigate.to(p); else edit(slot);
    }
  };

  function edit(slot) {
    const isNew = slot === 'new';
    const p = places();
    const label = isNew ? 'New place' : slot === 'home' ? 'Home' : 'Work';
    const name = h('input.field', { type: 'text', placeholder: 'Name', 'aria-label': 'Name' });
    const addr = h('input.field', { type: 'text', placeholder: 'Address or place', 'aria-label': 'Address', value: isNew ? '' : p[slot] || '' });
    const actions = [['Cancel'], ['Save', () => {
      const a = addr.value.trim();
      if (isNew) { if (a) p.list.push({ name: name.value.trim() || a, address: a }); }
      else p[slot] = a || null;
      save(p);
    }, 'primary']];
    if (IX.gps.lat != null && IX.gps.status === 'live') actions.splice(1, 0, ['Use current position', () => {
      const a = `${IX.gps.lat.toFixed(6)},${IX.gps.lon.toFixed(6)}`;
      if (isNew) p.list.push({ name: name.value.trim() || 'Saved position', address: a }); else p[slot] = a;
      save(p);
    }]);
    IX.sheet(label, [isNew ? name : null, addr], actions);
    (isNew ? name : addr).focus();
  }

  function drawPlaces() {
    const p = places();
    IX.clear(r.places);
    [['home', 'Home', 'home'], ['work', 'Work', 'pin']].forEach(([slot, label, icon]) => r.places.appendChild(h('li',
      h('button.place-go', { type: 'button', onclick: () => IX.navigate.saved(slot) }, IX.iconEl(icon), h('span', h('b', label), h('small', p[slot] || 'Not set'))),
      h('button.textbtn', { type: 'button', onclick: () => edit(slot) }, p[slot] ? 'Edit' : 'Set'))));
    p.list.forEach((item, i) => r.places.appendChild(h('li',
      h('button.place-go', { type: 'button', onclick: () => IX.navigate.to(item.address) }, IX.iconEl('pin'), h('span', h('b', item.name), h('small', item.address))),
      IX.iconButton('Remove ' + item.name, 'close', () => { const q = places(); q.list.splice(i, 1); save(q); }))));
  }

  function preview() {
    if (IX.current !== 'navigation') return;
    const g = IX.gps;
    let message = null;
    if (window.IX_PREVIEW) message = 'The map preview cannot load in this preview page.';
    else if (!IX.system.online) message = 'The map preview needs an internet connection.';
    else if (IX.mode.effective === 'driving') message = 'Map preview is hidden while driving. Use Google Maps for guidance.';
    else if (g.lat == null) message = 'Turn on GPS to preview your position.';
    if (message) {
      previewAt = null;
      IX.clear(r.map).appendChild(h('div.map-empty', IX.iconEl('pin'), h('p', message),
        g.lat == null && g.status !== 'live' && !window.IX_PREVIEW ? IX.button('Turn on GPS', 'gps', IX.gps.request) : null));
      return;
    }
    if (previewAt && Math.abs(previewAt[0] - g.lat) < 0.003 && Math.abs(previewAt[1] - g.lon) < 0.003) return;
    previewAt = [g.lat, g.lon];
    const d = 0.006;
    IX.clear(r.map).append(
      h('iframe', { title: 'Map of current position', loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin',
        src: `https://www.openstreetmap.org/export/embed.html?bbox=${g.lon - d * 1.6},${g.lat - d},${g.lon + d * 1.6},${g.lat + d}&layer=mapnik&marker=${g.lat},${g.lon}` }),
      h('small.attrib', 'Position preview © OpenStreetMap contributors'));
  }

  function guidance() {
    if (!IX.native.available || IX.current !== 'navigation') return;
    IX.native.call('getNav').then(n => {
      IX.clear(r.guide);
      if (!n.permission) r.guide.append(h('p', 'Allow notification access to mirror Google Maps guidance here.'),
        IX.button('Open notification access', 'bell', () => IX.native.call('openSettings', { page: 'notifications' })));
      else if (!n.active) r.guide.append(h('p', 'No active Google Maps route.'));
      else r.guide.append(h('b', n.title || 'Route active'), h('p', n.text || ''), h('small', n.sub || ''));
    }).catch(() => {});
  }

  function mount(el) {
    r.map = h('div.map');
    r.places = h('ul.places');
    r.guide = h('div.guidance', h('p', IX.native.available ? 'Checking for an active route.' :
      'Turn-by-turn status, distance and arrival time stay in Google Maps. The Android app can mirror them here.'));
    el.append(h('div.nav-screen',
      h('div.nav-side',
        IX.button('Search destination', 'search', () => IX.navigate.search(), 'primary wide'),
        IX.button('Open Google Maps', 'nav', () => IX.navigate.open(), 'wide'),
        r.places,
        h('button.textbtn', { type: 'button', onclick: () => edit('new') }, 'Add a place')),
      h('div.nav-main', r.guide, r.map)));
    drawPlaces();
    IX.on('places', drawPlaces);
    ['gps', 'mode', 'system'].forEach(t => IX.on(t, preview));
    IX.on('screen', s => { if (s === 'navigation') { preview(); guidance(); } else if (previewAt) { previewAt = null; IX.clear(r.map); } });
    setInterval(guidance, 3000);
  }

  IX.screens.navigation = { title: 'Navigation', icon: 'nav', driving: true, mount };
})(window.IX);
