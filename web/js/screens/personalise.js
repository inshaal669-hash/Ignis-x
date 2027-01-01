/* Personalisation centre. */
'use strict';
(function (IX) {
  const h = IX.h;
  let host;

  const group = (title, ...body) => h('section.group', h('h2', title), body);
  const choice = (label, key, options) => h('div.field-row', h('span', label),
    IX.segmented(options, IX.settings[key], v => { IX.set(key, v); }, label));

  function render() {
    const s = IX.settings, p = IX.preset();
    const scroll = host.scrollTop;
    IX.clear(host).append(
      group('Presets', h('div.presets', Object.entries(IX.PRESETS).map(([id, t]) => h('button.preset', {
        type: 'button', 'aria-pressed': String(id === s.preset),
        style: `--p-bg:${t.bg};--p-accent:${t.accent};--p-surface:${t.surface};--p-text:${t.text};--p-radius:${t.radius}`,
        onclick: () => {
          /* a preset resets the overrides so its own design shows */
          Object.assign(IX.settings, { preset: id, accent: null, gauge: null, font: null, background: null });
          IX.set('preset', id); IX.sound.confirm(); render();
        }
      }, h('i.preset-dial.face-' + t.gauge), h('b', t.name), h('small', t.line))))),

      group('Colour and backdrop',
        h('div.field-row', h('span', 'Accent'), h('div.swatches', IX.ACCENTS.map(([hex, name]) => h('button.swatch', {
          type: 'button', 'aria-label': name, title: name, style: 'background:' + hex, 'aria-pressed': String((s.accent || p.accent) === hex),
          onclick: () => { IX.set('accent', hex); render(); }
        })))),
        h('div.field-row', h('span', 'Backdrop'), IX.segmented([['ambient', 'Ambient'], ['horizon', 'Horizon'], ['vignette', 'Vignette'], ['brushed', 'Brushed'], ['weave', 'Weave'], ['solid', 'Solid']],
          s.background || p.backdrop, v => IX.set('background', v), 'Backdrop'))),

      group('Instrument',
        h('div.field-row', h('span', 'Speedometer'), IX.segmented([['arc', 'Arc'], ['dial', 'Needle'], ['segments', 'Segments'], ['band', 'Horizon'], ['minimal', 'Minimal']],
          s.gauge || p.gauge, v => IX.set('gauge', v), 'Speedometer design')),
        h('div.field-row', h('span', 'Typeface'), IX.segmented([['inter', 'Inter'], ['dmsans', 'DM Sans'], ['montserrat', 'Montserrat']],
          s.font || p.font, v => IX.set('font', v), 'Typeface')),
        choice('Clock style', 'clockStyle', [['standard', 'Standard'], ['light', 'Fine'], ['large', 'Large']])),

      group('Layout',
        choice('Cockpit', 'layout', [['classic', 'Centred'], ['left', 'Instrument left'], ['focus', 'Instrument only']]),
        choice('Music panel', 'musicPlacement', [['right', 'Right'], ['left', 'Left'], ['bottom', 'Bottom']]),
        choice('Driving mode', 'driveStyle', [['standard', 'Standard'], ['focus', 'Reduced'], ['contrast', 'High contrast']]),
        h('div.toggles', [['drive', 'Mode and GPS'], ['location', 'Location'], ['trip', 'Trip'], ['car', 'Car illustration'], ['music', 'Music'], ['nav', 'Navigation shortcuts']]
          .map(([key, label]) => IX.toggle(label, s.panels[key], v => IX.set('panels.' + key, v))))),

      group('Motion',
        choice('Animation', 'motion', [['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']]),
        h('div.toggles', IX.toggle('Startup sequence', s.startup, v => IX.set('startup', v))),
        IX.button('Play startup now', 'play', () => IX.startup(true))));
    host.scrollTop = scroll;
  }

  function mount(el) {
    host = h('div.personalise');
    el.appendChild(host);
    IX.on('screen', s => { if (s === 'personalise') render(); });
    render();
  }

  IX.screens.personalise = { title: 'Personalise', icon: 'palette', mount };
})(window.IX);
