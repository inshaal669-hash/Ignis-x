/* Platform layer: talks to the Android app when present, otherwise reports "not available".
   The Android side exposes one origin-restricted message channel named IgnisNative. */
'use strict';
(function (IX) {
  const channel = window.IgnisNative && typeof window.IgnisNative.postMessage === 'function' ? window.IgnisNative : null;
  const pending = new Map();
  let seq = 0;

  if (channel) {
    channel.onmessage = event => {
      let msg;
      try { msg = JSON.parse(event.data); } catch (e) { return; }
      if (msg.event) { IX.emit('native:' + msg.event, msg.data); return; }
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.data);
      else p.reject(new Error(msg.error || 'The Android app could not do that.'));
    };
  }

  IX.native = {
    available: !!channel,
    call(method, args, timeoutMs) {
      if (!channel) return Promise.reject(new Error('This needs the IGNIS X Android app.'));
      return new Promise((resolve, reject) => {
        const id = ++seq;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('The Android app did not reply.')); }, timeoutMs || 12000);
        pending.set(id, { resolve, reject, timer });
        channel.postMessage(JSON.stringify({ id, method, args: args || {} }));
      });
    }
  };

  /* ---------- battery and network ---------- */
  IX.system = { battery: null, online: navigator.onLine !== false, netType: null };

  function readNet() {
    const c = navigator.connection;
    IX.system.online = navigator.onLine !== false;
    IX.system.netType = c && c.effectiveType ? c.effectiveType : null;
    IX.emit('system');
  }

  IX.system.start = () => {
    window.addEventListener('online', readNet);
    window.addEventListener('offline', () => { readNet(); IX.toast('You are offline. Weather and maps cannot refresh.', 'warn'); });
    if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', readNet);
    readNet();

    if (IX.native.available) {
      const poll = () => IX.native.call('getBattery').then(b => { IX.system.battery = b; IX.emit('system'); }).catch(() => {});
      poll(); setInterval(poll, 30000);
    } else if (navigator.getBattery) {
      navigator.getBattery().then(b => {
        const read = () => { IX.system.battery = { level: b.level, charging: b.charging }; IX.emit('system'); };
        ['levelchange', 'chargingchange'].forEach(ev => b.addEventListener(ev, read));
        read();
      }).catch(() => {});
    }
  };

  /* ---------- screen wake lock ---------- */
  let lock = null;
  IX.wake = {
    supported: 'wakeLock' in navigator || !!channel,
    active: false,
    async apply() {
      const want = IX.settings.wakeLock;
      if (channel) {
        IX.native.call('keepScreenOn', { on: want }).then(() => { IX.wake.active = want; IX.emit('system'); }).catch(() => {});
        return;
      }
      if (!('wakeLock' in navigator)) return;
      try {
        if (want && !lock && document.visibilityState === 'visible') {
          lock = await navigator.wakeLock.request('screen');
          lock.addEventListener('release', () => { lock = null; IX.wake.active = false; IX.emit('system'); });
        } else if (!want && lock) { await lock.release(); lock = null; }
        IX.wake.active = !!lock;
      } catch (e) { IX.wake.active = false; }
      IX.emit('system');
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') IX.wake.apply(); });

  IX.fullscreen = () => {
    const d = document;
    if (d.fullscreenElement) { d.exitFullscreen(); return; }
    const req = d.documentElement.requestFullscreen;
    if (!req) { IX.toast('Full screen is not supported here.', 'warn'); return; }
    d.documentElement.requestFullscreen()
      .then(() => screen.orientation && screen.orientation.lock ? screen.orientation.lock('landscape').catch(() => {}) : null)
      .catch(() => IX.toast('The browser refused full screen.', 'warn'));
  };
})(window.IX);
