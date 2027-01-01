/* Six presets, each a full identity: palette, instrument face, typeface, corner geometry and backdrop. */
'use strict';
(function (IX) {
  IX.PRESETS = {
    original: {
      name: 'Original', line: 'Japanese factory elegance',
      bg: '#07090D', bg2: '#0D1219', surface: '#151C26', accent: '#79CFFF', accent2: '#A8BACB', text: '#F4F7FA', muted: '#8793A2', border: '#232C38',
      gauge: 'arc', font: 'inter', radius: '6px', backdrop: 'ambient'
    },
    obsidian: {
      name: 'Obsidian', line: 'Dark luxury with champagne light',
      bg: '#050506', bg2: '#0C0B0D', surface: '#161417', accent: '#D9BD8B', accent2: '#B9AD9C', text: '#F6F2EA', muted: '#948C82', border: '#2A2621',
      gauge: 'dial', font: 'montserrat', radius: '2px', backdrop: 'vignette'
    },
    titanium: {
      name: 'Titanium', line: 'Brushed silver and graphite',
      bg: '#14171B', bg2: '#1B1F25', surface: '#272D35', accent: '#D5DEE8', accent2: '#AAB4BF', text: '#FAFBFC', muted: '#97A1AD', border: '#3A424D',
      gauge: 'dial', font: 'dmsans', radius: '10px', backdrop: 'brushed'
    },
    arctic: {
      name: 'Arctic', line: 'Ice blue over a polar horizon',
      bg: '#06121F', bg2: '#0A1A2B', surface: '#11273D', accent: '#B5EAFF', accent2: '#8FB9D6', text: '#F2FBFF', muted: '#86A3BB', border: '#1E3C58',
      gauge: 'band', font: 'inter', radius: '16px', backdrop: 'horizon'
    },
    sport: {
      name: 'Sport', line: 'Performance cockpit',
      bg: '#0A0808', bg2: '#120E0E', surface: '#1D1617', accent: '#FF5348', accent2: '#FFB199', text: '#FFF7F5', muted: '#A38E8C', border: '#362526',
      gauge: 'segments', font: 'dmsans', radius: '0px', backdrop: 'weave'
    },
    midnight: {
      name: 'Midnight', line: 'Nothing but what matters',
      bg: '#000000', bg2: '#000000', surface: '#0B0D10', accent: '#8FB4D4', accent2: '#6F7B87', text: '#DDE3E9', muted: '#69737E', border: '#181C21',
      gauge: 'minimal', font: 'inter', radius: '4px', backdrop: 'solid'
    }
  };
  IX.ACCENTS = [['#79CFFF', 'Ignis blue'], ['#B5EAFF', 'Ice'], ['#D9BD8B', 'Champagne'], ['#D5DEE8', 'Silver'], ['#6FE0C2', 'Jade'], ['#FF5348', 'Signal red'], ['#FFA94D', 'Amber']];
  IX.preset = () => IX.PRESETS[IX.settings.preset] || IX.PRESETS.original;

  IX.applyTheme = () => {
    const s = IX.settings, p = IX.preset(), root = document.documentElement;
    const vars = {
      '--bg': p.bg, '--bg2': p.bg2, '--surface': p.surface, '--accent': s.accent || p.accent, '--accent2': p.accent2,
      '--text': p.text, '--muted': p.muted, '--border': p.border, '--radius': p.radius
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    Object.assign(root.dataset, {
      preset: s.preset, font: s.font || p.font, backdrop: s.background || p.backdrop, layout: s.layout,
      motion: s.motion, music: s.musicPlacement, drive: s.driveStyle, clock: s.clockStyle
    });
    IX.$$('[data-panel]').forEach(el => el.classList.toggle('panel-off', s.panels[el.dataset.panel] === false));
    const meta = IX.$('meta[name="theme-color"]');
    if (meta) meta.content = p.bg;
  };
})(window.IX);
