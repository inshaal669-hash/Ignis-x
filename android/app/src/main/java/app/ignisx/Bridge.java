package app.ignisx;

import android.Manifest;
import android.app.Notification;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import android.util.Base64;
import android.view.WindowManager;

import androidx.webkit.JavaScriptReplyProxy;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Answers the JSON requests sent by web/js/platform.js. */
@SuppressWarnings({"MissingPermission", "deprecation"})
final class Bridge {
    private static final String MAPS = "com.google.android.apps.maps";

    private final MainActivity activity;
    private final ExecutorService background = Executors.newSingleThreadExecutor();
    private final ExecutorService obdThread = Executors.newSingleThreadExecutor();
    private final ObdLink obd = new ObdLink();
    private String artKey = "";
    private String artData;

    Bridge(MainActivity activity) {
        this.activity = activity;
    }

    void close() {
        obd.close();
        background.shutdownNow();
        obdThread.shutdownNow();
    }

    private interface Task {
        Object run() throws Exception;
    }

    void handle(String raw, JavaScriptReplyProxy reply) {
        final int id;
        final String method;
        final JSONObject args;
        try {
            JSONObject message = new JSONObject(raw);
            id = message.getInt("id");
            method = message.getString("method");
            args = message.optJSONObject("args") != null ? message.getJSONObject("args") : new JSONObject();
        } catch (JSONException e) {
            return;
        }

        switch (method) {
            case "getBattery": respond(reply, id, this::battery); break;
            case "keepScreenOn": respond(reply, id, () -> keepScreenOn(args.optBoolean("on"))); break;
            case "openUrl": respond(reply, id, () -> {
                activity.openExternal(Uri.parse(args.getString("url")));
                return true;
            }); break;
            case "openSettings": respond(reply, id, () -> openSystem(args.getString("page"))); break;
            case "openSystem": respond(reply, id, () -> openSystem(args.getString("which"))); break;
            case "launchApp": respond(reply, id, () -> launch(args.getString("pkg"))); break;
            case "listApps": later(background, reply, id, this::listApps); break;
            case "setVolume": respond(reply, id, () -> setVolume(args.getDouble("level"))); break;
            case "getMedia": respond(reply, id, this::media); break;
            case "mediaCommand": respond(reply, id, () -> mediaCommand(args)); break;
            case "getNotifications": respond(reply, id, this::notifications); break;
            case "getNav": respond(reply, id, this::navigation); break;
            case "getBluetooth": respond(reply, id, this::bluetooth); break;
            case "requestBluetoothPermission":
                withBluetooth(reply, id, () -> respond(reply, id, () -> true));
                break;
            case "obdDevices":
                withBluetooth(reply, id, () -> respond(reply, id, this::pairedDevices));
                break;
            case "obdConnect":
                withBluetooth(reply, id, () -> later(obdThread, reply, id, () -> {
                    obd.connect(adapter(), args.getString("address"));
                    return true;
                }));
                break;
            case "obdSend":
                later(obdThread, reply, id, () -> obd.send(args.getString("cmd"), args.optInt("timeout", 4000)));
                break;
            case "obdDisconnect":
                obd.close();
                respond(reply, id, () -> true);
                break;
            default:
                send(reply, id, false, "Unknown request: " + method);
        }
    }

    /* ---------- plumbing ---------- */

    private void respond(JavaScriptReplyProxy reply, int id, Task task) {
        try {
            send(reply, id, true, task.run());
        } catch (Exception e) {
            send(reply, id, false, e.getMessage() != null ? e.getMessage() : "Android could not do that.");
        }
    }

    private void later(ExecutorService thread, JavaScriptReplyProxy reply, int id, Task task) {
        thread.execute(() -> respond(reply, id, task));
    }

    private void send(JavaScriptReplyProxy reply, int id, boolean ok, Object value) {
        try {
            JSONObject out = new JSONObject().put("id", id).put("ok", ok);
            out.put(ok ? "data" : "error", value);
            String text = out.toString();
            activity.runOnUiThread(() -> reply.postMessage(text));
        } catch (JSONException ignored) {
            // The value came from our own code and is always encodable.
        }
    }

