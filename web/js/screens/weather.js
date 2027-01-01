/* Weather screen. */
'use strict';
(function (IX) {
  const h = IX.h;
  let body, status;

  function choosePlace() {
    const input = h('input.field', { type: 'search', placeholder: 'City or town', 'aria-label': 'City or town' });
    const results = h('ul.pick');
    const go = () => {
      const q = input.value.trim();
      if (q.length < 2) return;
      IX.clear(results).appendChild(h('li.hint', 'Searching…'));
      IX.weather.search(q).then(list => {
        IX.clear(results);
        if (!list.length) results.appendChild(h('li.hint', 'No places found with that name.'));
        list.forEach(p => results.appendChild(h('li', h('button', { type: 'button', onclick: () => { IX.closeSheet(); IX.weather.setPlace(p); } },
          h('b', p.name), h('small', p.region)))));
      }).catch(() => IX.clear(results).appendChild(h('li.hint', 'Search failed. Check the internet connection.')));
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    IX.sheet('Weather location', [input, IX.button('Search', 'search', go, 'primary wide'), results,
      IX.button('Use GPS position', 'gps', () => { IX.closeSheet(); IX.weather.setPlace({ mode: 'gps' }); if (IX.gps.status !== 'live') IX.gps.request(); }, 'wide')]);
    input.focus();
  }

  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  const clock = iso => IX.fmt.time(new Date(iso));

  function update() {
    if (IX.current !== 'weather') return;
    const W = IX.weather, d = W.data;
    IX.text(status, W.loading ? 'Refreshing…' : W.error ? W.error + (d ? ' Showing data from ' + ago(d.fetched) + '.' : '') : d ? 'Updated ' + ago(d.fetched) : '');
    status.classList.toggle('warn', !!W.error || (!!d && W.isStale()));
    IX.clear(body);
    if (!d) {
      body.appendChild(h('div.empty-state', IX.iconEl('cloud'), h('h2', 'No weather yet'),
        h('p', W.hasTarget() ? 'Refresh to load the forecast.' : 'Choose a town, or turn on GPS.'),
        h('div.row-buttons', IX.button('Choose a town', 'search', choosePlace, 'primary'), IX.button('Turn on GPS', 'gps', IX.gps.request))));
      return;
    }
    const [label, icon] = W.describe(d.code, d.isDay), today = d.days[0];
    body.append(
      h('div.wx-now',
        h('div.wx-temp', IX.iconEl(icon, 'huge'), h('b', W.temp(d.temp))),
        h('div', h('h2', label), h('p', d.name), h('p.hint', 'Feels like ' + W.temp(d.feels)))),
      h('dl.wx-facts',
        h('div', h('dt', 'Humidity'), h('dd', d.humidity == null ? '–' : d.humidity + '%')),
        h('div', h('dt', 'Wind'), h('dd', W.wind(d.wind) + ' ' + W.compass(d.windDir))),
        h('div', h('dt', 'Sunrise'), h('dd', today ? clock(today.sunrise) : '–')),
        h('div', h('dt', 'Sunset'), h('dd', today ? clock(today.sunset) : '–'))),
      h('ul.wx-days', d.days.map((day, i) => h('li',
        h('b', i === 0 && new Date(d.fetched).toDateString() === new Date().toDateString() ? 'Today' : new Date(day.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })),
        IX.iconEl(W.describe(day.code, 1)[1]),
        h('span', W.temp(day.max)), h('small', W.temp(day.min)),
        h('small.rain', day.rain == null ? '' : day.rain + '% rain')))));
  }

  function mount(el) {
    status = h('p.status-line'); body = h('div.wx-body');
    el.append(h('div.weather',
      h('div.toolbar', IX.button('Change location', 'pin', choosePlace), IX.button('Refresh', 'refresh', () => {
        if (!IX.weather.hasTarget()) return choosePlace();
        IX.weather.refresh(true);
      }), status),
      body, h('p.hint', 'Needs internet. Forecast data by Open-Meteo.com (CC BY 4.0).')));
    ['weather', 'settings', 'system'].forEach(t => IX.on(t, update));
    IX.on('screen', s => { if (s === 'weather') { IX.weather.refresh(false); update(); } });
  }

  IX.screens.weather = { title: 'Weather', icon: 'weather', mount };
})(window.IX);
