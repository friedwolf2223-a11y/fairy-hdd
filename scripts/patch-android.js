const fs = require('fs');
const path = require('path');

const androidMainDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
const manifestPath = path.join(androidMainDir, 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found at:', manifestPath);
  process.exit(1);
}

// 1. Patch AndroidManifest.xml (Permissions + <queries> + MediaService + Focus AccessibilityService)
let xml = fs.readFileSync(manifestPath, 'utf8');
const permissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.QUERY_ALL_PACKAGES'
];

let injectedPerms = '';
for (const perm of permissions) {
  if (!xml.includes(perm)) {
    injectedPerms += `    <uses-permission android:name="${perm}" />\n`;
  }
}

if (injectedPerms) {
  xml = xml.replace('<application', `${injectedPerms}\n    <application`);
}

if (!xml.includes('<queries>')) {
  const queriesXml = `    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>\n\n    <application`;
  xml = xml.replace('<application', queriesXml);
}

if (!xml.includes('FairyMediaService')) {
  const mediaServiceXml = `
        <service
            android:name=".FairyMediaService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />
    </application>`;
  xml = xml.replace('</application>', mediaServiceXml);
}

if (!xml.includes('FairyFocusAccessibilityService')) {
  const focusServiceXml = `
        <service
            android:name=".FairyFocusAccessibilityService"
            android:label="Fairy HDD 집중 모드 차단기"
            android:exported="true"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/fairy_accessibility_config" />
        </service>
    </application>`;
  xml = xml.replace('</application>', focusServiceXml);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Patched AndroidManifest.xml with notifications, exact alarm, mediaPlayback, SYSTEM_ALERT_WINDOW, QUERY_ALL_PACKAGES & AccessibilityService.');

// 2. Write AccessibilityService XML config & Korean description string resource
const resDir = path.join(androidMainDir, 'res');
const resXmlDir = path.join(resDir, 'xml');
const resValuesDir = path.join(resDir, 'values');
fs.mkdirSync(resXmlDir, { recursive: true });
fs.mkdirSync(resValuesDir, { recursive: true });

const accessibilityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault"
    android:canRetrieveWindowContent="false"
    android:notificationTimeout="100"
    android:description="@string/fairy_focus_accessibility_desc" />
`;

const focusStringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="fairy_focus_accessibility_desc">집중 모드 활성화 시 미완료 일정이 남아 있으면 지정한 앱(유튜브 등) 실행을 감지해 페어리 터미널로 안내합니다.</string>
</resources>
`;

fs.writeFileSync(path.join(resXmlDir, 'fairy_accessibility_config.xml'), accessibilityConfigXml, 'utf8');
fs.writeFileSync(path.join(resValuesDir, 'fairy_focus_strings.xml'), focusStringsXml, 'utf8');
console.log('Wrote fairy_accessibility_config.xml and fairy_focus_strings.xml.');

// 3. Replace Android launcher icons with 사진1.jpg
const candidateIcons = [
  path.join(__dirname, '..', '사진1.jpg'),
  path.join(__dirname, '..', '사진1.png'),
  path.join(__dirname, '..', 'icon.png')
];
const customIcon = candidateIcons.find(p => fs.existsSync(p));

if (customIcon && fs.existsSync(resDir)) {
  console.log('Applying custom app icon from:', path.basename(customIcon));
  const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(anyDpiDir)) {
    fs.rmSync(anyDpiDir, { recursive: true, force: true });
  }
  const densities = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
  for (const d of densities) {
    const dir = path.join(resDir, d);
    fs.mkdirSync(dir, { recursive: true });
    for (const oldFile of fs.readdirSync(dir)) {
      if (oldFile.startsWith('ic_launcher')) {
        fs.unlinkSync(path.join(dir, oldFile));
      }
    }
    fs.copyFileSync(customIcon, path.join(dir, 'ic_launcher.jpg'));
    fs.copyFileSync(customIcon, path.join(dir, 'ic_launcher_round.jpg'));
    fs.copyFileSync(customIcon, path.join(dir, 'ic_launcher_foreground.jpg'));
  }
  console.log('Custom launcher icons written to all mipmap densities.');
} else {
  console.log('Warning: 사진1.jpg not found in repo root; keeping default launcher icon.');
}

