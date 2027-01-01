/* OBD-II through an ELM327-compatible adapter.
   Browser: Bluetooth Low Energy adapters (Web Bluetooth).
   Android app: classic Bluetooth adapters (serial profile).
   Only parameters the car reports as supported are requested or shown. This module never clears codes. */
'use strict';
(function (IX) {
  const PARAMS = [
    { pid: 0x0C, key: 'rpm', name: 'Engine speed', unit: 'rpm', bytes: 2, f: (a, b) => (a * 256 + b) / 4, max: 7000 },
    { pid: 0x0D, key: 'speed', name: 'Vehicle speed (ECU)', unit: 'km/h', bytes: 1, f: a => a, max: 200 },
    { pid: 0x05, key: 'coolant', name: 'Coolant temperature', unit: '°C', bytes: 1, f: a => a - 40, max: 130 },
    { pid: 0x11, key: 'throttle', name: 'Throttle position', unit: '%', bytes: 1, f: a => a * 100 / 255, max: 100 },
    { pid: 0x04, key: 'load', name: 'Engine load', unit: '%', bytes: 1, f: a => a * 100 / 255, max: 100 },
    { pid: 0x2F, key: 'fuel', name: 'Fuel level', unit: '%', bytes: 1, f: a => a * 100 / 255, max: 100 },
    { pid: 0x42, key: 'ecuVolts', name: 'Control module voltage', unit: 'V', bytes: 2, f: (a, b) => (a * 256 + b) / 1000, max: 16 }
  ];

  const O = IX.obd = { PARAMS, status: 'disconnected', adapter: null, protocol: null, supported: new Set(), values: {}, volts: null, codes: null, error: null };
  let transport = null, polling = false, queue = Promise.resolve();

  /* ---------- parsing (pure functions) ---------- */
  const hexLines = raw => raw.replace(/SEARCHING\.\.\./g, '').split(/[\r\n]+/).map(l => l.replace(/[\s>]/g, '').toUpperCase()).filter(Boolean);

  O.parsePid = (raw, pid, count) => {
    const head = '41' + pid.toString(16).padStart(2, '0').toUpperCase();
    for (const line of hexLines(raw)) {
      const i = line.indexOf(head);
      if (i !== 0 || line.length < 4 + count * 2) continue;
      const bytes = [];
      for (let k = 0; k < count; k++) bytes.push(parseInt(line.substr(4 + k * 2, 2), 16));
      if (bytes.every(n => !isNaN(n))) return bytes;
    }
    return null;
  };

  O.parseSupported = (raw, base) => {
    const head = '41' + base.toString(16).padStart(2, '0').toUpperCase();
    const found = new Set();
    for (const line of hexLines(raw)) {
      if (line.indexOf(head) !== 0 || line.length < 12) continue;
      const bits = parseInt(line.substr(4, 8), 16) >>> 0;
      for (let i = 0; i < 32; i++) if (bits & (0x80000000 >>> i)) found.add(base + i + 1);
    }
    return found;
  };

  /* mode 03 / 07 replies. CAN replies carry a count byte; older protocols send fixed groups of three. */
  O.parseDtcs = (raw, isCan, modeByte) => {
    const lines = hexLines(raw);
    const messages = [];
    let multi = null;
    for (const line of lines) {
      if (/^[0-9A-F]{3}$/.test(line)) { multi = { len: parseInt(line, 16), data: '' }; messages.push(multi); continue; }
      const m = line.match(/^[0-9A-F]:([0-9A-F]+)$/);
      if (m && multi) { multi.data += m[1]; continue; }
      messages.push({ data: line });
    }
    const codes = [];
    for (const msg of messages) {
      let d = msg.len ? msg.data.slice(0, msg.len * 2) : msg.data;
      if (d.indexOf(modeByte) !== 0) continue;
      d = d.slice(2);
      let limit = Infinity;
      if (isCan) { limit = parseInt(d.slice(0, 2), 16); d = d.slice(2); }
      for (let i = 0; i + 4 <= d.length && i / 4 < limit; i += 4) {
        const word = d.substr(i, 4);
        if (word === '0000' || !/^[0-9A-F]{4}$/.test(word)) continue;
        const first = parseInt(word[0], 16);
        codes.push('PCBU'[first >> 2] + (first & 3) + word.slice(1));
      }
    }
    return Array.from(new Set(codes));
  };

  /* ---------- session ---------- */
  function send(cmd, timeout) {
    const run = () => transport ? transport.send(cmd, timeout || 4000) : Promise.reject(new Error('Adapter disconnected.'));
    const result = queue.then(run, run);
    queue = result.catch(() => {});
    return result;
  }
  const emit = () => IX.emit('obd');

  function fail(message) {
    O.error = message;
    O.disconnect(true);
    O.status = 'error';
    emit();
  }

  O.start = async t => {
    transport = t; queue = Promise.resolve();
    O.status = 'initialising'; O.error = null; O.adapter = t.name; O.values = {}; O.codes = null; O.supported = new Set(); emit();
    try {
      await send('ATZ', 6000);
      for (const cmd of ['ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATSP0']) await send(cmd);
      const first = await send('0100', 15000);
      O.supported = O.parseSupported(first, 0x00);
      if (!O.supported.size) {
        throw new Error('The adapter answered, but the car did not. Turn the ignition to ON and try again. Some Japanese-market cars do not answer generic OBD-II.');
      }
      if (O.supported.has(0x20)) O.parseSupported(await send('0120'), 0x20).forEach(p => O.supported.add(p));
      if (O.supported.has(0x40)) O.parseSupported(await send('0140'), 0x40).forEach(p => O.supported.add(p));
      O.protocol = (await send('ATDP')).replace(/[>\r\n]+/g, ' ').trim();
      O.protocolNumber = (await send('ATDPN')).replace(/[^0-9A-F]/gi, '').replace(/^A/i, '');
      O.status = 'connected'; emit();
      poll();
    } catch (e) { fail(e.message); }
  };

  async function poll() {
    if (polling) return;
    polling = true;
    let cycle = 0, misses = 0;
    const session = transport;
    while (transport === session && O.status === 'connected') {
      try {
        for (const p of PARAMS) {
          if (!O.supported.has(p.pid)) continue;
          const raw = await send('01' + p.pid.toString(16).padStart(2, '0').toUpperCase());
          const b = O.parsePid(raw, p.pid, p.bytes);
          O.values[p.key] = b ? p.f(b[0], b[1]) : null;
        }
        if (cycle % 5 === 0) {
          const v = (await send('ATRV')).match(/(\d+(\.\d+)?)\s*V/i);
          O.volts = v ? parseFloat(v[1]) : null;
        }
        misses = 0;
      } catch (e) {
        if (++misses >= 3 && transport === session) { polling = false; fail('The adapter stopped responding.'); return; }
      }
      cycle++;
      emit();
      await new Promise(r => setTimeout(r, document.hidden ? 3000 : 250));
    }
    polling = false;
  }

  O.readCodes = async () => {
    if (O.status !== 'connected') return;
    try {
      const can = /^[6-9]$/.test(O.protocolNumber || '');
      const stored = O.parseDtcs(await send('03', 8000), can, '43');
      const pend = O.parseDtcs(await send('07', 8000), can, '47');
      O.codes = { stored, pending: pend, at: Date.now() };
    } catch (e) { IX.toast('Could not read fault codes.', 'warn'); }
    emit();
  };

  O.disconnect = keepError => {
    const t = transport;
    transport = null; O.status = 'disconnected'; O.values = {}; O.volts = null; O.supported = new Set(); O.codes = null;
    if (!keepError) O.error = null;
    if (t) try { t.close(); } catch (e) { /* already closed */ }
    emit();
  };

  /* ---------- transports ---------- */
  function framed(name, write, close) {
    let buffer = '', waiter = null;
    const settle = (fn, arg) => { const w = waiter; if (!w) return; waiter = null; clearTimeout(w.timer); w[fn](arg); };
    return {
      name,
      receive(chunk) {
        buffer += chunk;
        const end = buffer.indexOf('>');
        if (end >= 0) { const msg = buffer.slice(0, end); buffer = ''; settle('resolve', msg); }
      },
      dropped() { settle('reject', new Error('Adapter disconnected.')); },
      send(cmd, timeout) {
        buffer = '';
        return new Promise((resolve, reject) => {
          waiter = { resolve, reject, timer: setTimeout(() => { waiter = null; reject(new Error('No response from the adapter.')); }, timeout) };
          Promise.resolve(write(cmd + '\r')).catch(e => settle('reject', e));
        });
      },
      close
    };
  }
  O.framed = framed;

  const BLE_SERVICES = [0xfff0, 0xffe0, 0x18f0, 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '6e400001-b5a3-f393-e0a9-e50e24dcca9e', '49535343-fe7d-4ae5-8fa9-9fafd205e455'];

  O.bleSupported = () => !!navigator.bluetooth && !window.IX_PREVIEW;

  O.connectBle = async () => {
    let device;
    try { device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES }); }
    catch (e) { if (e.name !== 'NotFoundError') IX.toast('Bluetooth is not available: ' + e.message, 'warn'); return; }
    O.status = 'connecting'; O.adapter = device.name || 'Unnamed adapter'; O.error = null; emit();
    try {
      const server = await device.gatt.connect();
      let writer = null, notifier = null;
      for (const service of await server.getPrimaryServices()) {
        const chars = await service.getCharacteristics();
        const n = chars.find(c => c.properties.notify || c.properties.indicate);
        const w = chars.find(c => c.properties.writeWithoutResponse || c.properties.write);
        if (n && w) { notifier = n; writer = w; break; }
      }
      if (!writer) throw new Error('This device does not look like an ELM327 adapter.');
      const t = framed(device.name || 'BLE adapter', async text => {
        const data = new TextEncoder().encode(text);
        if (writer.properties.writeWithoutResponse) await writer.writeValueWithoutResponse(data);
        else await writer.writeValue(data);
      }, () => device.gatt.disconnect());
      await notifier.startNotifications();
      notifier.addEventListener('characteristicvaluechanged', e => t.receive(new TextDecoder().decode(e.target.value)));
      device.addEventListener('gattserverdisconnected', () => { t.dropped(); if (transport === t) fail('The adapter disconnected.'); });
      await O.start(t);
    } catch (e) {
      if (device.gatt.connected) device.gatt.disconnect();
      fail(e.message || 'Could not connect.');
    }
  };

  O.pairedDevices = () => IX.native.call('obdDevices', {}, 30000);

  O.connectNative = async (address, name) => {
    O.status = 'connecting'; O.adapter = name; O.error = null; emit();
    try {
      await IX.native.call('obdConnect', { address }, 25000);
      const t = {
        name,
        send: (cmd, timeout) => IX.native.call('obdSend', { cmd, timeout }, timeout + 2000),
        close: () => IX.native.call('obdDisconnect').catch(() => {})
      };
      await O.start(t);
    } catch (e) { fail(e.message); }
  };
})(window.IX);
