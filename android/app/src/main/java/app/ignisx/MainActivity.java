package app.ignisx;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.location.Location;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** The whole interface, drawn with ordinary Android views. Sizes scale with the screen height. */
@SuppressLint({"SetTextI18n", "MissingPermission"})
public class MainActivity extends Activity {
    private static final String[] SCREENS = {"Cockpit", "Music", "Navigate", "Vehicle", "Apps", "Weather", "Connect", "Style", "Settings", "About"};
    private static final int PICK = 1, PERMISSION = 2;
    private static Car car;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private Theme theme;
    private Typeface regular, medium, numerals;
    private float unit;
    private FrameLayout content;
    private LinearLayout rail;
    private TextView clock, status;
    private String screen = "Cockpit";
    private Runnable refresh;
    private boolean wasDriving;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            car.updateMode();
            if (car.driving() != wasDriving) {
                wasDriving = car.driving();
                show(wasDriving && !allowedDriving(screen) ? "Cockpit" : screen);
            }
            header();
            if (refresh != null) refresh.run();
            car.refreshWeather(false);
            handler.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (car == null) car = new Car(this);
        regular = Typeface.createFromAsset(getAssets(), "regular.otf");
        medium = Typeface.createFromAsset(getAssets(), "medium.otf");
        numerals = Typeface.createFromAsset(getAssets(), "numerals.otf");
        String asked = getIntent().getStringExtra("screen");
        if (asked != null && Arrays.asList(SCREENS).contains(asked)) screen = asked;
        else if (state != null) screen = state.getString("screen", screen);
        build();
        if (state == null && asked == null && car.prefs.getBoolean("startup", true)) startup();
        if (car.prefs.getBoolean("gps", false) && granted(Manifest.permission.ACCESS_FINE_LOCATION)) car.startGps();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("screen", screen);
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.removeCallbacks(tick);
        handler.post(tick);
        show(screen);
    }

    @Override
    protected void onPause() {
        handler.removeCallbacks(tick);
        car.save();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    /** Pressing the Home button returns to the cockpit. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.hasCategory(Intent.CATEGORY_HOME)) show("Cockpit");
    }

    private ComponentName homeAlias() {
        return new ComponentName(this, getPackageName() + ".Home");
    }

    private boolean isLauncher() {
        return getPackageManager().getComponentEnabledSetting(homeAlias()) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    private void toggleLauncher() {
        boolean on = !isLauncher();
        getPackageManager().setComponentEnabledSetting(homeAlias(),
                on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP);
        show(screen);
        if (!on) return;
        new AlertDialog.Builder(this).setTitle("Choose IGNIS X as home")
                .setMessage("Open the home app settings and pick IGNIS X, or press the Home button and choose it. Some car screens do not allow another home app.")
                .setNegativeButton("Later", null)
                .setPositiveButton("Open settings", (d, i) -> open(new Intent("android.settings.HOME_SETTINGS")))
                .show();
    }

    @Override
    public void onBackPressed() {
        if (!screen.equals("Cockpit")) show("Cockpit");
        else moveTaskToBack(true);
    }

    /* ---------- small view helpers ---------- */

    private int u(float v) {
        return Math.round(v * unit);
    }

    private TextView text(String s, float size, int color, Typeface face) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(0, u(size));
        t.setTextColor(color);
        t.setTypeface(face);
        t.setIncludeFontPadding(false);
        t.setPadding(0, u(3), 0, u(3));
        return t;
    }

    private static void set(TextView view, CharSequence value) {
        if (!TextUtils.equals(view.getText(), value)) view.setText(value);
    }

    private TextView body(String s) {
        return text(s, 15, theme.text, regular);
    }

    private TextView hint(String s) {
        return text(s, 13, theme.muted, regular);
    }

    private TextView heading(String s) {
        return text(s, 22, theme.text, medium);
    }

    private GradientDrawable box(int fill, int stroke) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setStroke(Math.max(1, u(1)), stroke);
        d.setCornerRadius(u(6));
        return d;
    }

    private TextView button(String label, boolean strong, Runnable action) {
        TextView b = text(label, 15, strong ? theme.bg : theme.text, medium);
        b.setGravity(Gravity.CENTER);
        b.setBackground(box(strong ? theme.accent : theme.surface, strong ? theme.accent : theme.border));
        b.setPadding(u(4), u(6), u(4), u(6));
        b.setMinHeight(u(46));
        b.setSingleLine(true);
        b.setEllipsize(TextUtils.TruncateAt.END);
        b.setClickable(true);
        b.setFocusable(true);
        b.setOnClickListener(v -> action.run());
        return b;
    }

    private LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    private LinearLayout row(View... children) {
        LinearLayout l = new LinearLayout(this);
        l.setGravity(Gravity.CENTER_VERTICAL);
        for (View v : children) {
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1);
            p.setMargins(u(3), u(3), u(3), u(3));
            l.addView(v, p);
        }
        return l;
    }

    private void add(LinearLayout parent, View child) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1,
                child.getLayoutParams() == null ? -2 : child.getLayoutParams().height);
        p.setMargins(0, u(3), 0, u(3));
        parent.addView(child, p);
    }

    private ScrollView scroll(View child) {
        ScrollView s = new ScrollView(this);
        s.addView(child);
        return s;
    }

    private View rule() {
        View v = new View(this);
        v.setBackgroundColor(theme.border);
        v.setLayoutParams(new LinearLayout.LayoutParams(-1, Math.max(1, u(1))));
        return v;
    }

    private void toast(String s) {
        android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show();
    }

    private void open(Intent intent) {
        try {
            startActivity(intent);
        } catch (Exception e) {
            toast("No app on this screen can do that.");
        }
    }

    private boolean granted(String permission) {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private static boolean allowedDriving(String s) {
        return s.equals("Cockpit") || s.equals("Music") || s.equals("Navigate");
    }

    /* ---------- shell ---------- */

    private void build() {
        theme = Theme.ALL[car.prefs.getInt("theme", 0) % Theme.ALL.length];
        int w = getResources().getDisplayMetrics().widthPixels, h = getResources().getDisplayMetrics().heightPixels;
        unit = Math.min(h / 480f, w / 800f);
        if (car.prefs.getBoolean("awake", true)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        LinearLayout root = new LinearLayout(this);
        root.setBackgroundColor(theme.bg);
        rail = column();
        root.addView(rail, new LinearLayout.LayoutParams(u(92), -1));
        View edge = new View(this);
        edge.setBackgroundColor(theme.border);
        root.addView(edge, new LinearLayout.LayoutParams(Math.max(1, u(1)), -1));
        LinearLayout right = column();
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(u(14), 0, u(14), 0);
        head.addView(text("I G N I S  X", 16, theme.text, regular), new LinearLayout.LayoutParams(0, -2, 1));
        clock = text("", 24, theme.text, numerals);
        head.addView(clock);
        status = text("", 13, theme.muted, regular);
        status.setGravity(Gravity.END);
        head.addView(status, new LinearLayout.LayoutParams(0, -2, 1));
        right.addView(head, new LinearLayout.LayoutParams(-1, u(46)));
        right.addView(rule());
        content = new FrameLayout(this);
        right.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(right, new LinearLayout.LayoutParams(0, -1, 1));
        setContentView(root);
    }

    private void header() {
        boolean h24 = car.prefs.getBoolean("h24", false);
        set(clock, new SimpleDateFormat(h24 ? "HH:mm" : "h:mm a", Locale.getDefault()).format(new Date()));
        StringBuilder s = new StringBuilder(new SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(new Date()));
        String t = temperature();
        if (t != null) s.append("   ").append(t);
        ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        NetworkInfo net = cm.getActiveNetworkInfo();
        s.append("   ").append(car.speed() != null ? "GPS" : car.gpsOn ? "GPS…" : "GPS off");
        if (net == null || !net.isConnected()) s.append("   Offline");
        int battery = battery();
        if (battery >= 0) s.append("   ").append(battery).append('%');
        set(status, s);
    }

    private int battery() {
        Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (b == null || !b.getBooleanExtra(BatteryManager.EXTRA_PRESENT, false)) return -1;
        int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 0);
        return level < 0 || scale <= 0 ? -1 : level * 100 / scale;
    }

    private void show(String name) {
        if (car.driving() && !allowedDriving(name)) {
            toast("Available when parked.");
            name = "Cockpit";
        }
        screen = name;
        rail.removeAllViews();
        for (String s : SCREENS) {
            if (car.driving() && !allowedDriving(s)) continue;
            TextView t = text(s, car.driving() ? 17 : 13, s.equals(screen) ? theme.accent : theme.muted, medium);
            t.setGravity(Gravity.CENTER);
            if (s.equals(screen)) t.setBackgroundColor(theme.surface);
            t.setOnClickListener(v -> show(s));
            rail.addView(t, new LinearLayout.LayoutParams(-1, 0, 1));
        }
        content.removeAllViews();
        refresh = null;
        View view;
        switch (screen) {
            case "Music": view = music(); break;
            case "Navigate": view = navigate(); break;
            case "Vehicle": view = vehicle(); break;
            case "Apps": view = apps(); break;
            case "Weather": view = weather(); break;
            case "Connect": view = connect(); break;
            case "Style": view = style(); break;
            case "Settings": view = settings(); break;
            case "About": view = about(); break;
            default: view = cockpit();
        }
        content.addView(view, new FrameLayout.LayoutParams(-1, -1));
        header();
        if (refresh != null) refresh.run();
    }

    private void startup() {
        FrameLayout cover = new FrameLayout(this);
        cover.setBackgroundColor(0xFF000000);
        LinearLayout stack = column();
        stack.setGravity(Gravity.CENTER);
        stack.addView(new CarView(this, theme.accent), new LinearLayout.LayoutParams(u(520), u(210)));
        TextView a = text("I G N I S   X", 40, theme.text, numerals), b = text("TOYOTA BELTA", 15, theme.muted, medium),
                c = text("ULTIMATE EDITION", 12, theme.muted, regular);
        for (TextView t : new TextView[]{a, b, c}) {
            t.setGravity(Gravity.CENTER);
            stack.addView(t, new LinearLayout.LayoutParams(-1, -2));
        }
        cover.addView(stack);
        addContentView(cover, new ViewGroup.LayoutParams(-1, -1));
        stack.setAlpha(0);
        stack.animate().alpha(1).setDuration(900);
        Runnable done = () -> cover.animate().alpha(0).setDuration(400).withEndAction(() -> {
            if (cover.getParent() != null) ((ViewGroup) cover.getParent()).removeView(cover);
        });
        cover.setOnClickListener(v -> done.run());
        cover.postDelayed(done, 2300);
    }

    /* ---------- GPS ---------- */

    private void askGps() {
        new AlertDialog.Builder(this).setTitle("Turn on GPS")
                .setMessage("Location is used for speed, trip distance and local weather. Weather sends your approximate position to Open-Meteo.")
                .setNegativeButton("Not now", null)
                .setPositiveButton("Continue", (d, i) -> {
                    if (granted(Manifest.permission.ACCESS_FINE_LOCATION)) enableGps();
                    else requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, PERMISSION);
                }).show();
    }

    private void enableGps() {
        car.prefs.edit().putBoolean("gps", true).apply();
        car.startGps();
        if (!car.gpsOn) toast("This screen did not provide a GPS receiver.");
        show(screen);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (granted(Manifest.permission.ACCESS_FINE_LOCATION) && names.length > 0 && names[0].contains("LOCATION")) enableGps();
        else show(screen);
    }

    /* ---------- screens ---------- */

    private String speedText(float metresPerSecond) {
        boolean mph = car.prefs.getBoolean("mph", false);
        return Math.round(metresPerSecond * (mph ? 2.23694f : 3.6f)) + (mph ? " mph" : " km/h");
    }

    private View cockpit() {
        LinearLayout all = new LinearLayout(this);
        boolean mph = car.prefs.getBoolean("mph", false);

        LinearLayout info = column();
        info.setPadding(u(12), u(8), u(12), u(8));
        TextView mode = heading("");
        mode.setOnClickListener(v -> chooseMode());
        TextView gps = hint("");
        TextView turnOn = button("Turn on GPS", true, this::askGps);
        add(info, mode);
        add(info, gps);
        add(info, turnOn);
        add(info, rule());
        add(info, hint("Position"));
        TextView where = body("");
        add(info, where);
        add(info, rule());
        add(info, hint("This trip"));
        TextView trip = text("", 19, theme.text, regular);
        add(info, trip);

        FrameLayout middle = new FrameLayout(this);
        GaugeView gauge = new GaugeView(this, theme, car.prefs.getInt("face", theme.face), mph, numerals, medium);
        middle.addView(gauge, new FrameLayout.LayoutParams(-1, -1));
        FrameLayout.LayoutParams foot = new FrameLayout.LayoutParams(u(220), u(86), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        middle.addView(new CarView(this, theme.accent), foot);

        LinearLayout side = column();
        side.setPadding(u(12), u(8), u(12), u(8));
        TextView title = text("", 17, theme.text, medium), artist = hint("");
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        artist.setMaxLines(2);
        artist.setEllipsize(TextUtils.TruncateAt.END);
        add(side, title);
        add(side, artist);
        TextView play = button("Play", false, () -> media(1));
        side.addView(row(button("Prev", false, () -> media(0)), play, button("Next", false, () -> media(2))));
        add(side, rule());
        add(side, button("Search destination", false, this::searchDestination));
        side.addView(row(button("Home", false, () -> goTo("home")), button("Maps", false, this::openMaps)));

        all.addView(info, new LinearLayout.LayoutParams(0, -1, 1f));
        all.addView(middle, new LinearLayout.LayoutParams(0, -1, 1.6f));
        all.addView(side, new LinearLayout.LayoutParams(0, -1, 1.15f));

        refresh = () -> {
            Float v = car.speed();
            gauge.set(v == null ? null : v * (mph ? 2.23694f : 3.6f), v == null ? car.gpsText() : "");
            set(mode, car.modeText());
            set(gps, car.gpsText());
            turnOn.setVisibility(car.gpsOn ? View.GONE : View.VISIBLE);
            Location at = car.lastFix();
            set(where, car.hasFix() ? String.format(Locale.US, "%.4f, %.4f", at.getLatitude(), at.getLongitude()) : "Not available");
            set(trip, String.format(Locale.US, "%.1f %s\n%d min\nTop %s", car.distance / (mph ? 1609.344f : 1000f), mph ? "mi" : "km",
                    (int) (car.moving / 60), car.top > 0 ? speedText(car.top) : "–"));
            Car.Track t = car.track();
            set(title, t == null || t.title == null ? "Nothing playing" : t.title);
            set(artist, t == null ? car.hasListener() ? "Start a music app, or choose files" : "Choose music files" : (TextUtils.isEmpty(t.artist) ? "" : t.artist + " · ") + t.source);
            set(play, t == null ? "Files" : t.playing ? "Pause" : "Play");
        };
        return all;
    }

    private void chooseMode() {
        String[] values = {"auto", "driving", "parked"};
        new AlertDialog.Builder(this).setTitle("Interface mode")
                .setItems(new String[]{"Automatic (uses GPS speed)", "Driving", "Parked (passengers only while moving)"}, (d, i) -> {
                    car.prefs.edit().putString("mode", values[i]).apply();
                    show(screen);
                }).show();
    }

    private void media(int cmd) {
        if (car.media(cmd)) {
            if (refresh != null) handler.postDelayed(refresh, 250);
        } else if (cmd == 1) {
            pickFiles();
        }
    }

    private void pickFiles() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
            startActivityForResult(i, PICK);
        } catch (Exception e) {
            toast("This screen has no file picker. Use a music app instead.");
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK || result != RESULT_OK || data == null) return;
        int first = car.tracks.size();
        ClipData clip = data.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) car.addTrack(clip.getItemAt(i).getUri());
        else if (data.getData() != null) car.addTrack(data.getData());
        car.play(first);
    }

    private LinearLayout page() {
        LinearLayout p = column();
        p.setPadding(u(20), u(12), u(20), u(20));
        return p;
    }

    private View music() {
        LinearLayout p = page();
        TextView source = hint(""), title = heading(""), artist = body("");
        add(p, source);
        add(p, title);
        add(p, artist);
        TextView play = button("Play", true, () -> media(1));
        p.addView(row(button("Previous", false, () -> media(0)), play, button("Next", false, () -> media(2))));
        p.addView(row(button("Volume down", false, () -> car.volume(-1)), button("Volume up", false, () -> car.volume(1))));
        add(p, button("Choose music files", false, this::pickFiles));
        if (car.hasListener() && !car.notificationAccess()) {
            add(p, hint("To control Spotify, YouTube Music and other players, allow notification access."));
            add(p, button("Open notification access", false, () -> open(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS"))));
        }
        for (int i = 0; i < car.titles.size(); i++) {
            final int n = i;
            add(p, button(car.titles.get(i), false, () -> car.play(n)));
        }
        refresh = () -> {
            Car.Track t = car.track();
            set(source, t == null ? "No active source" : "Playing from " + t.source);
            set(title, t == null || t.title == null ? "Nothing playing" : t.title);
            set(artist, t == null || t.artist == null ? "" : t.artist);
            set(play, t != null && t.playing ? "Pause" : "Play");
        };
        return scroll(p);
    }

    private void view(String url) {
        open(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
    }

    private void openMaps() {
        view("geo:0,0?q=");
    }

    private void directions(String to) {
        view("https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + Uri.encode(to));
    }

    private interface Answer {
        void accept(String text);
    }

    private void ask(String title, String value, Answer done) {
        EditText input = new EditText(this);
        input.setText(value);
        input.setSingleLine(true);
        new AlertDialog.Builder(this).setTitle(title).setView(input).setNegativeButton("Cancel", null)
                .setPositiveButton("OK", (d, i) -> done.accept(input.getText().toString().trim())).show();
    }

    private void searchDestination() {
        ask("Where to?", "", s -> {
            if (!s.isEmpty()) directions(s);
        });
    }

    private void editPlace(String key) {
        ask(key.equals("home") ? "Home address" : "Work address", car.prefs.getString(key, ""), s -> {
            car.prefs.edit().putString(key, s).apply();
            show(screen);
        });
    }

    private void goTo(String key) {
        String to = car.prefs.getString(key, "");
        if (to.isEmpty()) editPlace(key);
        else directions(to);
    }

    private View navigate() {
        LinearLayout p = page();
        add(p, heading("Navigation"));
        add(p, button("Search destination", true, this::searchDestination));
        add(p, button("Open maps", false, this::openMaps));
        for (String key : new String[]{"home", "work"}) {
            String label = key.equals("home") ? "Home" : "Work";
            String at = car.prefs.getString(key, "");
            p.addView(row(button(at.isEmpty() ? label + ": not set" : label + ": " + at, false, () -> goTo(key)), button("Edit " + label, false, () -> editPlace(key))));
        }
        TextView guide = body("");
        add(p, guide);
        add(p, hint("Routing is done by your maps app."));
        refresh = () -> {
            String found = "";
            NotificationService s = NotificationService.instance;
            if (s != null) {
                try {
                    for (StatusBarNotification n : s.getActiveNotifications()) {
                        if (!n.getPackageName().equals("com.google.android.apps.maps") || !n.isOngoing()) continue;
                        CharSequence a = n.getNotification().extras.getCharSequence("android.title");
                        CharSequence b = n.getNotification().extras.getCharSequence("android.text");
                        if (a != null) found = a + (b == null ? "" : "\n" + b);
                    }
                } catch (SecurityException ignored) {
                    // Access was withdrawn.
                }
            }
            set(guide, found);
        };
        return scroll(p);
    }

    private View vehicle() {
        LinearLayout p = page();
        p.addView(new CarView(this, theme.accent), new LinearLayout.LayoutParams(-1, u(170)));
        add(p, hint("Toyota Belta, drawn for IGNIS X. An illustration, not a scan of your car."));
        TextView state = heading("");
        add(p, state);
        p.addView(row(button("Connect adapter", true, this::chooseAdapter), button("Read fault codes", false, car::readCodes),
                button("Disconnect", false, car::disconnectObd)));
        TextView readings = text("", 17, theme.text, regular), codes = body("");
        add(p, readings);
        add(p, codes);
        add(p, hint("Pair an ELM327 Bluetooth adapter in Android settings first. A Japanese-market Belta may answer only partly, or not at all."));
        refresh = () -> {
            set(state, car.obdStatus);
            StringBuilder s = new StringBuilder();
            for (int i = 0; i < Obd.PIDS.length; i++) {
                int pid = Obd.PIDS[i];
                Double v = car.values.get(pid);
                s.append(Obd.NAMES[i]).append(":  ");
                if (!car.obdConnected) s.append("–");
                else if (!car.supported.contains(pid)) s.append("not supported by this car");
                else if (v == null) s.append("no reply");
                else s.append(pid == 0x42 ? String.format(Locale.US, "%.1f", v) : String.valueOf(Math.round(v))).append(' ').append(Obd.UNITS[i]);
                s.append('\n');
            }
            s.append("Battery (adapter):  ").append(car.obdConnected && !car.adapterVolts.isEmpty() ? car.adapterVolts : "–");
            set(readings, s);
            set(codes, car.faultCodes);
        };
        return scroll(p);
    }

    private void chooseAdapter() {
        if (Build.VERSION.SDK_INT >= 31 && !granted(Manifest.permission.BLUETOOTH_CONNECT)) {
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, PERMISSION);
            return;
        }
        BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
        if (a == null || !a.isEnabled() || a.getBondedDevices().isEmpty()) {
            toast("Turn Bluetooth on and pair the adapter first.");
            open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
            return;
        }
        List<BluetoothDevice> list = new ArrayList<>(a.getBondedDevices());
        String[] names = new String[list.size()];
        for (int i = 0; i < names.length; i++) names[i] = list.get(i).getName() + "  " + list.get(i).getAddress();
        new AlertDialog.Builder(this).setTitle("Choose your adapter")
                .setItems(names, (d, i) -> car.connectObd(a, list.get(i).getAddress(), list.get(i).getName())).show();
    }

    private View apps() {
        PackageManager pm = getPackageManager();
        List<ResolveInfo> found = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
        Collections.sort(found, new ResolveInfo.DisplayNameComparator(pm));
        Set<String> favourites = new LinkedHashSet<>(car.prefs.getStringSet("favourites", Collections.emptySet()));
        List<ResolveInfo> ordered = new ArrayList<>();
        for (ResolveInfo r : found) if (favourites.contains(r.activityInfo.packageName)) ordered.add(r);
        for (ResolveInfo r : found) {
            String pkg = r.activityInfo.packageName;
            if (!favourites.contains(pkg) && !pkg.equals(getPackageName())) ordered.add(r);
        }
        LinearLayout p = page();
        add(p, hint("Apps installed on this screen. Press and hold to pin or unpin a favourite."));
        p.addView(row(button("Settings", false, () -> open(new Intent(Settings.ACTION_SETTINGS))),
                button("Bluetooth", false, () -> open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS))),
                button("Phone", false, () -> open(new Intent(Intent.ACTION_DIAL)))));
        int perRow = 5;
        for (int i = 0; i < ordered.size(); i += perRow) {
            View[] cells = new View[perRow];
            for (int j = 0; j < perRow; j++) {
                if (i + j >= ordered.size()) {
                    cells[j] = new View(this);
                    continue;
                }
                ResolveInfo r = ordered.get(i + j);
                String pkg = r.activityInfo.packageName;
                boolean fav = favourites.contains(pkg);
                TextView t = text((fav ? "★ " : "") + r.loadLabel(pm), 12, theme.text, regular);
                t.setGravity(Gravity.CENTER);
                t.setSingleLine(true);
                t.setEllipsize(TextUtils.TruncateAt.END);
                t.setPadding(u(4), u(10), u(4), u(10));
                Drawable icon = r.loadIcon(pm);
                icon.setBounds(0, 0, u(46), u(46));
                t.setCompoundDrawables(null, icon, null, null);
                t.setBackground(box(theme.bg, theme.border));
                t.setOnClickListener(v -> {
                    Intent launch = pm.getLaunchIntentForPackage(pkg);
                    if (launch != null) open(launch);
                });
                t.setOnLongClickListener(v -> {
                    if (!favourites.remove(pkg)) favourites.add(pkg);
                    car.prefs.edit().putStringSet("favourites", favourites).apply();
                    show("Apps");
                    return true;
                });
                cells[j] = t;
            }
            p.addView(row(cells));
        }
        return scroll(p);
    }

    private String celsius(double c) {
        return car.prefs.getBoolean("f", false) ? Math.round(c * 9 / 5 + 32) + "°F" : Math.round(c) + "°C";
    }

    /** Current temperature, only while the cached reading is under 40 minutes old. */
    private String temperature() {
        if (car.weather == null || System.currentTimeMillis() - car.prefs.getLong("weatherAt", 0) > 2400000) return null;
        try {
            return celsius(new JSONObject(car.weather).getJSONObject("current").getDouble("temperature_2m"));
        } catch (Exception e) {
            return null;
        }
    }

    private static String sky(int code) {
        if (code == 0) return "Clear";
        if (code <= 2) return "Partly cloudy";
        if (code == 3) return "Overcast";
        if (code <= 48) return "Fog";
        if (code <= 67) return "Rain";
        if (code <= 77) return "Snow";
        if (code <= 82) return "Showers";
        if (code >= 95) return "Thunderstorm";
        return "Snow showers";
    }

    private View weather() {
        LinearLayout p = page();
        TextView now = heading(""), detail = body(""), days = text("", 16, theme.text, regular), note = hint("");
        add(p, now);
        add(p, detail);
        add(p, days);
        add(p, note);
        add(p, button("Refresh", true, () -> car.refreshWeather(true)));
        add(p, hint("Needs internet and one GPS fix. Data by Open-Meteo.com (CC BY 4.0)."));
        car.refreshWeather(false);
        refresh = () -> {
            long at = car.prefs.getLong("weatherAt", 0);
            note.setText((car.weatherError != null ? car.weatherError + " " : "")
                    + (at > 0 ? "Last updated " + new SimpleDateFormat("d MMM, HH:mm", Locale.getDefault()).format(new Date(at)) : ""));
            if (car.weather == null) {
                now.setText("No weather yet");
                return;
            }
            try {
                JSONObject j = new JSONObject(car.weather), c = j.getJSONObject("current"), d = j.getJSONObject("daily");
                now.setText(celsius(c.getDouble("temperature_2m")) + "   " + sky(c.getInt("weather_code")));
                detail.setText("Humidity " + c.getInt("relative_humidity_2m") + "%   Wind " + Math.round(c.getDouble("wind_speed_10m")) + " km/h"
                        + "\nSunrise " + d.getJSONArray("sunrise").getString(0).substring(11) + "   Sunset " + d.getJSONArray("sunset").getString(0).substring(11));
                JSONArray time = d.getJSONArray("time");
                StringBuilder s = new StringBuilder();
                for (int i = 0; i < time.length(); i++) {
                    s.append(time.getString(i).substring(5)).append("    ").append(celsius(d.getJSONArray("temperature_2m_max").getDouble(i)))
                            .append(" / ").append(celsius(d.getJSONArray("temperature_2m_min").getDouble(i)))
                            .append("    ").append(sky(d.getJSONArray("weather_code").getInt(i))).append('\n');
                }
                days.setText(s);
            } catch (Exception e) {
                now.setText("Weather data could not be read");
            }
        };
        return scroll(p);
    }

    private View connect() {
        LinearLayout p = page();
        add(p, heading("Connectivity"));
        TextView info = text("", 16, theme.text, regular);
        add(p, info);
        View gpsButton = button("Turn on GPS", false, this::askGps);
        View bluetooth = button("Bluetooth settings", false, () -> open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)));
        if (car.hasListener()) {
            p.addView(row(gpsButton, bluetooth,
                    button("Notification access", false, () -> open(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")))));
            add(p, hint("Notification access lets IGNIS X control music players, list notifications while parked and show maps guidance. Nothing is stored or sent."));
        } else {
            p.addView(row(gpsButton, bluetooth));
            add(p, hint("Lite version: it does not control other music apps or read notifications."));
        }
        TextView notes = body("");
        add(p, notes);
        refresh = () -> {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            NetworkInfo net = cm.getActiveNetworkInfo();
            BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter();
            String bt = a == null ? "Not available" : Build.VERSION.SDK_INT >= 31 && !granted(Manifest.permission.BLUETOOTH_CONNECT) ? "Permission not given" : a.isEnabled() ? "On" : "Off";
            int b = battery();
            info.setText("Internet:  " + (net != null && net.isConnected() ? net.getTypeName() : "Offline") + "\nBluetooth:  " + bt
                    + "\nGPS:  " + car.gpsText() + "\nBattery:  " + (b < 0 ? "Not reported" : b + "%")
                    + "\nAdapter:  " + car.obdStatus
                    + (car.hasListener() ? "\nNotification access:  " + (car.notificationAccess() ? "Allowed" : "Not allowed") : ""));
            StringBuilder s = new StringBuilder();
            NotificationService service = NotificationService.instance;
            if (service != null) {
                try {
                    int n = 0;
                    for (StatusBarNotification x : service.getActiveNotifications()) {
                        CharSequence title = x.getNotification().extras.getCharSequence("android.title");
                        if (x.isOngoing() || title == null) continue;
                        CharSequence text = x.getNotification().extras.getCharSequence("android.text");
                        s.append("\n").append(title).append(text == null ? "" : ": " + text);
                        if (++n == 8) break;
                    }
                } catch (SecurityException ignored) {
                    // Access was withdrawn.
                }
            }
            notes.setText(s);
        };
        return scroll(p);
    }

    private void set(String key, int value) {
        car.prefs.edit().putInt(key, value).apply();
        build();
        show(screen);
    }

    private View style() {
        LinearLayout p = page();
        add(p, heading("Presets"));
        int current = car.prefs.getInt("theme", 0);
        View[] presets = new View[3];
        for (int i = 0; i < Theme.ALL.length; i++) {
            final int n = i;
            TextView b = button(Theme.ALL[i].name, false, () -> {
                car.prefs.edit().remove("face").apply();
                set("theme", n);
            });
            b.setTextColor(Theme.ALL[i].accent);
            b.setBackground(box(Theme.ALL[i].bg, i == current ? Theme.ALL[i].accent : theme.border));
            b.setMinHeight(u(70));
            presets[i % 3] = b;
            if (i % 3 == 2) p.addView(row(presets.clone()));
        }
        add(p, heading("Speedometer"));
        int face = car.prefs.getInt("face", theme.face);
        View[] faces = new View[GaugeView.FACES.length];
        for (int i = 0; i < faces.length; i++) {
            final int n = i;
            faces[i] = button(GaugeView.FACES[i], i == face, () -> set("face", n));
        }
        p.addView(row(faces));
        return scroll(p);
    }

    private View choice(String label, String key, String off, String on, boolean fallback) {
        return button(label + ":  " + (car.prefs.getBoolean(key, fallback) ? on : off), false, () -> {
            car.prefs.edit().putBoolean(key, !car.prefs.getBoolean(key, fallback)).apply();
            build();
            show("Settings");
        });
    }

    private View settings() {
        LinearLayout p = page();
        add(p, heading("Settings"));
        add(p, choice("Speed unit", "mph", "km/h", "mph", false));
        add(p, choice("Temperature", "f", "°C", "°F", false));
        add(p, choice("Clock", "h24", "12-hour", "24-hour", false));
        add(p, choice("Startup animation", "startup", "Off", "On", true));
        add(p, choice("Keep screen on", "awake", "Off", "On", true));
        add(p, button("Interface mode: " + car.modeText(), false, this::chooseMode));
        add(p, button(car.gpsOn ? "Turn GPS off" : "Turn GPS on", false, () -> {
            if (car.gpsOn) {
                car.prefs.edit().putBoolean("gps", false).apply();
                car.stopGps();
                show("Settings");
            } else {
                askGps();
            }
        }));
        add(p, button("Use as home screen (launcher):  " + (isLauncher() ? "On" : "Off"), false, this::toggleLauncher));
        add(p, button("Reset trip", false, () -> {
            car.resetTrip();
            toast("Trip reset.");
        }));
        return scroll(p);
    }

    private View about() {
        LinearLayout p = page();
        p.addView(new CarView(this, theme.accent), new LinearLayout.LayoutParams(-1, u(150)));
        add(p, heading("IGNIS X  ·  Toyota Belta Ultimate"));
        add(p, body("Intelligence in motion. Version 2.0, native Android."));
        add(p, hint("Speed comes only from the GPS receiver. Engine data needs an ELM327 adapter. The app does no routing, makes no calls and does not clear fault codes."));
        add(p, hint("A personal project, not made or endorsed by Toyota. Typeface: Inter (SIL Open Font License)."));
        return scroll(p);
    }
}