// 4. Inject Native Android MediaSession Service + Focus Accessibility Blocker + Plugins + MainActivity
const javaPkgDir = path.join(androidMainDir, 'java', 'com', 'fairy', 'hdd');
fs.mkdirSync(javaPkgDir, { recursive: true });

const fairyMediaServiceJava = `package com.fairy.hdd;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Base64;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class FairyMediaService extends Service {
    public static final String CHANNEL_ID = "fairy_media_playback_channel";
    public static final int NOTIFICATION_ID = 77701;

    public static final String ACTION_UPDATE = "com.fairy.hdd.MEDIA_UPDATE";
    public static final String ACTION_PREV = "com.fairy.hdd.MEDIA_PREV";
    public static final String ACTION_TOGGLE = "com.fairy.hdd.MEDIA_TOGGLE";
    public static final String ACTION_NEXT = "com.fairy.hdd.MEDIA_NEXT";
    public static final String ACTION_STOP = "com.fairy.hdd.MEDIA_STOP";

    private static volatile boolean sIsPlaying = false;

    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;

    private String currentTitle = "Fairy Audio";
    private String currentArtist = "Random Play";
    private String currentAlbum = "FAIRY H.D.D.";
    private String currentArtworkUrl = "";
    private Bitmap currentBitmap = null;
    private long currentDurationMs = 0L;
    private long currentPositionMs = 0L;
    private boolean isPlaying = false;

    public static boolean isCurrentlyPlaying() {
        return sIsPlaying;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "FairyHDD::MediaPlaybackWakeLock");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSession(this, "FairyHDDMediaSession");
        mediaSession.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                FairyMediaPlugin.dispatchAction("play", -1);
            }

            @Override
            public void onPause() {
                FairyMediaPlugin.dispatchAction("pause", -1);
            }

            @Override
            public void onSkipToNext() {
                FairyMediaPlugin.dispatchAction("next", -1);
            }

            @Override
            public void onSkipToPrevious() {
                FairyMediaPlugin.dispatchAction("prev", -1);
            }

            @Override
            public void onSeekTo(long pos) {
                FairyMediaPlugin.dispatchAction("seek", pos / 1000.0);
            }

            @Override
            public void onStop() {
                FairyMediaPlugin.dispatchAction("pause", -1);
                releaseWakeLock();
                sIsPlaying = false;
                stopForeground(true);
                stopSelf();
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_PREV.equals(action)) {
            FairyMediaPlugin.dispatchAction("prev", -1);
            return START_STICKY;
        } else if (ACTION_NEXT.equals(action)) {
            FairyMediaPlugin.dispatchAction("next", -1);
            return START_STICKY;
        } else if (ACTION_TOGGLE.equals(action)) {
            FairyMediaPlugin.dispatchAction(isPlaying ? "pause" : "play", -1);
            return START_STICKY;
        } else if (ACTION_STOP.equals(action)) {
            releaseWakeLock();
            isPlaying = false;
            sIsPlaying = false;
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent.hasExtra("title")) currentTitle = intent.getStringExtra("title");
        if (intent.hasExtra("artist")) currentArtist = intent.getStringExtra("artist");
        if (intent.hasExtra("album")) currentAlbum = intent.getStringExtra("album");
        if (intent.hasExtra("durationMs")) currentDurationMs = intent.getLongExtra("durationMs", 0L);
        if (intent.hasExtra("positionMs")) currentPositionMs = intent.getLongExtra("positionMs", 0L);
        isPlaying = intent.getBooleanExtra("isPlaying", false);
        sIsPlaying = isPlaying;

        if (isPlaying) {
            acquireWakeLock();
        } else {
            releaseWakeLock();
        }

        String newArt = intent.getStringExtra("artwork");
        if (newArt == null) newArt = "";

        updateSessionAndForeground();

        if (!newArt.equals(currentArtworkUrl)) {
            currentArtworkUrl = newArt;
            final String targetUrl = newArt;
            new Thread(() -> {
                Bitmap loaded = loadBitmap(targetUrl);
                if (loaded != null) {
                    new Handler(Looper.getMainLooper()).post(() -> {
                        if (targetUrl.equals(currentArtworkUrl)) {
                            currentBitmap = loaded;
                            updateSessionAndForeground();
                        }
                    });
                }
            }).start();
        }

        return START_STICKY;
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {}
    }

    private Bitmap loadBitmap(String src) {
        try {
            if (src != null && src.startsWith("data:image")) {
                int commaIdx = src.indexOf(',');
                if (commaIdx > 0) {
                    byte[] decoded = Base64.decode(src.substring(commaIdx + 1), Base64.DEFAULT);
                    Bitmap bmp = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                    if (bmp != null) return bmp;
                }
            } else if (src != null && (src.startsWith("http://") || src.startsWith("https://"))) {
                HttpURLConnection conn = (HttpURLConnection) new URL(src).openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setDoInput(true);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null) return bmp;
                }
            }
        } catch (Exception ignored) {}
        return BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
    }

    private void updateSessionAndForeground() {
        if (mediaSession == null) return;

        Bitmap art = currentBitmap != null
                ? currentBitmap
                : BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);

        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle != null ? currentTitle : "Fairy Audio")
                .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist != null ? currentArtist : "Random Play")
                .putString(MediaMetadata.METADATA_KEY_ALBUM, currentAlbum != null ? currentAlbum : "FAIRY H.D.D.");
        if (currentDurationMs > 0) {
            metaBuilder.putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs);
        }
        if (art != null) {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        }
        mediaSession.setMetadata(metaBuilder.build());

        long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SEEK_TO
                | PlaybackState.ACTION_STOP;

        int state = isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        PlaybackState pbState = new PlaybackState.Builder()
                .setActions(actions)
                .setState(state, Math.max(0L, currentPositionMs), isPlaying ? 1.0f : 0.0f)
                .build();
        mediaSession.setPlaybackState(pbState);

        Notification notification = buildNotification(art);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception e) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIFICATION_ID, notification);
        }
    }

    private PendingIntent makeServiceAction(String action, int reqCode) {
        Intent i = new Intent(this, FairyMediaService.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, reqCode, i, flags);
    }

    private Notification buildNotification(Bitmap art) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, 100, openIntent, openFlags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        int toggleIcon = isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String toggleLabel = isPlaying ? "Pause" : "Play";

        builder.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(currentTitle != null ? currentTitle : "Fairy Audio")
                .setContentText(currentArtist != null ? currentArtist : "Random Play")
                .setLargeIcon(art)
                .setContentIntent(contentIntent)
                .setOngoing(isPlaying)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_previous, "Previous", makeServiceAction(ACTION_PREV, 1)).build())
                .addAction(new Notification.Action.Builder(
                        toggleIcon, toggleLabel, makeServiceAction(ACTION_TOGGLE, 2)).build())
                .addAction(new Notification.Action.Builder(
                        android.R.drawable.ic_media_next, "Next", makeServiceAction(ACTION_NEXT, 3)).build())
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        return builder.build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "페어리 오디오 재생 컨트롤",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("잠금화면 및 알림창 미디어 플레이어 표시");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        sIsPlaying = false;
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;

const fairyMediaPluginJava = `package com.fairy.hdd;

