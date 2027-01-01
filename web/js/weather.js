/* Weather from Open-Meteo (free for non-commercial use, no key, CC BY 4.0). */
'use strict';
(function (IX) {
  const REFRESH_MS = 20 * 60 * 1000;
  const W = IX.weather = {
    data: IX.store.get('weather', null),
    place: IX.store.get('weatherPlace', { mode: 'gps' }),
    loading: false, error: null, lastTry: 0
  };

  W.describe = (code, isDay) => {
    if (code === 0) return ['Clear', isDay === 0 ? 'moon' : 'sun'];
    if (code <= 2) return [code === 1 ? 'Mostly clear' : 'Partly cloudy', 'cloud'];
    if (code === 3) return ['Overcast', 'cloud'];
    if (code === 45 || code === 48) return ['Fog', 'fog'];
    if (code >= 51 && code <= 57) return ['Drizzle', 'rain'];
    if (code >= 61 && code <= 67) return ['Rain', 'rain'];
    if (code >= 71 && code <= 77) return ['Snow', 'snow'];
    if (code >= 80 && code <= 82) return ['Showers', 'rain'];
    if (code >= 85 && code <= 86) return ['Snow showers', 'snow'];
    if (code >= 95) return ['Thunderstorm', 'storm'];
    return ['Unknown', 'cloud'];
  };
  /* Values are cached in metric and converted for display. */
  W.temp = c => c == null ? '–' : Math.round(IX.settings.tempUnit === 'f' ? c * 9 / 5 + 32 : c) + '°';
  W.wind = kmh => kmh == null ? '–' : IX.settings.speedUnit === 'mph' ? Math.round(kmh * 0.621371) + ' mph' : Math.round(kmh) + ' km/h';
  W.compass = d => d == null ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
  W.isStale = () => !W.data || Date.now() - W.data.fetched > 2 * REFRESH_MS;

  function target() {
    if (W.place.mode === 'manual') return W.place;
    if (IX.gps.lat != null) return { lat: IX.gps.lat, lon: IX.gps.lon, name: IX.gps.place || 'Current position' };
    return null;
  }
  W.hasTarget = () => !!target();

  W.refresh = force => {
    const t = target();
    if (W.loading || !t) return;
    if (window.IX_PREVIEW) { W.error = 'This preview cannot reach the internet. Weather works in the hosted or Android version.'; IX.emit('weather'); return; }
    if (!IX.system.online) { W.error = 'No internet connection. Weather cannot be refreshed.'; IX.emit('weather'); return; }
    if (!force && Date.now() - W.lastTry < 60000) return;
    if (!force && W.data && Date.now() - W.data.fetched < REFRESH_MS) return;
    W.loading = true; W.lastTry = Date.now(); IX.emit('weather');
    const q = new URLSearchParams({
      latitude: t.lat.toFixed(3), longitude: t.lon.toFixed(3), timezone: 'auto', forecast_days: '6',
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max'
    });
    fetch('https://api.open-meteo.com/v1/forecast?' + q)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => {
        const c = j.current, d = j.daily;
        W.data = {
          fetched: Date.now(), name: t.name,
          temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m,
          code: c.weather_code, isDay: c.is_day, wind: c.wind_speed_10m, windDir: c.wind_direction_10m,
          days: d.time.map((date, i) => ({
            date, code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i],
            sunrise: d.sunrise[i], sunset: d.sunset[i], rain: d.precipitation_probability_max[i]
          }))
        };
        W.error = null;
        IX.store.set('weather', W.data);
      })
      .catch(() => { W.error = 'The weather service could not be reached.'; })
      .finally(() => { W.loading = false; IX.emit('weather'); });
  };

  W.setPlace = place => {
    W.place = place; IX.store.set('weatherPlace', place);
    W.data = null; IX.store.remove('weather'); W.lastTry = 0;
    W.refresh(true); IX.emit('weather');
  };

  W.search = name => fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=' + encodeURIComponent(name))
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(j => (j.results || []).map(x => ({ mode: 'manual', lat: x.latitude, lon: x.longitude, name: x.name, region: [x.admin1, x.country].filter(Boolean).join(', ') })));

  IX.on('gps', () => { if (IX.gps.status === 'live') W.refresh(false); });
  window.addEventListener('online', () => W.refresh(true));
  setInterval(() => W.refresh(false), 60000);
})(window.IX);
