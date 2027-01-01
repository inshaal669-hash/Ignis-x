/* Music. Two real sources:
   1. Local files the driver picks, played here (title, artist and artwork from ID3 tags).
   2. In the Android app, whatever other app holds a media session (Spotify, YouTube Music, ...). */
'use strict';
(function (IX) {
  const audio = new Audio();
  audio.preload = 'metadata';
  let tracks = [], index = -1, ctx = null, analyser = null;

  const M = IX.media = { native: null, nativeAt: 0, analyser: () => analyser, tracks: () => tracks, index: () => index };

  /* ---------- ID3v2.3 / 2.4 ---------- */
  function decode(bytes, enc) {
    const label = enc === 0 ? 'latin1' : enc === 1 ? 'utf-16' : enc === 2 ? 'utf-16be' : 'utf-8';
    return new TextDecoder(label).decode(bytes).replace(/\u0000+$/, '').replace(/^\uFEFF/, '');
  }
  M.parseID3 = buffer => {
    const b = new Uint8Array(buffer), out = {};
    if (b.length < 10 || b[0] !== 73 || b[1] !== 68 || b[2] !== 51) return out;
    const ver = b[3];
    if (ver < 3 || ver > 4) return out;
    const sync = i => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
    const plain = i => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const end = Math.min(b.length, 10 + sync(6));
    let p = 10;
    if (b[5] & 0x40) p += ver === 4 ? sync(10) : plain(10) + 4;
    while (p + 10 <= end) {
      const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
      const size = ver === 4 ? sync(p + 4) : plain(p + 4);
      if (!/^[A-Z0-9]{4}$/.test(id) || size <= 0 || p + 10 + size > b.length) break;
      const body = b.subarray(p + 10, p + 10 + size);
      if (id === 'TIT2' || id === 'TPE1' || id === 'TALB') {
        const v = decode(body.subarray(1), body[0]).trim();
        if (v) out[{ TIT2: 'title', TPE1: 'artist', TALB: 'album' }[id]] = v;
      } else if (id === 'APIC') {
        const enc = body[0];
        let i = 1;
        while (i < body.length && body[i] !== 0) i++;
        const mime = decode(body.subarray(1, i), 0) || 'image/jpeg';
        i += 2; /* terminator and picture type */
        if (enc === 1 || enc === 2) { while (i + 1 < body.length && (body[i] || body[i + 1])) i += 2; i += 2; }
        else { while (i < body.length && body[i]) i++; i += 1; }
        if (/^image\/(jpe?g|png|webp|gif)$/i.test(mime) && i < body.length) out.picture = new Blob([body.slice(i)], { type: mime });
      }
      p += 10 + size;
    }
    return out;
  };

  async function readTags(file) {
    try {
      const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
      if (head[0] !== 73 || head[1] !== 68 || head[2] !== 51) return {};
      const size = ((head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9]) + 10;
      return M.parseID3(await file.slice(0, Math.min(size, 8e6)).arrayBuffer());
    } catch (e) { return {}; }
  }

  M.addFiles = async fileList => {
    const files = Array.from(fileList).filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name));
    if (!files.length) { IX.toast('No audio files were selected.', 'warn'); return; }
    const start = tracks.length;
    for (const file of files) {
      const tags = await readTags(file);
      tracks.push({
        url: URL.createObjectURL(file),
        title: tags.title || file.name.replace(/\.[^.]+$/, ''),
        artist: tags.artist || null, album: tags.album || null,
        art: tags.picture ? URL.createObjectURL(tags.picture) : null
      });
    }
    load(start, true);
  };

  M.pickFiles = () => {
    const input = IX.h('input', { type: 'file', accept: 'audio/*', multiple: true, onchange: e => M.addFiles(e.target.files) });
    input.click();
  };

  function setupAnalyser() {
    if (analyser) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      const src = ctx.createMediaElementSource(audio);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      src.connect(analyser);
      analyser.connect(ctx.destination);
    } catch (e) { analyser = null; }
  }

  function load(i, autoplay) {
    if (!tracks[i]) return;
    index = i;
    audio.src = tracks[i].url;
    if (autoplay) play();
    IX.emit('media');
  }
  function play() {
    setupAnalyser();
    audio.play().catch(e => {
      if (e.name === 'NotAllowedError') IX.toast('Press play to start.', 'info');
      else IX.toast('This file cannot be played.', 'warn');
      IX.emit('media');
    });
  }

  /* The source in charge: our player while it is playing, else another app's session, else our loaded track. */
  M.current = () => {
    const t = tracks[index];
    const n = M.native && M.native.active ? M.native : null;
    if (t && (!audio.paused || !n)) {
      return {
        source: 'This device', kind: 'local', title: t.title, artist: t.artist, album: t.album, art: t.art,
        playing: !audio.paused, position: audio.currentTime, duration: audio.duration
      };
    }
    if (n) {
      const drift = n.playing ? (Date.now() - M.nativeAt) / 1000 : 0;
      return {
        source: n.source, kind: 'native', title: n.title, artist: n.artist, album: n.album, art: n.art,
        playing: n.playing, position: n.position == null ? NaN : n.position + drift, duration: n.duration == null ? NaN : n.duration
      };
    }
    return null;
  };

  M.toggle = () => {
    const c = M.current();
    if (!c) { M.pickFiles(); return; }
    if (c.kind === 'native') return nativeCommand(c.playing ? 'pause' : 'play');
    if (audio.paused) play(); else audio.pause();
  };
  M.next = () => {
    const c = M.current();
    if (!c) return;
    if (c.kind === 'native') return nativeCommand('next');
    load((index + 1) % tracks.length, !audio.paused);
  };
  M.prev = () => {
    const c = M.current();
    if (!c) return;
    if (c.kind === 'native') return nativeCommand('prev');
    if (audio.currentTime > 4 || tracks.length === 1) audio.currentTime = 0;
    else load((index - 1 + tracks.length) % tracks.length, !audio.paused);
  };
  M.seek = fraction => {
    const c = M.current();
    if (!c || !isFinite(c.duration) || !c.duration) return;
    const pos = fraction * c.duration;
    if (c.kind === 'native') return nativeCommand('seek', pos);
    audio.currentTime = pos;
  };
  M.playIndex = i => load(i, true);
  M.setVolume = v => {
    if (IX.native.available) IX.native.call('setVolume', { level: v }).catch(e => IX.toast(e.message, 'warn'));
    else audio.volume = v;
    M.volume = v;
  };
  M.volume = 1;

  function nativeCommand(cmd, value) {
    IX.native.call('mediaCommand', { cmd, value }).then(() => setTimeout(M.poll, 250)).catch(e => IX.toast(e.message, 'warn'));
  }
  M.poll = () => {
    if (!IX.native.available || document.hidden) return;
    IX.native.call('getMedia').then(m => {
      M.native = m; M.nativeAt = Date.now();
      if (typeof m.volume === 'number') M.volume = m.volume;
      IX.emit('media');
    }).catch(() => {});
  };
  if (IX.native.available) { setInterval(M.poll, 1500); M.poll(); }

  audio.addEventListener('ended', () => load((index + 1) % tracks.length, tracks.length > 1));
  ['play', 'pause', 'timeupdate', 'durationchange', 'emptied'].forEach(ev => audio.addEventListener(ev, () => IX.emit('media')));
  audio.addEventListener('error', () => { if (audio.src) IX.toast('This file cannot be played.', 'warn'); });

  if ('mediaSession' in navigator) {
    let shown = null;
    audio.addEventListener('play', () => {
      const t = tracks[index];
      if (!t || shown === t || !window.MediaMetadata) return;
      shown = t;
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || '' });
    });
    [['play', () => play()], ['pause', () => audio.pause()], ['previoustrack', () => M.prev()], ['nexttrack', () => M.next()]]
      .forEach(([a, f]) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { /* unsupported action */ } });
  }
})(window.IX);