import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FairyMedia")
public class FairyMediaPlugin extends Plugin {
    private static FairyMediaPlugin instance;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    public static void dispatchAction(String action, double positionSec) {
        if (instance != null) {
            JSObject ret = new JSObject();
            ret.put("action", action);
            if (positionSec >= 0) {
                ret.put("position", positionSec);
            }
            instance.notifyListeners("mediaAction", ret);
        }
    }

    @PluginMethod
    public void updatePlayback(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, FairyMediaService.class);
        intent.setAction(FairyMediaService.ACTION_UPDATE);
        intent.putExtra("title", call.getString("title", "Fairy Audio"));
        intent.putExtra("artist", call.getString("artist", "Random Play"));
        intent.putExtra("album", call.getString("album", "FAIRY H.D.D."));
        intent.putExtra("artwork", call.getString("artwork", ""));
        intent.putExtra("isPlaying", Boolean.TRUE.equals(call.getBoolean("isPlaying", false)));
        double durSec = call.getDouble("duration", 0.0);
        double posSec = call.getDouble("position", 0.0);
        intent.putExtra("durationMs", (long) (durSec * 1000.0));
        intent.putExtra("positionMs", (long) (posSec * 1000.0));

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to update media service: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopService(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, FairyMediaService.class);
        intent.setAction(FairyMediaService.ACTION_STOP);
        try {
            ctx.startService(intent);
        } catch (Exception ignored) {}
        call.resolve();
    }
}
`;

const fairyFocusPrefsJava = `package com.fairy.hdd;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;

