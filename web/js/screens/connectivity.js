/* Connectivity centre: what is actually connected, and what each permission is for. */
'use strict';
(function (IX) {
  const h = IX.h;
  let listEl, notesEl, bt = null, notes = null;

  function card(icon, name, value, detail, action) {
    return h('div.conn', IX.iconEl(icon), h('div', h('h3', name), h('b', value), h('small', detail)), action || null);
  }
  const open = page => () => IX.native.call('openSettings', { page }).catch(e => IX.toast(e.message, 'warn'));

  function refreshNative() {
    if (!IX.native.available || IX.current !== 'connectivity') return;
    IX.native.call('getBluetooth').then(v => { bt = v; draw(); }).catch(() => {});
    IX.native.call('getNotifications').then(v => { notes = v; drawNotes(); }).catch(() => {});
  }

  function draw() {
    if (IX.current !== 'connectivity') return;
    const s = IX.system, g = IX.gps, O = IX.obd, b = s.battery;
    let btCard;
    if (!IX.native.available) btCard = card('link', 'Bluetooth', 'Not visible to a browser', 'The Android app can show the car audio connection.');
    else if (!bt) btCard = card('link', 'Bluetooth', 'Checking…', '');
    else if (!bt.supported) btCard = card('link', 'Bluetooth', 'Not available', 'This device has no Bluetooth.');
    else if (!bt.permission) btCard = card('link', 'Bluetooth', 'Permission needed', 'Used to list connected devices and reach an OBD-II adapter.',
      IX.button('Allow', null, () => IX.native.call('requestBluetoothPermission', {}, 60000).then(refreshNative).catch(e => IX.toast(e.message, 'warn'))));
    else btCard = card('link', 'Bluetooth', bt.enabled ? 'On' : 'Off', bt.connected && bt.connected.length ? 'Connected: ' + bt.connected.join(', ') : 'No audio device connected', IX.button('Settings', null, open('bluetooth')));

    IX.clear(listEl).append(
      card(s.online ? 'net' : 'offline', 'Internet', s.online ? 'Online' : 'Offline', s.online ? (s.netType ? 'Connection quality class: ' + s.netType : 'Connection type not reported') : 'Clock, GPS speed and settings still work.'),
      btCard,
      card('gps', 'Location', g.status === 'live' ? g.quality() + ' signal' : g.statusText(), 'Used for speed, trip, position and local weather.',
        ['off', 'denied', 'blocked'].includes(g.status) ? IX.button('Turn on', null, g.request) : IX.button('Turn off', null, () => { g.stop(); draw(); })),
      card('battery', 'Device battery', b ? Math.round(b.level * 100) + '%' : 'Not reported', b ? (b.charging ? 'Charging' : 'On battery') : 'This browser does not share battery information.'),
      card('car', 'OBD-II adapter', O.status === 'connected' ? O.adapter : O.status === 'error' ? 'Connection failed' : 'Not connected', O.error || 'Set up on the Vehicle screen.', IX.button('Open', null, () => IX.go('vehicle'))),
      card('sun', 'Keep screen on', IX.wake.active ? 'Active' : 'Off', IX.wake.supported ? 'Stops the display sleeping while IGNIS X is open.' : 'Not supported by this browser.',
        IX.wake.supported ? IX.button(IX.settings.wakeLock ? 'Turn off' : 'Turn on', null, () => { IX.set('wakeLock', !IX.settings.wakeLock); IX.wake.apply(); }) : null));
  }

  function drawNotes() {
    if (IX.current !== 'connectivity') return;
    IX.clear(notesEl);
    notesEl.appendChild(h('h2', 'Notifications'));
    if (!IX.native.available) { notesEl.appendChild(h('p.hint', 'A web page cannot read your phone’s notifications or calls. The Android app can list notifications if you allow it.')); return; }
    if (!notes) return;
    if (!notes.permission) {
      notesEl.append(h('p', 'With notification access, IGNIS X lists notifications while parked, controls music players and mirrors Maps guidance. Nothing is stored or sent anywhere.'),
        IX.button('Open notification access', 'bell', open('notifications'), 'primary'));
      return;
    }
    if (!notes.items.length) notesEl.appendChild(h('p.hint', 'No notifications.'));
    notes.items.forEach(n => notesEl.appendChild(h('article.note', h('small', n.app), h('b', n.title || ''), h('p', n.text || ''))));
  }

  function mount(el) {
    listEl = h('div.conn-grid'); notesEl = h('section.notes');
    el.append(h('div.connectivity', listEl, notesEl));
    ['system', 'gps', 'obd', 'settings'].forEach(t => IX.on(t, draw));
    IX.on('screen', s => { if (s === 'connectivity') { draw(); drawNotes(); refreshNative(); } });
    setInterval(refreshNative, 5000);
  }

  IX.screens.connectivity = { title: 'Connectivity', icon: 'link', mount };
})(window.IX);
