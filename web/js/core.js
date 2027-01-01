/* IGNIS X core: namespace, event bus, settings store, DOM helpers, icons, formatting. */
'use strict';
window.IX = window.IX || {};

(function (IX) {
  IX.VERSION = '1.0.0';

  /* ---------- event bus ---------- */
  const listeners = {};
  IX.on = (topic, fn) => { (listeners[topic] = listeners[topic] || []).push(fn); };
  IX.emit = (topic, data) => (listeners[topic] || []).forEach(fn => {
    try { fn(data); } catch (e) { console.error('[ignis] listener for ' + topic, e); }
  });

  /* ---------- safe local storage ---------- */
  IX.store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('ignisx.' + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('ignisx.' + key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove(key) { try { localStorage.removeItem('ignisx.' + key); } catch (e) { /* storage blocked */ } }
  };

  /* ---------- settings ---------- */
  IX.DEFAULTS = {
    speedUnit: 'kmh', tempUnit: 'c', clock24: false, clockSeconds: false, clockStyle: 'standard',
    preset: 'original', accent: null, background: null, layout: 'classic', gauge: null, font: null,
    motion: 'full', startup: true, sounds: false, volume: 0.4,
    panels: { drive: true, location: true, trip: true, music: true, nav: true, car: true },
    musicPlacement: 'right', driveStyle: 'standard',
    modeSetting: 'auto', gpsEnabled: false, wakeLock: false, placeNames: false,
    carColor: 'silver'
  };

  function merge(base, extra) {
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    Object.keys(extra || {}).forEach(k => {
      if (!(k in base)) return;
      const b = base[k], v = extra[k];
      out[k] = (b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object') ? merge(b, v) : v;
    });
    return out;
  }
  IX.settings = merge(IX.DEFAULTS, IX.store.get('settings', {}));

  IX.set = (key, value) => {
    const parts = key.split('.');
    let obj = IX.settings;
    while (parts.length > 1) obj = obj[parts.shift()];
    obj[parts[0]] = value;
    if (!IX.store.set('settings', IX.settings)) IX.toast('Settings could not be saved in this browser.', 'warn');
    IX.emit('settings', key);
  };
  IX.resetSettings = () => {
    IX.settings = merge(IX.DEFAULTS, {});
    IX.store.set('settings', IX.settings);
    IX.emit('settings', '*');
  };

  /* ---------- DOM ---------- */
  IX.$ = (sel, root) => (root || document).querySelector(sel);
  IX.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* h('div.cls', {onclick}, child, 'text') */
  IX.h = (tag, attrs, ...children) => {
    const [name, ...classes] = tag.split('.');
    const el = document.createElement(name || 'div');
    if (classes.length) el.className = classes.join(' ');
    if (attrs != null && (attrs.nodeType || typeof attrs !== 'object' || Array.isArray(attrs))) { children.unshift(attrs); attrs = null; }
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v; /* only ever used with our own static SVG */
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    children.flat(3).forEach(c => {
      if (c == null || c === false) return;
      el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return el;
  };
  IX.clear = el => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  IX.text = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };

  /* ---------- icons: one 24px grid, one stroke weight ---------- */
  const P = {
    cockpit: '<path d="M4 17a9 9 0 1 1 16 0"/><path d="M12 13l4-4"/><circle cx="12" cy="13" r="1.4"/>',
    music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    nav: '<path d="M12 3l7 17-7-4-7 4z"/>',
    car: '<path d="M3 16v-3l2-1 2.5-4.5h8L19 12l2 1v3h-2"/><path d="M9 16h6"/><circle cx="7" cy="16.5" r="1.8"/><circle cx="17" cy="16.5" r="1.8"/>',
    apps: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    weather: '<path d="M7 18h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6-1.3A4.7 4.7 0 0 0 7 18z"/>',
    link: '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
    palette: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 7l6.5 1M12 12h9M12 17l6.5-1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    next: '<path d="M6 6l9 6-9 6zM18 6v12"/>',
    prev: '<path d="M18 6l-9 6 9 6zM6 6v12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    gps: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    battery: '<path d="M3 8h16v8H3zM21 10.5v3"/>',
    net: '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>',
    offline: '<path d="M4 20v-3M9 20v-7M3 3l18 18"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1.5 1.5 0 0 1-1.6 1.5C10.4 20 4 13.6 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    volume: '<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    star: '<path d="M12 3.5l2.6 5.5 6 .7-4.4 4.1 1.2 5.9-5.4-3-5.4 3 1.2-5.9L3.4 9.7l6-.7z"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2 6.5M20 4v7h-7"/>',
    bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 22h4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6-1.3A4.7 4.7 0 0 0 7 18z"/>',
    rain: '<path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.900 4.700 4.700 4.700 0 0 0 7 14zM8 17l-1 3M13 17l-1 3M18 17l-1 3"/>',
    snow: '<path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.900 4.700 4.700 4.700 0 0 0 7 14zM8 18v.5M12 20v.5M16 18v.5"/>',
    storm: '<path d="M7 14h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 6.900 4.700 4.700 4.700 0 0 0 7 14zM12 13l-2 5h4l-2 4"/>',
    fog: '<path d="M4 8h16M3 12h18M5 16h14M8 20h8"/>'
  };
  IX.icon = (name, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.info}</svg>`;
  IX.iconEl = (name, cls) => IX.h('span.ic', { html: IX.icon(name, cls) });

  IX.button = (label, icon, onclick, cls) => IX.h('button.btn' + (cls ? '.' + cls : ''), { type: 'button', onclick },
    icon ? IX.iconEl(icon) : null, label ? IX.h('span', label) : null);
  IX.iconButton = (label, icon, onclick, cls) => IX.h('button.iconbtn' + (cls ? '.' + cls : ''),
    { type: 'button', onclick, 'aria-label': label, title: label, html: IX.icon(icon) });

  /* segmented choice control */
  IX.segmented = (options, current, onpick, label) => {
    const wrap = IX.h('div.seg', { role: 'group', 'aria-label': label || '' });
    options.forEach(([value, text]) => wrap.appendChild(IX.h('button', {
      type: 'button', 'aria-pressed': String(value === current), 'data-v': String(value),
      onclick: e => {
        IX.$$('button', wrap).forEach(b => b.setAttribute('aria-pressed', 'false'));
        e.currentTarget.setAttribute('aria-pressed', 'true');
        onpick(value);
      }
    }, text)));
    return wrap;
  };
  IX.toggle = (label, checked, onchange, hint) => {
    const input = IX.h('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) });
    return IX.h('label.row', IX.h('span.row-text', IX.h('b', label), hint ? IX.h('small', hint) : null), input, IX.h('i.switch'));
  };

  /* ---------- toasts and sheets ---------- */
  IX.toast = (message, kind) => {
    const host = IX.$('#toasts');
    if (!host) return;
    if (IX.$$('.toast', host).some(t => t.textContent === message)) return;
    const t = IX.h('div.toast', { class: kind || 'info' }, message);
    host.appendChild(t);
    while (host.children.length > 3) host.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3800);
  };

  /* In-app dialog. actions: [[label, fn, cls]] */
  IX.sheet = (title, body, actions) => {
    IX.closeSheet();
    const close = IX.iconButton('Close', 'close', IX.closeSheet);
    const panel = IX.h('div.sheet-panel', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      IX.h('header', IX.h('h2', title), close),
      IX.h('div.sheet-body', body),
      actions && actions.length ? IX.h('footer', actions.map(([label, fn, cls]) =>
        IX.button(label, null, () => { IX.closeSheet(); if (fn) fn(); }, cls))) : null);
    const sheet = IX.h('div.sheet', { id: 'sheet', onclick: e => { if (e.target.id === 'sheet') IX.closeSheet(); } }, panel);
    document.body.appendChild(sheet);
    close.focus();
    return sheet;
  };
  IX.closeSheet = () => { const s = IX.$('#sheet'); if (s) s.remove(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') IX.closeSheet(); });

  /* ---------- formatting ---------- */
  IX.fmt = {
    speed(ms) { return ms == null ? null : ms * (IX.settings.speedUnit === 'mph' ? 2.2369362921 : 3.6); },
    speedLabel() { return IX.settings.speedUnit === 'mph' ? 'mph' : 'km/h'; },
    distance(m) {
      return IX.settings.speedUnit === 'mph' ? (m / 1609.344).toFixed(1) + ' mi' : (m / 1000).toFixed(1) + ' km';
    },
    duration(s) {
      const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
      return h ? h + ' h ' + m + ' min' : m + ' min';
    },
    clockParts(d) {
      let h = d.getHours();
      const suffix = IX.settings.clock24 ? '' : (h < 12 ? 'AM' : 'PM');
      if (!IX.settings.clock24) h = h % 12 || 12;
      const mm = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      const hh = IX.settings.clock24 ? String(h).padStart(2, '0') : String(h);
      return { time: hh + ':' + mm + (IX.settings.clockSeconds ? ':' + ss : ''), suffix };
    },
    time(d) { const p = IX.fmt.clockParts(d); return p.time + (p.suffix ? ' ' + p.suffix : ''); },
    mediaTime(s) {
      if (!isFinite(s) || s < 0) return '–:––';
      return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    }
  };

  IX.openExternal = url => {
    if (IX.native && IX.native.available) { IX.native.call('openUrl', { url }).catch(e => IX.toast(e.message, 'warn')); return; }
    const a = IX.h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' });
    document.body.appendChild(a); a.click(); a.remove();
  };
  IX.screens = {};
})(window.IX);