public class FairyFocusPrefs {
    private static final String PREFS_NAME = "fairy_focus_prefs";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_AUTO_RELEASE = "auto_release_when_done";
    private static final String KEY_BLOCKED_PACKAGES = "blocked_packages_json";
    private static final String KEY_PENDING_COUNT = "pending_count";
    private static final String KEY_ALLOW_MAP = "allow_map_json";
    private static final String KEY_LAST_BLOCKED_PKG = "last_blocked_pkg";
    private static final String KEY_LAST_BLOCKED_NAME = "last_blocked_name";
    private static final String KEY_LAST_BLOCKED_TS = "last_blocked_ts";

    private static final Set<String> SYSTEM_WHITELIST = new HashSet<>(Arrays.asList(
            "android",
            "com.android.settings",
            "com.android.systemui",
            "com.samsung.android.accessibility",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.samsung.android.incallui",
            "com.android.incallui",
            "com.samsung.android.dialer",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.android.phone",
            "com.sec.android.app.launcher",
            "com.google.android.apps.nexuslauncher"
    ));

    private static SharedPreferences getPrefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static boolean isEnabled(Context ctx) {
        return getPrefs(ctx).getBoolean(KEY_ENABLED, false);
    }

    public static boolean isAutoReleaseWhenDone(Context ctx) {
        return getPrefs(ctx).getBoolean(KEY_AUTO_RELEASE, true);
    }

    public static int getPendingCount(Context ctx) {
        return getPrefs(ctx).getInt(KEY_PENDING_COUNT, 0);
    }

