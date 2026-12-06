package fr.cultive;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Widget d'accueil : série de jours, temps du jour, niveau, bouton « 2 minutes ». */
public class CultiveWidget extends AppWidgetProvider {

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, CultiveWidget.class));
        if (ids != null && ids.length > 0) update(c, m, ids);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        update(c, m, ids);
    }

    private static void update(Context c, AppWidgetManager m, int[] ids) {
        SharedPreferences p = Store.prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.w_streak, "🔥 " + p.getInt("w_streak", 0));
        if (Store.isRunning(c)) {
            String fin = new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date(Store.end(c)));
            v.setTextViewText(R.id.w_line1, "Session en cours · fin à " + fin);
            v.setTextViewText(R.id.w_line2, Store.plantName(c) + " pousse");
            v.setTextViewText(R.id.w_btn, "Voir");
        } else {
            v.setTextViewText(R.id.w_line1, "Aujourd'hui : " + p.getString("w_today", "0 min"));
            v.setTextViewText(R.id.w_line2, p.getString("w_line2", "Cultive"));
            v.setTextViewText(R.id.w_btn, "▶ 2 min");
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(c, 10, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent quick = new Intent(c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra("quick", !Store.isRunning(c));
        v.setOnClickPendingIntent(R.id.w_btn, PendingIntent.getActivity(c, 11, quick,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        m.updateAppWidget(ids, v);
    }
}
