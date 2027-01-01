/* Shell: header, rail, router, startup. */
'use strict';
(function (IX) {
  const h = IX.h;
  const ORDER = ['cockpit', 'music', 'navigation', 'vehicle', 'apps', 'weather', 'connectivity', 'personalise', 'settings', 'about'];
  let head = {};

  IX.go = name => {
    let target = IX.screens[name] ? name : 'cockpit';
    if (IX.mode.effective === 'driving' && !IX.screens[target].driving) {
      IX.toast('Available when parked.', 'info');
      target = 'cockpit';
    }
    IX.current = target;
    IX.closeSheet();
    IX.$$('.screen').forEach(s => s.classList.toggle('active', s.dataset.screen === target));
    IX.$$('.rail button[data-go]').forEach(b => b.setAttribute('aria-current', b.dataset.go === target ? 'page' : 'false'));
    if (location.hash !== '#' + target) history.replaceState(null, '', '#' + target);
    IX.emit('screen', target);
  };

  function header() {
    head.time = h('b'); head.suffix = h('small'); head.date = h('span.date');
    head.wx = h('button.status.wx', { type: 'button', onclick: () => IX.go('weather') });
    head.gps = h('button.status', { type: 'button', onclick: () => ['off', 'denied', 'blocked'].includes(IX.gps.status) ? IX.gps.request() : IX.go('connectivity') });
    head.net = h('button.status', { type: 'button', onclick: () => IX.go('connectivity') });
    head.batt = h('button.status', { type: 'button', onclick: () => IX.go('connectivity') });
    IX.$('#header').append(
      h('div.brand', h('b.wordmark', 'IGNIS X'), h('span', 'Toyota Belta')),
      h('div.clock', head.time, head.suffix, head.date),
      h('div.statuses', head.wx, head.gps, head.net, head.batt));
  }

  function tick() {
    const now = new Date(), c = IX.fmt.clockParts(now);
    IX.text(head.time, c.time);
    IX.text(head.suffix, c.suffix);
    IX.text(head.date, now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));
  }

  function status(el, icon, text, label, cls) {
    const key = [icon, text, label, cls].join('|');
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.innerHTML = IX.icon(icon);
    if (text) el.appendChild(h('span', text));
    el.setAttribute('aria-label', label);
    el.title = label;
    el.classList.remove('ok', 'warn', 'dim');
    el.classList.add(cls);
  }

  function statuses() {
    const W = IX.weather, d = W.data;
    if (d && !W.isStale()) status(head.wx, W.describe(d.code, d.isDay)[1], W.temp(d.temp), `Weather: ${W.describe(d.code, d.isDay)[0]}, ${W.temp(d.temp)} in ${d.name}`, 'ok');
    else status(head.wx, 'cloud', '–', d ? 'Weather is out of date' : 'Weather not loaded', 'dim');
    const g = IX.gps;
    status(head.gps, 'gps', 'GPS', g.statusText(), g.status === 'live' ? 'ok' : ['off', 'requesting', 'searching'].includes(g.status) ? 'dim' : 'warn');
    const on = IX.system.online;
    status(head.net, on ? 'net' : 'offline', on ? '' : 'Offline', on ? 'Internet connected' : 'No internet', on ? 'ok' : 'warn');
    const b = IX.system.battery;
    head.batt.hidden = !b;
    if (b) status(head.batt, 'battery', Math.round(b.level * 100) + '%' + (b.charging ? ' +' : ''), 'Battery ' + Math.round(b.level * 100) + '%' + (b.charging ? ', charging' : ''), b.level < 0.2 && !b.charging ? 'warn' : 'ok');
  }

  function rail() {
    const nav = IX.$('#rail');
    ORDER.filter(n => n !== 'about').forEach(name => {
      const s = IX.screens[name];
      nav.appendChild(h('button', { type: 'button', 'data-go': name, class: s.driving ? 'drive' : 'park', onclick: () => IX.go(name) },
        IX.iconEl(s.icon), h('span', s.title)));
    });
    nav.appendChild(h('button.rail-mode', { type: 'button', onclick: IX.mode.choose }, IX.iconEl('car'), h('span', 'Mode')));
  }

  function applyMode() {
    document.body.dataset.mode = IX.mode.effective;
    if (IX.mode.effective === 'driving') {
      IX.closeSheet();
      if (IX.current && !IX.screens[IX.current].driving) IX.go('cockpit');
    }
  }

  /* ---------- startup sequence: about 2.8 s, tap to skip ---------- */
  IX.startup = force => {
    if (!force && (!IX.settings.startup || IX.settings.motion === 'off')) return;
    const old = IX.$('#startup');
    if (old) old.remove();
    const el = h('div.startup', { id: 'startup', role: 'presentation' },
      h('div.su-light'),
      h('div.su-car', { html: IX.carArt('side') }),
      h('div.su-title', h('h1.wordmark', 'IGNIS X'), h('p', 'TOYOTA BELTA'), h('p.su-edition', 'ULTIMATE EDITION')));
    document.body.appendChild(el);
    let done = false;
    const finish = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => el.remove(), 550); };
    el.addEventListener('click', finish);
    setTimeout(finish, IX.settings.motion === 'reduced' ? 1400 : 2800);
    IX.sound.startup();
  };

  function init() {
    IX.applyTheme();
    header();
    const main = IX.$('#main');
    ORDER.forEach(name => {
      const el = h('section.screen', { 'data-screen': name, 'aria-label': IX.screens[name].title });
      main.appendChild(el);
    });
    ORDER.forEach(name => IX.screens[name].mount(IX.$(`.screen[data-screen="${name}"]`)));
    rail();

    IX.on('mode', applyMode);
    ['gps', 'weather', 'system', 'settings'].forEach(t => IX.on(t, statuses));
    IX.on('settings', () => { IX.applyTheme(); tick(); });
    IX.on('media', () => document.body.classList.toggle('has-media', !!IX.media.current()));

    IX.system.start();
    IX.wake.apply();
    tick(); setInterval(tick, 1000);
    setInterval(statuses, 30000);
    statuses();
    applyMode();
    IX.go(location.hash.slice(1) || 'cockpit');
    IX.applyTheme();
    window.addEventListener('hashchange', () => { const n = location.hash.slice(1); if (IX.screens[n] && n !== IX.current) IX.go(n); });

    IX.startup(false);

    /* resume GPS only if the permission is still granted, so nothing prompts unasked */
    if (window.IX_PREVIEW) IX.gps.start();
    else if (IX.settings.gpsEnabled) {
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') IX.gps.start(); }).catch(() => IX.gps.start());
      } else IX.gps.start();
    }
    IX.weather.refresh(false);

    if ('serviceWorker' in navigator && !window.IX_PREVIEW && !IX.native.available && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(e => console.warn('[ignis] offline cache unavailable', e));
    }
  }
  init();
})(window.IX);
