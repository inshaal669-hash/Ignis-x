/* Vehicle: presentation view and live OBD-II readings. */
'use strict';
(function (IX) {
  const h = IX.h;
  let r = {}, view = 'side', tab = 'presentation', sig = '';

  function drawCar() { r.stage.innerHTML = IX.carArt(view); }

  function presentation() {
    r.stage = h('div.stage');
    const speed = h('b');
    r.speed = speed;
    const box = h('div.presentation',
      h('div.pres-controls',
        IX.segmented([['side', 'Side'], ['front', 'Front']], view, v => { view = v; drawCar(); }, 'View'),
        h('div.swatches', { role: 'group', 'aria-label': 'Illustration paint colour' }, IX.PAINTS.map(c => h('button.swatch.paint-' + c, {
          type: 'button', 'aria-label': c, 'aria-pressed': String(c === IX.settings.carColor),
          onclick: e => { IX.set('carColor', c); IX.$$('.swatch', box).forEach(s => s.setAttribute('aria-pressed', String(s === e.currentTarget))); drawCar(); }
        })))),
      r.stage,
      h('div.pres-foot', h('p', 'Toyota Belta, drawn for IGNIS X. An illustration, not a scan of your car.'), h('p.pres-speed', 'GPS speed ', speed)));
    drawCar();
    return box;
  }

  function diagnostics() {
    r.state = h('div.obd-state');
    r.readings = h('div.readings');
    r.codes = h('div.codes');
    return h('div.diagnostics', r.state, r.readings, r.codes);
  }

  async function chooseNative() {
    try {
      const list = await IX.obd.pairedDevices();
      if (!list.length) return IX.sheet('No paired adapters', h('p', 'Pair the adapter in Android Bluetooth settings first. The PIN is usually 1234 or 0000.'),
        [['Close'], ['Bluetooth settings', () => IX.native.call('openSettings', { page: 'bluetooth' }), 'primary']]);
      IX.sheet('Choose your adapter', h('ul.pick', list.map(d => h('li', h('button', {
        type: 'button', onclick: () => { IX.closeSheet(); IX.obd.connectNative(d.address, d.name); }
      }, h('b', d.name), h('small', d.address))))));
    } catch (e) { IX.toast(e.message, 'warn'); }
  }

  function connectButtons() {
    const out = [];
    if (IX.native.available) out.push(IX.button('Connect paired adapter', 'link', chooseNative, 'primary'));
    else if (IX.obd.bleSupported()) out.push(IX.button('Connect Bluetooth LE adapter', 'link', IX.obd.connectBle, 'primary'));
    else out.push(h('p.hint', window.IX_PREVIEW ? 'Adapter connection is blocked in this preview.' :
      'This browser cannot use Bluetooth. Use Chrome on Android with a Bluetooth LE adapter, or install the Android app for classic adapters.'));
    return out;
  }

  function update() {
    const O = IX.obd;
    IX.text(r.speed, IX.gps.speed != null && IX.gps.status === 'live' ? Math.round(IX.fmt.speed(IX.gps.speed)) + ' ' + IX.fmt.speedLabel() : 'unavailable');
    const state = [O.status, O.error, O.protocol].join('|');
    if (state !== sig) {
      sig = state;
      const label = { disconnected: 'No adapter connected', connecting: 'Connecting…', initialising: 'Asking the car which readings it supports…', connected: 'Connected to ' + O.adapter, error: 'Could not connect' }[O.status];
      IX.clear(r.state).append(
        h('div', h('h2', label), h('p', O.error || (O.status === 'connected' ? 'Protocol: ' + (O.protocol || 'not reported') :
          'Plug an ELM327 adapter into the port under the dashboard and switch the ignition to ON. A Japanese-market Belta may answer only partly, or not at all.'))),
        h('div.obd-actions', O.status === 'connected' ? [IX.button('Read fault codes', 'search', O.readCodes), IX.button('Disconnect', 'close', () => O.disconnect())] :
          O.status === 'connecting' || O.status === 'initialising' ? IX.button('Cancel', 'close', () => O.disconnect()) : connectButtons()));
    }
    IX.clear(r.readings);
    const connected = O.status === 'connected';
    const cards = O.PARAMS.map(p => {
      const sup = connected && O.supported.has(p.pid), v = O.values[p.key];
      const text = sup && v != null ? (p.unit === 'V' ? v.toFixed(1) : Math.round(v)) : '–';
      return reading(p.name, text, p.unit, !connected ? 'Not connected' : !sup ? 'Not supported by this car' : v == null ? 'No reply' : '', sup && v != null ? v / p.max : 0);
    });
    cards.push(reading('Battery voltage (adapter)', connected && O.volts != null ? O.volts.toFixed(1) : '–', 'V',
      !connected ? 'Not connected' : O.volts == null ? 'No reply' : '', O.volts ? O.volts / 16 : 0));
    r.readings.append(...cards);
    IX.clear(r.codes);
    if (O.codes) {
      const list = (title, codes) => h('div', h('h3', title), codes.length ? h('ul', codes.map(c => h('li', c))) : h('p', 'None reported'));
      r.codes.append(list('Stored fault codes', O.codes.stored), list('Pending fault codes', O.codes.pending),
        h('p.hint', 'IGNIS X reads codes only. It does not clear them.'));
    }
  }

  function reading(name, value, unit, note, frac) {
    return h('div.reading' + (note ? '.off' : ''), h('h3', name), h('p', h('b', value), h('span', unit)),
      h('div.meter', h('i', { style: `transform:scaleX(${Math.max(0, Math.min(frac, 1))})` })), h('small', note));
  }

  function mount(el) {
    const pres = presentation(), diag = diagnostics();
    diag.hidden = true;
    el.append(h('div.vehicle',
      IX.segmented([['presentation', 'Presentation'], ['diagnostics', 'Diagnostics']], tab, v => {
        tab = v; pres.hidden = v !== 'presentation'; diag.hidden = v !== 'diagnostics';
      }, 'Vehicle view'),
      pres, diag));
    ['obd', 'gps', 'settings'].forEach(t => IX.on(t, () => { if (IX.current === 'vehicle') update(); }));
    IX.on('screen', s => { if (s === 'vehicle') { drawCar(); sig = ''; update(); } });
    update();
  }

  IX.screens.vehicle = { title: 'Vehicle', icon: 'car', mount };
})(window.IX);
