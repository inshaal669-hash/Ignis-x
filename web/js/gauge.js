/* The speed instrument. Five faces share one value and one animator.
   With no trusted reading the face shows dashes and stays unlit. */
'use strict';
(function (IX) {
  const START = 135, SWEEP = 270; /* degrees, clockwise from 3 o'clock */
  const C = 250;
  const pt = (angle, r) => {
    const a = angle * Math.PI / 180;
    return [(C + r * Math.cos(a)).toFixed(2), (C + r * Math.sin(a)).toFixed(2)];
  };
  const arc = (r, from, to) => {
    const [x1, y1] = pt(from, r), [x2, y2] = pt(to, r);
    return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const scale = () => IX.settings.speedUnit === 'mph' ? { max: 120, major: 20, minor: 5 } : { max: 200, major: 20, minor: 5 };

  function ticks(outer, long, short, labelR) {
    const s = scale();
    let out = '';
    for (let v = 0; v <= s.max; v += s.minor) {
      const major = v % s.major === 0, a = START + SWEEP * v / s.max;
      const [x1, y1] = pt(a, outer), [x2, y2] = pt(a, outer - (major ? long : short));
      out += `<line class="g-tick${major ? ' major' : ''}" data-v="${v}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
      if (major && labelR) {
        const [lx, ly] = pt(a, labelR);
        out += `<text class="g-label" data-v="${v}" x="${lx}" y="${ly}">${v}</text>`;
      }
    }
    return out;
  }

  const faces = {
    /* Original: fine ring, inner scale, illuminated arc with a travelling marker */
    arc: () => `
      <path class="g-hair" d="${arc(238, START, START + SWEEP)}"/>
      <path class="g-track" d="${arc(222, START, START + SWEEP)}" stroke-width="7"/>
      <path class="g-glow g-fill" d="${arc(222, START, START + SWEEP)}" stroke-width="22" pathLength="1000"/>
      <path class="g-lit g-fill" d="${arc(222, START, START + SWEEP)}" stroke-width="7" pathLength="1000"/>
      ${ticks(208, 14, 6, 172)}
      <g class="g-pointer"><path class="g-marker" d="M${C + 200} ${C}L${C + 236} ${C - 3.500}V${C + 3.500}Z"/></g>`,
    /* Classic instrument: metal bezel and a physical-style needle */
    dial: () => `
      <path class="g-face" d="${arc(232, START - 8, START + SWEEP + 8)}"/>
      <path class="g-bezel" d="${arc(236, START - 8, START + SWEEP + 8)}"/>
      <path class="g-hair" d="${arc(224, START - 6, START + SWEEP + 6)}"/>
      ${ticks(218, 22, 10, 171)}
      <path class="g-lit g-fill" d="${arc(228, START, START + SWEEP)}" stroke-width="3" pathLength="1000"/>
      <g class="g-pointer"><path class="g-needle" d="M${C + 98} ${C - 4}L${C + 205} ${C - 1.200}V${C + 1.200}L${C + 98} ${C + 4}Z"/></g>`,
    /* Sport: 45 discrete blocks, redline colouring above 75 % */
    segments: () => {
      let blocks = '';
      for (let i = 0; i < 45; i++) {
        const from = START + i * 6 + 1.2, to = START + i * 6 + 4.8;
        blocks += `<path class="g-seg${i >= 34 ? ' hot' : ''}" data-i="${i}" d="${arc(214, from, to)}"/>`;
      }
      return `<path class="g-hair" d="${arc(242, START, START + SWEEP)}"/>${blocks}${ticks(185, 10, 4, 156)}`;
    },
    /* Horizon: a wide shallow arc above the number */
    band: () => `
      <path class="g-track" d="${arc(236, 180, 360)}" stroke-width="3"/>
      <path class="g-glow g-fill" d="${arc(236, 180, 360)}" stroke-width="18" pathLength="1000"/>
      <path class="g-lit g-fill" d="${arc(236, 180, 360)}" stroke-width="5" pathLength="1000"/>
      ${bandTicks()}`,
    /* Midnight: the number and one thin line */
    minimal: () => `
      <path class="g-track" d="M70 366H430" stroke-width="2"/>
      <path class="g-lit g-fill" d="M70 366H430" stroke-width="2" pathLength="1000"/>`
  };
  function bandTicks() {
    const s = scale();
    let out = '';
    for (let v = 0; v <= s.max; v += s.major) {
      const a = 180 + 180 * v / s.max;
      const [x1, y1] = pt(a, 224), [x2, y2] = pt(a, 214), [lx, ly] = pt(a, 196);
      out += `<line class="g-tick major" data-v="${v}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
      if (v % (s.major * 2) === 0) out += `<text class="g-label" data-v="${v}" x="${lx}" y="${ly}">${v}</text>`;
    }
    return out;
  }

  IX.createGauge = host => {
    let face = null, unit = null, target = null, shown = 0, raf = 0, els = {};

    function build() {
      face = IX.settings.gauge || IX.preset().gauge;
      unit = IX.settings.speedUnit;
      host.innerHTML = `<div class="gauge gauge-${face}">
        <svg viewBox="0 0 500 ${face === 'band' || face === 'minimal' ? 430 : 440}" aria-hidden="true">
          <defs><linearGradient id="gArc" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="var(--accent)" stop-opacity=".25"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>
          ${faces[face]()}
        </svg>
        <div class="g-read" role="status" aria-live="off">
          <span class="g-value"></span><span class="g-unit">${IX.fmt.speedLabel()}</span><span class="g-note"></span>
        </div></div>`;
      const q = s => host.querySelector(s), all = s => Array.from(host.querySelectorAll(s));
      els = { root: q('.gauge'), value: q('.g-value'), note: q('.g-note'), fills: all('.g-fill'), pointer: q('.g-pointer'), segs: all('.g-seg'), marks: all('[data-v]') };
      paint();
    }

    function paint() {
      const has = target != null;
      const max = scale().max;
      const frac = has ? Math.min(shown / max, 1) : 0;
      els.root.classList.toggle('no-data', !has);
      IX.text(els.value, has ? String(Math.round(shown)) : '– –');
      els.fills.forEach(f => { f.style.strokeDasharray = (frac * 1000).toFixed(1) + ' 1000'; f.style.opacity = frac > 0.001 ? '' : '0'; });
      if (els.pointer) els.pointer.style.transform = `rotate(${(START + SWEEP * frac).toFixed(2)}deg)`;
      if (els.segs.length) { const lit = Math.round(frac * 45); els.segs.forEach((s, i) => s.classList.toggle('on', i < lit)); }
      els.marks.forEach(m => m.classList.toggle('passed', has && +m.dataset.v <= shown));
    }

    function step() {
      const diff = target - shown;
      shown = Math.abs(diff) < 0.3 ? target : shown + diff * 0.16;
      paint();
      raf = shown === target ? 0 : requestAnimationFrame(step);
    }

    const api = {
      set(value, note) {
        const was = target;
        target = value;
        IX.text(els.note, note || '');
        if (value == null) { cancelAnimationFrame(raf); raf = 0; shown = 0; paint(); return; }
        if (was == null || IX.settings.motion === 'off' || document.hidden) { cancelAnimationFrame(raf); raf = 0; shown = value; paint(); return; }
        if (!raf) raf = requestAnimationFrame(step);
      },
      refresh(force) {
        if (force || face !== (IX.settings.gauge || IX.preset().gauge) || unit !== IX.settings.speedUnit) {
          cancelAnimationFrame(raf); raf = 0;
          if (unit !== IX.settings.speedUnit) target = null;
          build();
        }
      }
    };
    build();
    return api;
  };
})(window.IX);