    public static Set<String> getBlockedPackages(Context ctx) {
        String raw = getPrefs(ctx).getString(KEY_BLOCKED_PACKAGES, "[\\"com.google.android.youtube\\"]");
        Set<String> set = new HashSet<>();
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                String p = arr.optString(i, "").trim();
                if (!p.isEmpty()) set.add(p);
            }
        } catch (Exception ignored) {
            set.add("com.google.android.youtube");
        }
        return set;
    }

    public static JSONArray getBlockedPackagesArray(Context ctx) {
        Set<String> set = getBlockedPackages(ctx);
        JSONArray arr = new JSONArray();
        for (String s : set) arr.put(s);
        return arr;
    }

    public static JSONObject getAllowMap(Context ctx) {
        String raw = getPrefs(ctx).getString(KEY_ALLOW_MAP, "{}");
        JSONObject clean = new JSONObject();
        long now = System.currentTimeMillis();
        boolean changed = false;
        try {
            JSONObject obj = new JSONObject(raw);
            Iterator<String> keys = obj.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                long until = obj.optLong(k, 0L);
                if (until > now) {
                    clean.put(k, until);
                } else {
                    changed = true;
                }
            }
        } catch (Exception ignored) {}
        if (changed) {
            getPrefs(ctx).edit().putString(KEY_ALLOW_MAP, clean.toString()).apply();
        }
        return clean;
    }

    public static long getAllowUntil(Context ctx, String pkg) {
        JSONObject map = getAllowMap(ctx);
        return map.optLong(pkg, 0L);
    }

    public static void setAllowUntil(Context ctx, String pkg, long untilMs) {
        JSONObject map = getAllowMap(ctx);
        try {
            map.put(pkg, untilMs);
        } catch (Exception ignored) {}
        getPrefs(ctx).edit().putString(KEY_ALLOW_MAP, map.toString()).apply();
    }

    public static void revokeAllow(Context ctx, String pkg) {
        if (pkg == null || pkg.isEmpty() || "ALL".equalsIgnoreCase(pkg)) {
            getPrefs(ctx).edit().putString(KEY_ALLOW_MAP, "{}").apply();
            return;
        }
        JSONObject map = getAllowMap(ctx);
        map.remove(pkg);
        getPrefs(ctx).edit().putString(KEY_ALLOW_MAP, map.toString()).apply();
    }

    public static void syncConfig(Context ctx, boolean enabled, boolean autoRelease, Set<String> blocked, int pendingCount, JSONObject incomingAllowMap, boolean replaceAllowMap) {
        JSONArray arr = new JSONArray();
        if (blocked != null) {
            for (String p : blocked) {
                if (p != null && !p.trim().isEmpty()) arr.put(p.trim());
            }
        }
        JSONObject finalAllow = replaceAllowMap ? new JSONObject() : getAllowMap(ctx);
        long now = System.currentTimeMillis();
        if (incomingAllowMap != null) {
            Iterator<String> keys = incomingAllowMap.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                long incUntil = incomingAllowMap.optLong(k, 0L);
                long curUntil = finalAllow.optLong(k, 0L);
                long best = Math.max(curUntil, incUntil);
                if (best > now) {
                    try { finalAllow.put(k, best); } catch (Exception ignored) {}
                }
            }
        }
        getPrefs(ctx).edit()
                .putBoolean(KEY_ENABLED, enabled)
                .putBoolean(KEY_AUTO_RELEASE, autoRelease)
                .putString(KEY_BLOCKED_PACKAGES, arr.toString())
                .putInt(KEY_PENDING_COUNT, Math.max(0, pendingCount))
                .putString(KEY_ALLOW_MAP, finalAllow.toString())
                .apply();
    }

    public static boolean shouldBlock(Context ctx, String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        if (!isEnabled(ctx)) return false;
        if (pkg.equals(ctx.getPackageName())) return false;
        if (SYSTEM_WHITELIST.contains(pkg)) return false;
        if (!getBlockedPackages(ctx).contains(pkg)) return false;
        if (isAutoReleaseWhenDone(ctx) && getPendingCount(ctx) <= 0) return false;
        if (getAllowUntil(ctx, pkg) > System.currentTimeMillis()) return false;
        return true;
    }

    public static void saveLastBlocked(Context ctx, String pkg, String appName, long ts) {
        getPrefs(ctx).edit()
                .putString(KEY_LAST_BLOCKED_PKG, pkg)
                .putString(KEY_LAST_BLOCKED_NAME, appName)
                .putLong(KEY_LAST_BLOCKED_TS, ts)
                .apply();
    }

    public static JSONObject consumeLastBlocked(Context ctx) {
        SharedPreferences sp = getPrefs(ctx);
        String pkg = sp.getString(KEY_LAST_BLOCKED_PKG, "");
        String name = sp.getString(KEY_LAST_BLOCKED_NAME, "");
        long ts = sp.getLong(KEY_LAST_BLOCKED_TS, 0L);
        JSONObject res = new JSONObject();
        try {
            if (!pkg.isEmpty() && ts > 0 && (System.currentTimeMillis() - ts) < 120000L) {
                res.put("blocked", true);
                res.put("packageName", pkg);
                res.put("appName", name.isEmpty() ? pkg : name);
                res.put("timestamp", ts);
            } else {
                res.put("blocked", false);
            }
        } catch (Exception ignored) {}
        sp.edit()
                .remove(KEY_LAST_BLOCKED_PKG)
                .remove(KEY_LAST_BLOCKED_NAME)
                .remove(KEY_LAST_BLOCKED_TS)
                .apply();
        return res;
    }

    public static String getAppLabel(Context ctx, String pkg) {
        try {
            PackageManager pm = ctx.getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(ai);
            if (label != null && label.length() > 0) return label.toString();
        } catch (Exception ignored) {}
        return pkg;
    }
}
`;

const fairyFocusAccessibilityServiceJava = `package com.fairy.hdd;

