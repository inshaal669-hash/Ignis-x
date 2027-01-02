package app.ignisx;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaMetadataRetriever;
import android.media.MediaPlayer;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Live data: GPS, trip, driving mode, music, weather and OBD-II. Survives screen changes. */
@SuppressLint("MissingPermission")
final class Car implements LocationListener {
    final Context context;
    final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());

    Car(Context context) {
        this.context = context.getApplicationContext();
        prefs = this.context.getSharedPreferences("ignisx", Context.MODE_PRIVATE);
        distance = prefs.getFloat("distance", 0);
        moving = prefs.getFloat("moving", 0);
        top = prefs.getFloat("top", 0);
        weather = prefs.getString("weather", null);
    }

    /* ---------- GPS, trip, mode ---------- */
    private Location fix;
    private long fixAt;
    boolean gpsOn;
    float distance, moving, top;
    private long fastSince, slowSince;
    private boolean driving, parked;

    void startGps() {
        LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        try {
            lm.removeUpdates(this);
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 500, 0, this, Looper.getMainLooper());
            gpsOn = true;
        } catch (SecurityException | IllegalArgumentException e) {
            gpsOn = false;
        }
    }

    void stopGps() {
        ((LocationManager) context.getSystemService(Context.LOCATION_SERVICE)).removeUpdates(this);
        gpsOn = false;
        fix = null;
        save();
    }

    boolean hasFix() {
        return fix != null && SystemClock.elapsedRealtime() - fixAt < 6000;
    }

    Location lastFix() {
        return fix;
    }

    /** Metres per second from the receiver itself, or null. Never estimated. */
    Float speed() {
        if (!hasFix() || !fix.hasSpeed() || (fix.hasAccuracy() && fix.getAccuracy() > 60)) return null;
        return fix.getSpeed() < 0.6f ? 0f : fix.getSpeed();
    }

    String gpsText() {
        if (!gpsOn) return "GPS off";
        if (!hasFix()) return "Searching for satellites";
        if (speed() == null) return "Position fixed, no speed yet";
        return fix.hasAccuracy() ? "GPS live, about " + Math.round(fix.getAccuracy()) + " m" : "GPS live";
    }

    @Override
    public void onLocationChanged(Location location) {
        long now = SystemClock.elapsedRealtime();
        boolean had = hasFix();
        float dt = (now - fixAt) / 1000f;
        fix = location;
        fixAt = now;
        Float v = speed();
        if (had && v != null && v > 0 && dt > 0 && dt <= 5) {
            distance += v * dt;
            moving += dt;
            top = Math.max(top, v);
        }
    }

    @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
    @Override public void onProviderEnabled(String provider) { }
    @Override public void onProviderDisabled(String provider) { fix = null; }

    /** Called twice a second. Losing the signal never unlocks the full interface. */
    void updateMode() {
        long now = SystemClock.elapsedRealtime();
        Float v = speed();
        if (v == null) {
            fastSince = slowSince = 0;
            parked = false;
        } else if (v >= 10 / 3.6f) {
            slowSince = 0;
            if (fastSince == 0) fastSince = now;
            if (now - fastSince >= 2500) {
                driving = true;
                parked = false;
            }
        } else {
            fastSince = 0;
            if (v > 3 / 3.6f) slowSince = 0;
            else {
                if (slowSince == 0) slowSince = now;
                if (!driving) parked = true;
                else if (now - slowSince >= 120000) {
                    driving = false;
                    parked = true;
                }
            }
        }
    }

    boolean driving() {
        String m = prefs.getString("mode", "auto");
        return m.equals("driving") || (m.equals("auto") && driving);
    }

    String modeText() {
        String m = prefs.getString("mode", "auto");
        if (!m.equals("auto")) return (m.equals("driving") ? "Driving" : "Parked") + " (manual)";
        return driving ? "Driving" : parked ? "Stationary" : "Motion unknown";
    }

    void resetTrip() {
        distance = moving = top = 0;
        save();
    }

    void save() {
        prefs.edit().putFloat("distance", distance).putFloat("moving", moving).putFloat("top", top).apply();
    }

    /* ---------- music: another app's session, or files chosen here ---------- */
    private MediaPlayer player;
    final List<Uri> tracks = new ArrayList<>();
    final List<String> titles = new ArrayList<>(), artists = new ArrayList<>();
    private int index = -1;
    private boolean prepared;

    static final class Track {
        String title, artist, source;
        boolean playing, local;
    }

    /** False in the Lite build, whose manifest leaves the notification listener out. */
    boolean hasListener() {
        try {
            context.getPackageManager().getServiceInfo(new ComponentName(context, NotificationService.class), 0);
            return true;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    boolean notificationAccess() {
        String s = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        return hasListener() && s != null && s.contains(context.getPackageName() + "/");
    }

    private MediaController session() {
        if (!notificationAccess()) return null;
        try {
            MediaSessionManager m = (MediaSessionManager) context.getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> all = m.getActiveSessions(new ComponentName(context, NotificationService.class));
            for (MediaController c : all) {
                PlaybackState s = c.getPlaybackState();
                if (s != null && s.getState() == PlaybackState.STATE_PLAYING) return c;
            }
            return all.isEmpty() ? null : all.get(0);
        } catch (SecurityException e) {
            return null;
        }
    }

    Track track() {
        boolean localPlaying = player != null && prepared && player.isPlaying();
        MediaController c = localPlaying ? null : session();
        if (c != null && c.getMetadata() != null) {
            MediaMetadata d = c.getMetadata();
            Track t = new Track();
            t.title = d.getString(MediaMetadata.METADATA_KEY_TITLE);
            t.artist = d.getString(MediaMetadata.METADATA_KEY_ARTIST);
            try {
                t.source = context.getPackageManager().getApplicationLabel(context.getPackageManager().getApplicationInfo(c.getPackageName(), 0)).toString();
            } catch (Exception e) {
                t.source = "Another app";
            }
            t.playing = c.getPlaybackState() != null && c.getPlaybackState().getState() == PlaybackState.STATE_PLAYING;
            return t;
        }
        if (index < 0) return null;
        Track t = new Track();
        t.title = titles.get(index);
        t.artist = artists.get(index);
        t.source = "This screen";
        t.local = true;
        t.playing = localPlaying;
        return t;
    }

    void addTrack(Uri uri) {
        String title = null, artist = null;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(context, uri);
            title = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            artist = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
        } catch (RuntimeException ignored) {
            // No readable tags.
        } finally {
            try {
                r.release();
            } catch (Exception ignored) {
                // Nothing to release.
            }
        }
        String name = uri.getLastPathSegment();
        tracks.add(uri);
        titles.add(title != null ? title : name != null ? name.substring(name.lastIndexOf('/') + 1) : "Unknown title");
        artists.add(artist != null ? artist : "");
    }

    void play(int i) {
        if (i < 0 || i >= tracks.size()) return;
        releasePlayer();
        index = i;
        player = new MediaPlayer();
        try {
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
            player.setDataSource(context, tracks.get(i));
            player.setOnPreparedListener(m -> {
                prepared = true;
                m.start();
            });
            player.setOnCompletionListener(m -> {
                if (tracks.size() > 1) play((index + 1) % tracks.size());
            });
            player.prepareAsync();
        } catch (Exception e) {
            releasePlayer();
        }
    }

    /** cmd: 0 previous, 1 play or pause, 2 next. Returns false when there is nothing to control. */
    boolean media(int cmd) {
        Track t = track();
        if (t == null) return false;
        if (!t.local) {
            MediaController c = session();
            if (c == null) return false;
            MediaController.TransportControls k = c.getTransportControls();
            if (cmd == 0) k.skipToPrevious();
            else if (cmd == 2) k.skipToNext();
            else if (t.playing) k.pause();
            else k.play();
        } else if (cmd == 1 && prepared) {
            if (player.isPlaying()) player.pause();
            else player.start();
        } else if (cmd != 1) {
            play((index + (cmd == 0 ? tracks.size() - 1 : 1)) % tracks.size());
        }
        return true;
    }

    void volume(int direction) {
        ((AudioManager) context.getSystemService(Context.AUDIO_SERVICE))
                .adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, AudioManager.FLAG_SHOW_UI);
    }

    private void releasePlayer() {
        if (player != null) player.release();
        player = null;
        prepared = false;
    }

    /* ---------- weather (Open-Meteo, CC BY 4.0) ---------- */
    String weather, weatherError;
    private long weatherTried;

    void refreshWeather(boolean force) {
        Location at = fix;
        float lat = prefs.getFloat("lat", 999), lon = prefs.getFloat("lon", 999);
        if (at != null) {
            lat = (float) at.getLatitude();
            lon = (float) at.getLongitude();
            prefs.edit().putFloat("lat", lat).putFloat("lon", lon).apply();
        }
        long age = System.currentTimeMillis() - prefs.getLong("weatherAt", 0);
        if (lat > 900 || (!force && (age < 1200000 || System.currentTimeMillis() - weatherTried < 60000))) return;
        weatherTried = System.currentTimeMillis();
        String url = String.format(Locale.US, "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&timezone=auto&forecast_days=5"
                + "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m"
                + "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset", lat, lon);
        new Thread(() -> {
            try {
                HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
                h.setConnectTimeout(10000);
                h.setReadTimeout(10000);
                StringBuilder body = new StringBuilder();
                try (BufferedReader in = new BufferedReader(new InputStreamReader(h.getInputStream(), "UTF-8"))) {
                    String line;
                    while ((line = in.readLine()) != null) body.append(line);
                }
                new JSONObject(body.toString()).getJSONObject("current");
                main.post(() -> {
                    weather = body.toString();
                    weatherError = null;
                    prefs.edit().putString("weather", weather).putLong("weatherAt", System.currentTimeMillis()).apply();
                });
            } catch (Exception e) {
                main.post(() -> weatherError = "Weather could not be refreshed. Check the internet connection.");
            }
        }).start();
    }

    /* ---------- OBD-II ---------- */
    private final ObdLink link = new ObdLink();
    private volatile int obdSession;
    volatile String obdStatus = "No adapter connected";
    volatile boolean obdConnected;
    volatile Set<Integer> supported = new java.util.HashSet<>();
    final Map<Integer, Double> values = new ConcurrentHashMap<>();
    volatile String adapterVolts = "", faultCodes = "";
    private volatile boolean wantCodes;

    void readCodes() {
        wantCodes = true;
    }

    void disconnectObd() {
        obdSession++;
        link.close();
        obdConnected = false;
        values.clear();
        adapterVolts = faultCodes = "";
        obdStatus = "No adapter connected";
    }

    void connectObd(BluetoothAdapter adapter, String address, String name) {
        disconnectObd();
        final int mine = ++obdSession;
        obdStatus = "Connecting to " + name + "…";
        new Thread(() -> {
            try {
                link.connect(adapter, address);
                link.send("ATZ", 6000);
                for (String cmd : new String[]{"ATE0", "ATL0", "ATS0", "ATH0", "ATSP0"}) link.send(cmd, 4000);
                Set<Integer> found = Obd.supported(link.send("0100", 15000), 0);
                if (found.isEmpty()) throw new Exception("The adapter answered, but the car did not. Turn the ignition ON. Some Japanese-market cars do not answer generic OBD-II.");
                if (found.contains(0x20)) found.addAll(Obd.supported(link.send("0120", 4000), 0x20));
                if (found.contains(0x40)) found.addAll(Obd.supported(link.send("0140", 4000), 0x40));
                boolean can = link.send("ATDPN", 4000).trim().matches("A?[6-9]");
                if (mine != obdSession) return;
                supported = found;
                obdConnected = true;
                obdStatus = "Connected to " + name;
                while (mine == obdSession) {
                    for (int pid : Obd.PIDS) {
                        if (!found.contains(pid)) continue;
                        Double v = Obd.value(link.send("01" + Obd.hex(pid), 4000), pid);
                        if (v != null) values.put(pid, v);
                        else values.remove(pid);
                    }
                    adapterVolts = link.send("ATRV", 4000).trim();
                    if (wantCodes) {
                        wantCodes = false;
                        faultCodes = "Stored: " + Obd.codes(link.send("03", 8000), can, "43")
                                + "   Pending: " + Obd.codes(link.send("07", 8000), can, "47");
                    }
                    Thread.sleep(300);
                }
            } catch (Exception e) {
                if (mine == obdSession) {
                    link.close();
                    obdConnected = false;
                    values.clear();
                    obdStatus = e.getMessage() != null ? e.getMessage() : "Could not connect.";
                }
            }
        }).start();
    }
}
