package fr.cultive;

import android.Manifest;
import android.app.Activity;
import android.app.AppOpsManager;
import android.app.NotificationManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.Process;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telephony.SmsManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Appli « Cultive » : l'interface est une page (dossier cultive/site) affichée en plein écran. */
public class MainActivity extends Activity {

    static final String HOST = "cultive.app";
    static final String HOME = "https://" + HOST + "/index.html";
    static final int REQ_CONTACT = 7;
    static final int REQ_PERMS = 8;

    private WebView web;
    private boolean pendingQuick = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        SessionService.channels(this);
        Sound.init(this);
        pendingQuick = getIntent() != null && getIntent().getBooleanExtra("quick", false);

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(0xF4, 0xF1, 0xE8));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Cultive");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equalsIgnoreCase(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (!HOST.equalsIgnoreCase(u.getHost())) return null;
                String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
                if (path.isEmpty()) path = "index.html";
                if (path.contains("..")) return null;
                try {
                    InputStream in = getAssets().open(path);
                    return new WebResourceResponse(mime(path), "utf-8", in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Absent",
                        new HashMap<>(), new ByteArrayInputStream(new byte[0]));
                }
            }
        });
        web.loadUrl(HOME);
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    private void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getBooleanExtra("quick", false)) {
            js("window.onQuick && window.onQuick()");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        js("window.onResumeApp && window.onResumeApp()");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? window.goBack() : false", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        js("window.onResumeApp && window.onResumeApp()");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == SpotifyPlayer.REQ_LOGIN) {
            String st = SpotifyPlayer.loginResult(resultCode, data);
            if ("ok".equals(st)) {
                SpotifyPlayer.connect(this, s2 -> js("window.onSpotify && window.onSpotify(" + JSONObject.quote(s2) + ")"));
            } else {
                js("window.onSpotify && window.onSpotify(" + JSONObject.quote(st) + ")");
            }
            return;
        }
        if (requestCode != REQ_CONTACT || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        String name = "", number = "";
        try (Cursor c = getContentResolver().query(data.getData(), new String[]{
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                name = c.getString(0);
                number = c.getString(1);
            }
        } catch (Exception ignored) { }
        js("window.onContactPicked && window.onContactPicked(" + JSONObject.quote(name == null ? "" : name)
            + "," + JSONObject.quote(number == null ? "" : number) + ")");
    }

    // ------------------------------------------------------------------------------------

    private boolean accessibilityOn() {
        String on = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (on == null) return false;
        String me = new ComponentName(this, BlockerService.class).flattenToString();
        String meShort = new ComponentName(this, BlockerService.class).flattenToShortString();
        for (String s : on.split(":")) {
            if (s.equalsIgnoreCase(me) || s.equalsIgnoreCase(meShort)) return true;
        }
        return false;
    }

    private boolean usageOn() {
        AppOpsManager ops = getSystemService(AppOpsManager.class);
        int mode;
        if (Build.VERSION.SDK_INT >= 29) {
            mode = ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName());
        } else {
            mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName());
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    private String sendSms(String phone, String message) {
        if (phone == null || phone.replaceAll("[^0-9+]", "").isEmpty()) return "no_number";
        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) return "no_permission";
        try {
            SmsManager sm = Build.VERSION.SDK_INT >= 31 ? getSystemService(SmsManager.class) : SmsManager.getDefault();
            ArrayList<String> parts = sm.divideMessage(message);
            sm.sendMultipartTextMessage(phone.replaceAll("[^0-9+]", ""), null, parts, null, null);
            return "ok";
        } catch (Exception e) {
            return "error:" + e.getMessage();
        }
    }

    private String usageToday() {
        JSONObject o = new JSONObject();
        try {
            if (!usageOn()) { o.put("ok", false); return o.toString(); }
            Calendar cal = Calendar.getInstance();
            cal.set(Calendar.HOUR_OF_DAY, 0);
            cal.set(Calendar.MINUTE, 0);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            long from = cal.getTimeInMillis(), now = System.currentTimeMillis();
            UsageStatsManager usm = getSystemService(UsageStatsManager.class);
            UsageEvents ev = usm.queryEvents(from, now);
            Map<String, Long> open = new HashMap<>();
            Map<String, Long> total = new HashMap<>();
            UsageEvents.Event e = new UsageEvents.Event();
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e);
                String pkg = e.getPackageName();
                int t = e.getEventType();
                if (t == UsageEvents.Event.ACTIVITY_RESUMED) {
                    if (!open.containsKey(pkg)) open.put(pkg, e.getTimeStamp());
                } else if (t == UsageEvents.Event.ACTIVITY_PAUSED || t == UsageEvents.Event.ACTIVITY_STOPPED) {
                    Long st = open.remove(pkg);
                    if (st != null) total.merge(pkg, e.getTimeStamp() - st, Long::sum);
                }
            }
            for (Map.Entry<String, Long> en : open.entrySet()) {
                total.merge(en.getKey(), Math.min(now - en.getValue(), 3 * 3600_000L), Long::sum);
            }
            PackageManager pm = getPackageManager();
            List<Map.Entry<String, Long>> list = new ArrayList<>();
            long lost = 0, kept = 0;
            for (Map.Entry<String, Long> en : total.entrySet()) {
                String pkg = en.getKey();
                if (pm.getLaunchIntentForPackage(pkg) == null) continue;      // pas une vraie appli
                if (Allowed.SYSTEM.contains(pkg) || Allowed.launchers(this).contains(pkg)) continue;
                if (Allowed.CHOSEN.contains(pkg)) { kept += en.getValue(); continue; }
                lost += en.getValue();
                list.add(en);
            }
            Collections.sort(list, (a, b) -> Long.compare(b.getValue(), a.getValue()));
            JSONArray top = new JSONArray();
            for (int i = 0; i < Math.min(6, list.size()); i++) {
                String pkg = list.get(i).getKey();
                String label = pkg;
                try {
                    ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                    label = pm.getApplicationLabel(ai).toString();
                } catch (Exception ignored) { }
                JSONObject a = new JSONObject();
                a.put("label", label);
                a.put("ms", list.get(i).getValue());
                top.put(a);
            }
            o.put("ok", true);
            o.put("lostMs", lost);
            o.put("usefulMs", kept);
            o.put("top", top);
        } catch (Exception ex) {
            try { o.put("ok", false); o.put("error", String.valueOf(ex.getMessage())); } catch (Exception ignored) { }
        }
        return o.toString();
    }

    /** Suit les liens courts (spotify.link…) jusqu'à l'adresse open.spotify.com. */
    private String resolveSpotifyUrl(String url) {
        Matcher inText = Pattern.compile("https?://\\S+").matcher(url);
        if (inText.find()) url = inText.group();
        for (int i = 0; i < 6 && url != null; i++) {
            if (url.contains("open.spotify.com/")) return url;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(6000);
                c.setReadTimeout(8000);
                c.setRequestProperty("User-Agent", "Cultive/1.0");
                int code = c.getResponseCode();
                String loc = c.getHeaderField("Location");
                if (code >= 300 && code < 400 && loc != null) { url = new URL(new URL(url), loc).toString(); continue; }
                try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] b = new byte[8192];
                    int n;
                    while ((n = in.read(b)) > 0 && out.size() < 400000) out.write(b, 0, n);
                    Matcher m = Pattern.compile("https://open\\.spotify\\.com/[^\"'\\s<>]+").matcher(new String(out.toByteArray(), StandardCharsets.UTF_8));
                    return m.find() ? m.group() : null;
                }
            } catch (Exception e) {
                return null;
            } finally {
                if (c != null) c.disconnect();
            }
        }
        return url;
    }

    private static String iconData(android.graphics.drawable.Drawable d) {
        try {
            int size = 112;
            android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888);
            android.graphics.Canvas cv = new android.graphics.Canvas(b);
            d.setBounds(0, 0, size, size);
            d.draw(cv);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
            return "data:image/png;base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    private String fetch(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(6000);
            c.setReadTimeout(8000);
            c.setRequestProperty("User-Agent", "Cultive/1.0 (appli personnelle Android)");
            c.setRequestProperty("Accept", "application/json");
            if (c.getResponseCode() != 200) return null;
            try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Fonctions appelées par l'interface. */
    class Bridge {
        @JavascriptInterface public String getSession() { return Store.json(MainActivity.this); }

        @JavascriptInterface
        public boolean startSession(int minutes, String plantId, String plantName, int prior, boolean test) {
            if (Store.isRunning(MainActivity.this)) return false;
            Store.start(MainActivity.this, minutes, plantId, plantName, prior, test);
            getSystemService(NotificationManager.class).cancel(SessionService.ID_DONE);
            SessionService.start(MainActivity.this);
            return true;
        }

        @JavascriptInterface public void ackSession() {
            Store.clear(MainActivity.this);
            getSystemService(NotificationManager.class).cancel(SessionService.ID_DONE);
            CultiveWidget.refresh(MainActivity.this);
        }

        @JavascriptInterface public String abandon(String phone, String message) {
            Store.abandon(MainActivity.this);
            SessionService.stop(MainActivity.this);
            Sound.stop();
            CultiveWidget.refresh(MainActivity.this);
            return sendSms(phone, message);
        }

        @JavascriptInterface public String sendSms(String phone, String message) {
            return MainActivity.this.sendSms(phone, message);
        }

        @JavascriptInterface public String perms() {
            JSONObject o = new JSONObject();
            try {
                o.put("accessibility", accessibilityOn());
                o.put("usage", usageOn());
                o.put("sms", checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED);
                o.put("notif", Build.VERSION.SDK_INT < 33
                    || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
                PowerManager pm = getSystemService(PowerManager.class);
                o.put("battery", pm != null && pm.isIgnoringBatteryOptimizations(getPackageName()));
            } catch (Exception ignored) { }
            return o.toString();
        }

        @JavascriptInterface public void openAccessibility() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface public void openUsage() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS,
                        Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)); } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface public void openAppSettings() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + getPackageName())));
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface public void openBattery() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.parse("package:" + getPackageName())));
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface public void requestSms() {
            runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.SEND_SMS}, REQ_PERMS));
        }

        @JavascriptInterface public void requestNotif() {
            if (Build.VERSION.SDK_INT >= 33) {
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_PERMS));
            }
        }

        @JavascriptInterface public void pickContact() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_PICK,
                        ContactsContract.CommonDataKinds.Phone.CONTENT_URI), REQ_CONTACT);
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface public String usageToday() { return MainActivity.this.usageToday(); }

        @JavascriptInterface public void setSound(String kind, float volume) {
            Store.prefs(MainActivity.this).edit().putString("sound", kind).putFloat("volume", volume).apply();
            if (Store.isRunning(MainActivity.this)) Sound.play(kind, volume);
            else Sound.setVolume(volume);
        }

        @JavascriptInterface public void previewSound(String kind, float volume) { Sound.play(kind, volume); }

        @JavascriptInterface public void stopPreview() {
            if (!Store.isRunning(MainActivity.this)) Sound.stop();
        }

        @JavascriptInterface public boolean soundPlaying() { return Sound.isPlaying(); }

        @JavascriptInterface public void updateWidget(int streak, String today, String line2) {
            Store.prefs(MainActivity.this).edit()
                .putInt("w_streak", streak).putString("w_today", today).putString("w_line2", line2).apply();
            CultiveWidget.refresh(MainActivity.this);
        }

        @JavascriptInterface public void vibrate(int ms) {
            try {
                Vibrator v = getSystemService(Vibrator.class);
                if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } catch (Exception ignored) { }
        }

        @JavascriptInterface public boolean takeQuick() {
            boolean q = pendingQuick;
            pendingQuick = false;
            return q;
        }

        @JavascriptInterface public void openApp(String pkg) {
            runOnUiThread(() -> {
                Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
                if (i != null) startActivity(i);
            });
        }

        /** Résumé Wikipédia (photo + texte) d'une plante, en arrière-plan. */
        @JavascriptInterface public void wiki(String title) {
            new Thread(() -> {
                String json = null;
                try {
                    String lang = "fr", name = title;
                    if (title.startsWith("en:")) { lang = "en"; name = title.substring(3); }
                    String t = URLEncoder.encode(name.replace(' ', '_'), "UTF-8").replace("+", "_");
                    json = fetch("https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + t);
                } catch (Exception ignored) { }
                js("window.onWiki && window.onWiki(" + JSONObject.quote(title) + ","
                    + (json == null ? "null" : json) + ")");
            }).start();
        }

        // ───────── Spotify ─────────
        @JavascriptInterface public void spotifyConnect() {
            runOnUiThread(() -> {
                try {
                    SpotifyPlayer.login(MainActivity.this);
                } catch (Throwable t) {
                    js("window.onSpotify && window.onSpotify(" + JSONObject.quote("error:login " + t) + ")");
                }
            });
        }

        @JavascriptInterface public void openSpotify(String uri) {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(uri)).setPackage("com.spotify.music"));
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface public void spotifyPlay(String uri) {
            SpotifyPlayer.play(MainActivity.this, uri, st -> js("window.onSpotify && window.onSpotify(" + JSONObject.quote(st) + ")"));
        }

        @JavascriptInterface public void spotifyPause() {
            SpotifyPlayer.pause(MainActivity.this, st -> js("window.onSpotify && window.onSpotify(" + JSONObject.quote(st) + ")"));
        }

        @JavascriptInterface public String clipboard() {
            try {
                ClipboardManager cm = getSystemService(ClipboardManager.class);
                ClipData d = cm.getPrimaryClip();
                if (d == null || d.getItemCount() == 0) return "";
                CharSequence t = d.getItemAt(0).coerceToText(MainActivity.this);
                return t == null ? "" : t.toString();
            } catch (Exception e) { return ""; }
        }

        /** Lien Spotify (y compris liens courts) → adresse spotify:… + titre et pochette. */
        @JavascriptInterface public void spotifyResolve(String link) {
            new Thread(() -> {
                JSONObject o = new JSONObject();
                try {
                    String url = resolveSpotifyUrl(link.trim());
                    Matcher m = Pattern.compile("open\\.spotify\\.com/(?:intl-[a-z]+/)?(track|album|playlist|artist|episode|show)/([A-Za-z0-9]+)").matcher(url == null ? "" : url);
                    if (m.find()) {
                        String open = "https://open.spotify.com/" + m.group(1) + "/" + m.group(2);
                        o.put("uri", "spotify:" + m.group(1) + ":" + m.group(2));
                        o.put("type", m.group(1));
                        String oe = fetch("https://open.spotify.com/oembed?url=" + URLEncoder.encode(open, "UTF-8"));
                        if (oe != null) {
                            JSONObject e = new JSONObject(oe);
                            o.put("title", e.optString("title", ""));
                            o.put("image", e.optString("thumbnail_url", ""));
                        }
                    }
                } catch (Exception ignored) { }
                js("window.onSpotifyResolved && window.onSpotifyResolved(" + o + ")");
            }).start();
        }

        /** Applis autorisées installées, avec leur vraie icône, pour la page de session. */
        @JavascriptInterface public String allowedApps() {
            JSONArray arr = new JSONArray();
            PackageManager pm = getPackageManager();
            for (String[] app : Allowed.SESSION_APPS) {
                for (int i = 1; i < app.length; i++) {
                    if (pm.getLaunchIntentForPackage(app[i]) == null) continue;
                    try {
                        JSONObject o = new JSONObject();
                        o.put("label", app[0]);
                        o.put("pkg", app[i]);
                        o.put("icon", iconData(pm.getApplicationIcon(app[i])));
                        arr.put(o);
                    } catch (Exception ignored) { }
                    break;
                }
            }
            return arr.toString();
        }

        @JavascriptInterface public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) { return "?"; }
        }
    }
}
