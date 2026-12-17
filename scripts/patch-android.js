const fs = require('fs');
const path = require('path');

const androidMainDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
const manifestPath = path.join(androidMainDir, 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found at:', manifestPath);
  process.exit(1);
}

// 1. Patch AndroidManifest.xml (Permissions + Foreground Media Service)
let xml = fs.readFileSync(manifestPath, 'utf8');
const permissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'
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

if (!xml.includes('FairyMediaService')) {
  const serviceXml = `
        <service
            android:name=".FairyMediaService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />
    </application>`;
  xml = xml.replace('</application>', serviceXml);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Patched AndroidManifest.xml with notification, exact alarm, wake lock & mediaPlayback foreground service.');

// 2. Replace Android launcher icons with 사진1.jpg
const resDir = path.join(androidMainDir, 'res');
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

// 3. Inject Native Android MediaSession Service + Capacitor Plugin + MainActivity background audio keep-alive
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

const mainActivityJava = `package com.fairy.hdd;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FairyMediaPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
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
fs.writeFileSync(path.join(javaPkgDir, 'MainActivity.java'), mainActivityJava, 'utf8');
console.log('Injected FairyMediaService.java, FairyMediaPlugin.java, and patched MainActivity.java.');