    private void withBluetooth(JavaScriptReplyProxy reply, int id, Runnable then) {
        if (Build.VERSION.SDK_INT < 31) {
            then.run();
            return;
        }
        activity.withPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, granted -> {
            if (granted) then.run();
            else send(reply, id, false, "Bluetooth permission was not given.");
        });
    }

    /* ---------- device ---------- */

    private Object battery() throws JSONException {
        Intent status = activity.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (status == null) return JSONObject.NULL;
        int level = status.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = status.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
        if (level < 0 || scale <= 0) return JSONObject.NULL;
        int state = status.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        return new JSONObject()
                .put("level", level / (double) scale)
                .put("charging", state == BatteryManager.BATTERY_STATUS_CHARGING || state == BatteryManager.BATTERY_STATUS_FULL);
    }

    private Object keepScreenOn(boolean on) {
        if (on) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        return true;
    }

    private Object openSystem(String which) {
        Intent intent;
        switch (which) {
            case "bluetooth": intent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS); break;
            case "notifications": intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS); break;
            case "dialer": intent = new Intent(Intent.ACTION_DIAL); break;
            case "browser": intent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER); break;
            default: intent = new Intent(Settings.ACTION_SETTINGS);
        }
        activity.startActivity(intent);
        return true;
    }

    private Object listApps() throws JSONException {
        PackageManager pm = activity.getPackageManager();
        Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> found = pm.queryIntentActivities(launcher, 0);
        found.sort(new ResolveInfo.DisplayNameComparator(pm));
        Set<String> seen = new LinkedHashSet<>();
        JSONArray out = new JSONArray();
        for (ResolveInfo info : found) {
            String pkg = info.activityInfo.packageName;
            if (pkg.equals(activity.getPackageName()) || !seen.add(pkg)) continue;
            out.put(new JSONObject()
                    .put("pkg", pkg)
                    .put("label", info.loadLabel(pm).toString())
                    .put("icon", dataUrl(info.loadIcon(pm))));
        }
        return out;
    }

    private Object launch(String pkg) {
        Intent intent = activity.getPackageManager().getLaunchIntentForPackage(pkg);
        if (intent == null) throw new IllegalStateException("That app is no longer installed.");
        activity.startActivity(intent);
        return true;
    }

    private static String dataUrl(Drawable drawable) {
        Bitmap bitmap = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        drawable.setBounds(0, 0, 96, 96);
        drawable.draw(canvas);
        return dataUrl(bitmap);
    }

    private static String dataUrl(Bitmap bitmap) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes);
        return "data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
    }

    private String appName(String pkg) {
        PackageManager pm = activity.getPackageManager();
        try {
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return pkg;
        }
    }

    /* ---------- media ---------- */

    private AudioManager audio() {
        return (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
    }

    private Object setVolume(double level) {
        AudioManager am = audio();
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        am.setStreamVolume(AudioManager.STREAM_MUSIC, (int) Math.round(Math.max(0, Math.min(1, level)) * max), 0);
        return true;
    }

    private boolean hasNotificationAccess() {
        String enabled = Settings.Secure.getString(activity.getContentResolver(), "enabled_notification_listeners");
        return enabled != null && enabled.contains(new ComponentName(activity, NotificationService.class).flattenToString());
    }

    /** The playing session if there is one, otherwise the most recent. */
    private MediaController session() {
        if (!hasNotificationAccess()) return null;
        MediaSessionManager manager = (MediaSessionManager) activity.getSystemService(Context.MEDIA_SESSION_SERVICE);
        MediaController first = null;
        for (MediaController c : manager.getActiveSessions(new ComponentName(activity, NotificationService.class))) {
            if (c.getPackageName().equals(activity.getPackageName())) continue;
            PlaybackState state = c.getPlaybackState();
            if (state != null && state.getState() == PlaybackState.STATE_PLAYING) return c;
            if (first == null) first = c;
        }
        return first;
    }

    private Object media() throws JSONException {
        AudioManager am = audio();
        JSONObject out = new JSONObject()
                .put("permission", hasNotificationAccess())
                .put("volume", am.getStreamVolume(AudioManager.STREAM_MUSIC) / (double) am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        MediaController c = session();
        if (c == null || c.getMetadata() == null) return out.put("active", false);
        MediaMetadata meta = c.getMetadata();
        PlaybackState state = c.getPlaybackState();
        boolean playing = state != null && state.getState() == PlaybackState.STATE_PLAYING;
        String title = meta.getString(MediaMetadata.METADATA_KEY_TITLE);
        String artist = meta.getString(MediaMetadata.METADATA_KEY_ARTIST);
        out.put("active", true)
                .put("source", appName(c.getPackageName()))
                .put("title", title)
                .put("artist", artist)
                .put("album", meta.getString(MediaMetadata.METADATA_KEY_ALBUM))
                .put("playing", playing);
        long duration = meta.getLong(MediaMetadata.METADATA_KEY_DURATION);
        if (duration > 0) out.put("duration", duration / 1000.0);
        if (state != null && state.getPosition() >= 0) {
            long position = state.getPosition();
            if (playing) position += (long) ((SystemClock.elapsedRealtime() - state.getLastPositionUpdateTime()) * state.getPlaybackSpeed());
            out.put("position", position / 1000.0);
        }
        Bitmap art = meta.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if (art == null) art = meta.getBitmap(MediaMetadata.METADATA_KEY_ART);
        String key = c.getPackageName() + "|" + title + "|" + artist + "|" + (art != null);
        if (!key.equals(artKey)) {
            artKey = key;
            artData = art == null ? null : dataUrl(Bitmap.createScaledBitmap(art, 400, 400, true));
        }
        return out.put("art", artData);
    }

    private Object mediaCommand(JSONObject args) throws JSONException {
        MediaController c = session();
        if (c == null) throw new IllegalStateException("No music player is active.");
        MediaController.TransportControls controls = c.getTransportControls();
        switch (args.getString("cmd")) {
            case "play": controls.play(); break;
            case "pause": controls.pause(); break;
            case "next": controls.skipToNext(); break;
            case "prev": controls.skipToPrevious(); break;
            case "seek": controls.seekTo((long) (args.getDouble("value") * 1000)); break;
            default: throw new IllegalArgumentException("Unknown media command.");
        }
        return true;
    }

    /* ---------- notifications and guidance ---------- */

    private static String extra(Bundle extras, String key) {
        CharSequence value = extras.getCharSequence(key);
        return value == null ? "" : value.toString();
    }

    private StatusBarNotification[] activeNotifications() {
        NotificationService service = NotificationService.instance;
        if (service == null) return new StatusBarNotification[0];
        StatusBarNotification[] all = service.getActiveNotifications();
        return all != null ? all : new StatusBarNotification[0];
    }

    private Object notifications() throws JSONException {
        JSONArray items = new JSONArray();
        for (StatusBarNotification n : activeNotifications()) {
            if (items.length() >= 20) break;
            if (n.isOngoing() || n.getPackageName().equals(activity.getPackageName())) continue;
            Bundle extras = n.getNotification().extras;
            String title = extra(extras, Notification.EXTRA_TITLE);
            String text = extra(extras, Notification.EXTRA_TEXT);
            if (title.isEmpty() && text.isEmpty()) continue;
            items.put(new JSONObject().put("app", appName(n.getPackageName())).put("title", title).put("text", text));
        }
        return new JSONObject().put("permission", hasNotificationAccess()).put("items", items);
    }

    private Object navigation() throws JSONException {
        JSONObject out = new JSONObject().put("permission", hasNotificationAccess()).put("active", false);
        for (StatusBarNotification n : activeNotifications()) {
            if (!MAPS.equals(n.getPackageName()) || !n.isOngoing()) continue;
            Bundle extras = n.getNotification().extras;
            String title = extra(extras, Notification.EXTRA_TITLE);
            if (title.isEmpty()) continue;
            out.put("active", true)
                    .put("title", title)
                    .put("text", extra(extras, Notification.EXTRA_TEXT))
                    .put("sub", extra(extras, Notification.EXTRA_SUB_TEXT));
            break;
        }
        return out;
    }

    /* ---------- Bluetooth ---------- */

    private BluetoothAdapter adapter() {
        BluetoothManager manager = (BluetoothManager) activity.getSystemService(Context.BLUETOOTH_SERVICE);
        return manager == null ? null : manager.getAdapter();
    }

    private Object bluetooth() throws JSONException {
        BluetoothAdapter adapter = adapter();
        boolean permitted = Build.VERSION.SDK_INT < 31
                || activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
        JSONObject out = new JSONObject().put("supported", adapter != null).put("permission", permitted);
        if (adapter == null || !permitted) return out;
        Set<String> names = new LinkedHashSet<>();
        for (AudioDeviceInfo device : audio().getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int type = device.getType();
            if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                names.add(device.getProductName().toString());
            }
        }
        return out.put("enabled", adapter.isEnabled()).put("connected", new JSONArray(new ArrayList<>(names)));
    }

    private Object pairedDevices() throws JSONException {
        BluetoothAdapter adapter = adapter();
        if (adapter == null || !adapter.isEnabled()) throw new IllegalStateException("Turn Bluetooth on first.");
        JSONArray out = new JSONArray();
        for (BluetoothDevice device : adapter.getBondedDevices()) {
            out.put(new JSONObject()
                    .put("name", device.getName() != null ? device.getName() : "Unnamed device")
                    .put("address", device.getAddress()));
        }
        return out;
    }
}
