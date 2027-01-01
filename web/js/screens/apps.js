/* Launcher. In the Android app it lists what is really installed.
   In a browser it holds web shortcuts, labelled as such. */
'use strict';
(function (IX) {
  const h = IX.h;
  let r = {}, editing = false, installed = [];

  const WEB = [
    { id: 'maps', name: 'Google Maps', url: 'https://www.google.com/maps', icon: 'nav', fav: true },
    { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com', icon: 'music', fav: true },
    { id: 'ytm', name: 'YouTube Music', url: 'https://music.youtube.com', icon: 'play', fav: true },
    { id: 'phone', name: 'Phone', url: 'tel:', icon: 'phone' },
    { id: 'browser', name: 'Browser', url: 'https://www.google.com', icon: 'globe' }
  ];
  const SYSTEM = [
    { id: 'sys:dialer', name: 'Phone', system: 'dialer', icon: 'phone' },
    { id: 'sys:browser', name: 'Browser', system: 'browser', icon: 'globe' },
    { id: 'sys:bluetooth', name: 'Bluetooth', system: 'bluetooth', icon: 'link' },
    { id: 'sys:settings', name: 'Settings', system: 'settings', icon: 'settings' }
  ];
  const KNOWN = ['com.google.android.apps.maps', 'com.spotify.music', 'com.google.android.apps.youtube.music'];
  const storeKey = IX.native.available ? 'apps.android' : 'apps.web';

  let list = IX.store.get(storeKey, null);
  const size = () => IX.store.get('apps.size', 'm');
  const save = () => { IX.store.set(storeKey, list); IX.emit('apps'); draw(); };

  const A = IX.apps = {
    items: () => list || [],
    favourites: () => (list || []).filter(a => a.fav),
    glyph(a) {
      const app = a.pkg && installed.find(x => x.pkg === a.pkg);
      if (app && app.icon) return h('img', { src: app.icon, alt: '' });
      if (a.icon) return IX.iconEl(a.icon);
      return h('span.letter', (a.name || '?').charAt(0).toUpperCase());
    },
    open(a) {
      if (a.pkg) return IX.native.call('launchApp', { pkg: a.pkg }).catch(e => IX.toast(e.message, 'warn'));
      if (a.system) return IX.native.call('openSystem', { which: a.system }).catch(e => IX.toast(e.message, 'warn'));
      if (window.IX_PREVIEW && a.url.indexOf('tel:') === 0) return IX.toast('The dialler cannot be opened from this preview.', 'warn');
      if (a.url.indexOf('tel:') === 0) { window.location.href = a.url; return; }
      IX.openExternal(a.url);
    },
    async load() {
      if (!IX.native.available) { if (!list) { list = WEB.slice(); } IX.emit('apps'); draw(); return; }
      try {
        installed = await IX.native.call('listApps', {}, 30000);
        if (!list) {
          list = KNOWN.map(p => installed.find(a => a.pkg === p)).filter(Boolean)
            .map(a => ({ id: a.pkg, pkg: a.pkg, name: a.label, fav: true })).concat(SYSTEM);
        }
        /* drop shortcuts to apps that have been uninstalled */
        list = list.filter(a => !a.pkg || installed.some(x => x.pkg === a.pkg));
        save();
      } catch (e) { IX.toast(e.message, 'warn'); }
    }
  };

  function move(i, by) {
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    save();
  }

  function addSheet() {
    if (IX.native.available) {
      const ul = h('ul.pick');
      const search = h('input.field', { type: 'search', placeholder: 'Search installed apps', 'aria-label': 'Search installed apps', oninput: () => fill(search.value) });
      const fill = q => {
        IX.clear(ul);
        const have = new Set(list.map(a => a.id));
        installed.filter(a => !have.has(a.pkg) && a.label.toLowerCase().includes(q.toLowerCase())).forEach(a => ul.appendChild(h('li', h('button', {
          type: 'button', onclick: () => { list.push({ id: a.pkg, pkg: a.pkg, name: a.label }); save(); fill(search.value); }
        }, a.icon ? h('img', { src: a.icon, alt: '' }) : null, h('b', a.label)))));
        SYSTEM.filter(a => !have.has(a.id)).forEach(a => ul.appendChild(h('li', h('button', {
          type: 'button', onclick: () => { list.push(Object.assign({}, a)); save(); fill(search.value); }
        }, IX.iconEl(a.icon), h('b', a.name)))));
        if (!ul.children.length) ul.appendChild(h('li.hint', 'Nothing left to add.'));
      };
      fill('');
      IX.sheet('Add an app', [search, ul], [['Done']]);
      return;
    }
    const name = h('input.field', { type: 'text', placeholder: 'Name', 'aria-label': 'Shortcut name' });
    const url = h('input.field', { type: 'url', placeholder: 'https://', 'aria-label': 'Web address' });
    const missing = WEB.filter(w => !list.some(a => a.id === w.id));
    IX.sheet('Add a shortcut', [name, url,
      missing.length ? h('div.chips', missing.map(w => h('button', { type: 'button', onclick: () => { list.push(Object.assign({}, w)); save(); IX.closeSheet(); } }, w.name))) : null
    ], [['Cancel'], ['Add', () => {
      const u = url.value.trim();
      if (!/^https?:\/\//i.test(u)) return IX.toast('Enter a web address that starts with https://', 'warn');
      list.push({ id: 'web:' + Date.now(), name: name.value.trim() || new URL(u).hostname, url: u });
      save();
    }, 'primary']]);
  }

  function draw() {
    if (!r.grid) return;
    IX.clear(r.grid);
    r.grid.dataset.size = size();
    r.grid.classList.toggle('editing', editing);
    A.items().forEach((a, i) => {
      const tile = h('div.tile',
        h('button.tile-open', { type: 'button', onclick: () => { if (!editing) A.open(a); } },
          h('span.tile-glyph', A.glyph(a)), h('span.tile-name', a.name),
          a.url && /^https/.test(a.url) ? h('small', 'Web link') : null),
        editing ? h('div.tile-edit',
          IX.iconButton('Move ' + a.name + ' earlier', 'left', () => move(i, -1)),
          IX.iconButton((a.fav ? 'Remove ' : 'Add ') + a.name + (a.fav ? ' from favourites' : ' to favourites'), 'star', () => { a.fav = !a.fav; save(); }, a.fav ? 'on' : ''),
          IX.iconButton('Remove ' + a.name, 'close', () => { list.splice(i, 1); save(); }),
          IX.iconButton('Move ' + a.name + ' later', 'right', () => move(i, 1))) : null);
      r.grid.appendChild(tile);
    });
    if (!A.items().length) r.grid.appendChild(h('p.hint', 'No shortcuts. Select Add to choose some.'));
  }

  function mount(el) {
    r.grid = h('div.app-grid');
    r.edit = IX.button('Customise', 'palette', () => {
      editing = !editing;
      r.edit.querySelector('span:last-child').textContent = editing ? 'Done' : 'Customise';
      r.sizes.hidden = !editing;
      draw();
    });
    r.sizes = IX.segmented([['s', 'Compact'], ['m', 'Standard'], ['l', 'Large']], size(), v => { IX.store.set('apps.size', v); draw(); }, 'Tile size');
    r.sizes.hidden = true;
    el.append(h('div.apps',
      h('div.toolbar', r.edit, IX.button('Add', 'plus', addSheet), r.sizes),
      r.grid,
      h('p.hint', IX.native.available ? 'Apps installed on this device. Favourites also appear on the cockpit.' :
        'A browser cannot see installed apps, so these are web links. They may open the app if it is installed. Bluetooth and system settings need the Android app.')));
    A.load();
  }

  IX.screens.apps = { title: 'Apps', icon: 'apps', mount };
})(window.IX);
