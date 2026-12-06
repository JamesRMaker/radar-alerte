package fr.cultive;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;

/**
 * Garde la session en vie : notification avec compte à rebours, ambiance sonore,
 * et fin de session (vibration + notification « ta plante a fleuri »).
 */
public class SessionService extends Service {

    static final String CH_SESSION = "session";
    static final String CH_DONE = "fin";
    static final int ID_SESSION = 1;
    static final int ID_DONE = 2;

    private final Handler handler = new Handler(Looper.getMainLooper());

    private final Runnable finish = this::onSessionEnd;

    static void start(Context c) {
        Intent i = new Intent(c, SessionService.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    static void stop(Context c) {
        c.stopService(new Intent(c, SessionService.class));
    }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel s = new NotificationChannel(CH_SESSION, "Session en cours", NotificationManager.IMPORTANCE_LOW);
        s.setShowBadge(false);
        nm.createNotificationChannel(s);
        NotificationChannel d = new NotificationChannel(CH_DONE, "Fin de session", NotificationManager.IMPORTANCE_HIGH);
        nm.createNotificationChannel(d);
    }

    private PendingIntent openApp() {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        channels(this);
        Sound.init(this);
        long end = Store.end(this);
        Notification n = new Notification.Builder(this, CH_SESSION)
            .setSmallIcon(R.drawable.ic_launcher_fg)
            .setContentTitle(Store.isTest(this) ? "Session test 🧪" : "Session en cours 🌱")
            .setContentText(Store.plantName(this) + " pousse… Ne lâche rien.")
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setWhen(end)
            .setShowWhen(true)
            .setOngoing(true)
            .setContentIntent(openApp())
            .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(ID_SESSION, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(ID_SESSION, n);
        }
        handler.removeCallbacks(finish);
        if (!Store.isRunning(this)) {
            onSessionEnd();
            return START_NOT_STICKY;
        }
        handler.postDelayed(finish, Math.max(0, end - System.currentTimeMillis()) + 300);
        String snd = Store.prefs(this).getString("sound", "aucun");
        float vol = Store.prefs(this).getFloat("volume", 0.6f);
        Sound.play(snd, vol);
        CultiveWidget.refresh(this);
        return START_STICKY;
    }

    private void onSessionEnd() {
        Sound.stop();
        long end = Store.end(this);
        if (Store.DONE.equals(Store.status(this)) && Store.prefs(this).getLong("notified", 0) != end) {
            Store.prefs(this).edit().putLong("notified", end).apply();
            try {
                Vibrator v = getSystemService(Vibrator.class);
                if (v != null) v.vibrate(VibrationEffect.createWaveform(new long[]{0, 250, 150, 250, 150, 500}, -1));
            } catch (Exception ignored) { }
            Notification n = new Notification.Builder(this, CH_DONE)
                .setSmallIcon(R.drawable.ic_launcher_fg)
                .setContentTitle(Store.isTest(this) ? "Session test terminée 🧪" : "Session terminée ! 🌸")
                .setContentText(Store.plantName(this) + " a fleuri. Viens la mettre dans ton jardin.")
                .setAutoCancel(true)
                .setContentIntent(openApp())
                .build();
            getSystemService(NotificationManager.class).notify(ID_DONE, n);
        }
        CultiveWidget.refresh(this);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(finish);
        Sound.stop();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