import android.accessibilityservice.AccessibilityService;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;

public class FairyFocusAccessibilityService extends AccessibilityService {
    private static final String CHANNEL_ID = "fairy_focus_intercept_channel";
    private static final int NOTIF_ID = 77702;

    private String lastInterceptPkg = "";
    private long lastInterceptMs = 0L;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return;
        }
        CharSequence pkgCs = event.getPackageName();
        if (pkgCs == null) return;
        String pkg = pkgCs.toString();

        if (!FairyFocusPrefs.shouldBlock(this, pkg)) {
            return;
        }

        long now = System.currentTimeMillis();
        if (pkg.equals(lastInterceptPkg) && (now - lastInterceptMs) < 1800L) {
            return;
        }
        lastInterceptPkg = pkg;
        lastInterceptMs = now;

        String appName = FairyFocusPrefs.getAppLabel(this, pkg);
        FairyFocusPrefs.saveLastBlocked(this, pkg, appName, now);
        FairyFocusPlugin.dispatchBlocked(pkg, appName, now);

        try {
            performGlobalAction(GLOBAL_ACTION_HOME);
        } catch (Exception ignored) {}

        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            Intent launch = new Intent(FairyFocusAccessibilityService.this, MainActivity.class);
            launch.addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP
                            | Intent.FLAG_ACTIVITY_CLEAR_TOP
                            | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            );
            launch.putExtra("fairy_blocked_pkg", pkg);
            launch.putExtra("fairy_blocked_name", appName);
            launch.putExtra("fairy_blocked_ts", now);
            try {
                startActivity(launch);
            } catch (Exception e) {
                postFallbackNotification(launch, appName);
            }
        }, 150L);
    }

    private void postFallbackNotification(Intent launchIntent, String appName) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "페어리 집중 모드 차단 알림",
                    NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("차단된 앱 감지 시 페어리 터미널로 복귀 안내");
            nm.createNotificationChannel(ch);
        }

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(this, 200, launchIntent, flags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        builder.setSmallIcon(android.R.drawable.ic_lock_lock)
                .setContentTitle("집중 모드: " + appName + " 차단됨")
                .setContentText("남은 의뢰를 완료하거나 페어리에게 허락을 받으세요.")
                .setAutoCancel(true)
                .setContentIntent(pi);

        nm.notify(NOTIF_ID, builder.build());
    }

    @Override
    public void onInterrupt() {
        // Required override
    }
}
`;

const fairyFocusPluginJava = `package com.fairy.hdd;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "FairyFocus")
public class FairyFocusPlugin extends Plugin {
    private static FairyFocusPlugin instance;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    public static void dispatchBlocked(String pkg, String appName, long timestamp) {
        if (instance != null) {
            JSObject ret = new JSObject();
            ret.put("packageName", pkg);
            ret.put("appName", appName != null && !appName.isEmpty() ? appName : pkg);
            ret.put("timestamp", timestamp);
            instance.notifyListeners("appBlocked", ret);
        }
    }

