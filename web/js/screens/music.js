/* Full music player. */
'use strict';
(function (IX) {
  const h = IX.h;
  let root, r = {}, key = '', raf = 0;

  function mount(el) {
    r.art = h('div.art-frame');
    r.source = h('p.source');
    r.title = h('h2.track-title'); r.artist = h('p.track-artist');
    r.canvas = h('canvas.visualiser', { width: 640, height: 90, 'aria-hidden': 'true' });
    r.seek = h('input.range', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Playback position',
      onchange: e => { IX.media.seek(e.target.value / 1000); r.seeking = false; }, oninput: () => { r.seeking = true; } });
    r.pos = h('span'); r.dur = h('span');
    r.prev = IX.iconButton('Previous track', 'prev', IX.media.prev);
    r.play = IX.iconButton('Play', 'play', IX.media.toggle, 'main');
    r.next = IX.iconButton('Next track', 'next', IX.media.next);
    r.vol = h('input.range', { type: 'range', min: 0, max: 100, value: 100, 'aria-label': 'Volume', oninput: e => IX.media.setVolume(e.target.value / 100) });
    r.list = h('ol.queue');
    r.access = h('div.notice', h('p', 'To show and control Spotify, YouTube Music and other players, allow notification access. Android uses it to reveal active media sessions.'),
      IX.button('Open notification access', 'bell', () => IX.native.call('openSettings', { page: 'notifications' }).catch(e => IX.toast(e.message, 'warn'))));

    el.append(h('div.music',
      h('div.music-art', r.art),
      h('div.music-main',
        r.source, r.title, r.artist, r.canvas,
        h('div.seek', r.pos, r.seek, r.dur),
        h('div.transport.big', r.prev, r.play, r.next),
        h('div.volume', IX.iconEl('volume'), r.vol)),
      h('aside.music-side',
        IX.button('Choose music files', 'folder', IX.media.pickFiles, 'wide'),
        h('p.hint', 'Files play on this device and are chosen again after a restart.'),
        r.access, r.list)));
    root = el;
    IX.on('media', () => { if (IX.current === 'music') update(); });
    IX.on('screen', s => { if (s === 'music') update(); else stopVis(); });
    update();
  }

  function update() {
    const c = IX.media.current();
    const k = c ? [c.title, c.artist, c.art, c.source, IX.media.tracks().length, IX.media.index()].join('|') : 'none';
    if (k !== key) {
      key = k;
      IX.clear(r.art).appendChild(IX.trackArt(c, 'large'));
      IX.text(r.source, c ? 'Playing from ' + c.source.replace(/^This device$/, 'this device') : 'No active source');
      IX.text(r.title, c ? c.title || 'Unknown title' : 'Nothing playing');
      IX.text(r.artist, c ? [c.artist, c.album].filter(Boolean).join(' · ') || 'Artist not tagged' : 'Choose files to start listening');
      IX.clear(r.list);
      IX.media.tracks().forEach((t, i) => r.list.appendChild(h('li', h('button', {
        type: 'button', 'aria-current': String(i === IX.media.index()), onclick: () => IX.media.playIndex(i)
      }, h('b', t.title), h('small', t.artist || '')))));
    }
    const has = !!c;
    r.prev.disabled = r.next.disabled = !has;
    const icon = c && c.playing ? 'pause' : 'play';
    if (r.play.dataset.i !== icon) { r.play.dataset.i = icon; r.play.innerHTML = IX.icon(icon); r.play.setAttribute('aria-label', icon === 'play' ? 'Play' : 'Pause'); }
    const known = c && c.duration > 0 && isFinite(c.position);
    r.seek.disabled = !known;
    if (!r.seeking) r.seek.value = known ? Math.round(c.position / c.duration * 1000) : 0;
    r.seek.style.setProperty('--fill', (r.seek.value / 10) + '%');
    IX.text(r.pos, IX.fmt.mediaTime(c ? c.position : NaN));
    IX.text(r.dur, IX.fmt.mediaTime(c ? c.duration : NaN));
    r.vol.value = Math.round(IX.media.volume * 100);
    r.vol.style.setProperty('--fill', r.vol.value + '%');
    r.access.hidden = !(IX.native.available && IX.media.native && !IX.media.native.permission);
    const vis = !!(c && c.playing && c.kind === 'local' && IX.media.analyser() && IX.settings.motion !== 'off' && IX.mode.effective !== 'driving');
    r.canvas.hidden = !vis;
    if (vis && !raf) draw(); else if (!vis) stopVis();
  }

  function stopVis() { cancelAnimationFrame(raf); raf = 0; }

  function draw() {
    const an = IX.media.analyser();
    if (!an || IX.current !== 'music' || r.canvas.hidden) { raf = 0; return; }
    const g = r.canvas.getContext('2d'), data = new Uint8Array(an.frequencyBinCount);
    an.getByteFrequencyData(data);
    g.clearRect(0, 0, 640, 90);
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#79CFFF';
    for (let i = 0; i < 48; i++) {
      const v = data[i] / 255, height = Math.max(2, v * 84);
      g.globalAlpha = 0.35 + v * 0.65;
      g.fillRect(i * 13.4, 45 - height / 2, 5, height);
    }
    raf = requestAnimationFrame(draw);
  }

  IX.screens.music = { title: 'Music', icon: 'music', driving: true, mount };
})(window.IX);