    @PluginMethod
    public void syncFocusConfig(PluginCall call) {
        Context ctx = getContext();
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        boolean autoRelease = Boolean.TRUE.equals(call.getBoolean("autoReleaseWhenDone", true));
        int pendingCount = call.getInt("pendingCount", 0);
        boolean replaceAllowMap = Boolean.TRUE.equals(call.getBoolean("replaceAllowMap", false));

        Set<String> blocked = new HashSet<>();
        JSArray arr = call.getArray("blockedPackages");
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                String p = arr.optString(i, "").trim();
                if (!p.isEmpty()) blocked.add(p);
            }
        }
        JSObject allowObj = call.getObject("allowMap");
        FairyFocusPrefs.syncConfig(ctx, enabled, autoRelease, blocked, pendingCount, allowObj, replaceAllowMap);

        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getFocusState(PluginCall call) {
        Context ctx = getContext();
        JSObject res = new JSObject();
        res.put("enabled", FairyFocusPrefs.isEnabled(ctx));
        res.put("autoReleaseWhenDone", FairyFocusPrefs.isAutoReleaseWhenDone(ctx));
        res.put("pendingCount", FairyFocusPrefs.getPendingCount(ctx));
        try {
            JSONArray blockedArr = FairyFocusPrefs.getBlockedPackagesArray(ctx);
            res.put("blockedPackages", blockedArr);
            JSONObject allowMap = FairyFocusPrefs.getAllowMap(ctx);
            res.put("allowMap", allowMap);
        } catch (Exception ignored) {}
        call.resolve(res);
    }

    @PluginMethod
    public void consumePendingBlock(PluginCall call) {
        Context ctx = getContext();
        JSONObject consumed = FairyFocusPrefs.consumeLastBlocked(ctx);
        JSObject res = new JSObject();
        res.put("blocked", consumed.optBoolean("blocked", false));
        if (consumed.optBoolean("blocked", false)) {
            res.put("packageName", consumed.optString("packageName", ""));
            res.put("appName", consumed.optString("appName", ""));
            res.put("timestamp", consumed.optLong("timestamp", 0L));
        }
        call.resolve(res);
    }

    @PluginMethod
    public void grantTempUnlock(PluginCall call) {
        Context ctx = getContext();
        String pkg = call.getString("packageName", "").trim();
        if (pkg.isEmpty()) {
            call.reject("packageName is required");
            return;
        }
        int minutes = call.getInt("minutes", 10);
        if (minutes < 1) minutes = 1;
        if (minutes > 180) minutes = 180;
        boolean launchApp = Boolean.TRUE.equals(call.getBoolean("launchApp", true));

        long allowUntil = System.currentTimeMillis() + (minutes * 60_000L);
        FairyFocusPrefs.setAllowUntil(ctx, pkg, allowUntil);

        boolean launched = false;
        if (launchApp) {
            launched = launchPackage(ctx, pkg);
        }

        JSObject res = new JSObject();
        res.put("ok", true);
        res.put("packageName", pkg);
        res.put("allowUntil", allowUntil);
        res.put("launched", launched);
        call.resolve(res);
    }

    @PluginMethod
    public void revokeTempUnlock(PluginCall call) {
        Context ctx = getContext();
        String pkg = call.getString("packageName", "").trim();
        FairyFocusPrefs.revokeAllow(ctx, pkg);
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        Context ctx = getContext();
        String pkg = call.getString("packageName", "").trim();
        boolean launched = !pkg.isEmpty() && launchPackage(ctx, pkg);
        JSObject res = new JSObject();
        res.put("ok", launched);
        call.resolve(res);
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        boolean accessibilityEnabled = isAccessibilityServiceEnabled(ctx);
        boolean overlayEnabled = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        boolean batteryUnrestricted = pm != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || pm.isIgnoringBatteryOptimizations(ctx.getPackageName()));

        JSObject res = new JSObject();
        res.put("accessibilityEnabled", accessibilityEnabled);
        res.put("overlayEnabled", overlayEnabled);
        res.put("batteryUnrestricted", batteryUnrestricted);
        call.resolve(res);
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        String type = call.getString("type", "accessibility");
        Intent intent;
        try {
            if ("overlay".equals(type) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + ctx.getPackageName()));
            } else if ("app_details".equals(type)) {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
            } else if ("battery".equals(type) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            } else if ("home".equals(type)) {
                intent = new Intent(Settings.ACTION_HOME_SETTINGS);
            } else {
                intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {}
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        String myPkg = ctx.getPackageName();

        Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
        mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);

        List<ResolveInfo> resolveInfos = pm.queryIntentActivities(mainIntent, 0);
        Map<String, String> unique = new HashMap<>();
        for (ResolveInfo ri : resolveInfos) {
            if (ri.activityInfo == null) continue;
            String pkg = ri.activityInfo.packageName;
            if (pkg == null || pkg.isEmpty() || pkg.equals(myPkg)) continue;
            if (!unique.containsKey(pkg)) {
                CharSequence labelCs = ri.loadLabel(pm);
                String label = (labelCs != null && labelCs.length() > 0) ? labelCs.toString() : pkg;
                unique.put(pkg, label);
            }
        }

        List<Map.Entry<String, String>> entries = new ArrayList<>(unique.entrySet());
        Collator collator = Collator.getInstance(Locale.KOREAN);
        Collections.sort(entries, (a, b) -> collator.compare(a.getValue(), b.getValue()));

        JSArray apps = new JSArray();
        for (Map.Entry<String, String> e : entries) {
            JSObject item = new JSObject();
            item.put("packageName", e.getKey());
            item.put("label", e.getValue());
            apps.put(item);
        }

        JSObject res = new JSObject();
        res.put("apps", apps);
        call.resolve(res);
    }

    private boolean isAccessibilityServiceEnabled(Context ctx) {
        try {
            String enabled = Settings.Secure.getString(
                    ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (enabled == null || enabled.isEmpty()) return false;
            String pkg = ctx.getPackageName();
            String fullComp = pkg + "/" + FairyFocusAccessibilityService.class.getName();
            String shortComp = pkg + "/." + FairyFocusAccessibilityService.class.getSimpleName();
            String[] parts = enabled.split(":");
            for (String p : parts) {
                if (p.equalsIgnoreCase(fullComp) || p.equalsIgnoreCase(shortComp)) {
                    return true;
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    private boolean launchPackage(Context ctx, String pkg) {
        try {
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
                ctx.startActivity(launch);
                return true;
            }
        } catch (Exception ignored) {}
        return false;
    }
}
`;

const mainActivityJava = `package com.fairy.hdd;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FairyMediaPlugin.class);
        registerPlugin(FairyFocusPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    finish();
                    return;
                }
                final WebView webView = getBridge().getWebView();
                webView.evaluateJavascript(
                        "(function(){ return (window.__fairyHandleBackButton) ? window.__fairyHandleBackButton(true) : 'fallback'; })()",
                        value -> {
                            if ("\\"exit\\"".equals(value)) {
                                if (FairyMediaService.isCurrentlyPlaying()) {
                                    moveTaskToBack(true);
                                } else {
                                    finish();
                                }
                            } else if ("\\"handled\\"".equals(value)) {
                                // Handled by JS layer stack or exit confirmation toast
                            } else {
                                if (webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    finish();
                                }
                            }
                        }
                );
            }
        });
        handleFocusIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleFocusIntent(intent);
    }

    private void handleFocusIntent(Intent intent) {
        if (intent == null || !intent.hasExtra("fairy_blocked_pkg")) return;
        String pkg = intent.getStringExtra("fairy_blocked_pkg");
        String appName = intent.getStringExtra("fairy_blocked_name");
        long ts = intent.getLongExtra("fairy_blocked_ts", System.currentTimeMillis());
        intent.removeExtra("fairy_blocked_pkg");
        intent.removeExtra("fairy_blocked_name");
        intent.removeExtra("fairy_blocked_ts");
        if (pkg != null && !pkg.isEmpty()) {
            FairyFocusPlugin.dispatchBlocked(pkg, appName != null ? appName : pkg, ts);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        if (FairyMediaService.isCurrentlyPlaying()) {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                webView.onResume();
                webView.resumeTimers();
            }
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'FairyMediaService.java'), fairyMediaServiceJava, 'utf8');
fs.writeFileSync(path.join(javaPkgDir, 'FairyMediaPlugin.java'), fairyMediaPluginJava, 'utf8');
fs.writeFileSync(path.join(javaPkgDir, 'FairyFocusPrefs.java'), fairyFocusPrefsJava, 'utf8');
fs.writeFileSync(path.join(javaPkgDir, 'FairyFocusAccessibilityService.java'), fairyFocusAccessibilityServiceJava, 'utf8');
fs.writeFileSync(path.join(javaPkgDir, 'FairyFocusPlugin.java'), fairyFocusPluginJava, 'utf8');
fs.writeFileSync(path.join(javaPkgDir, 'MainActivity.java'), mainActivityJava, 'utf8');
console.log('Injected FairyMedia + FairyFocus native classes and patched MainActivity.java.');
