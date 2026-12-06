package fr.cultive;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

/**
 * État de la session en cours, partagé entre l'interface, le service de session,
 * le mode prison et le widget. (L'historique, le jardin et les statistiques sont gardés
 * par l'interface.)
 */
final class Store {
    private Store() { }

    static final String RUNNING = "running";
    static final String DONE = "done";
    static final String ABANDONED = "abandoned";
    static final String NONE = "none";

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("cultive", Context.MODE_PRIVATE);
    }

    /** Statut réel : une session « en cours » dont l'heure de fin est passée est terminée. */
    static String status(Context c) {
        SharedPreferences p = prefs(c);
        String s = p.getString("status", NONE);
        if (RUNNING.equals(s) && System.currentTimeMillis() >= p.getLong("end", 0)) {
            p.edit().putString("status", DONE).apply();
            return DONE;
        }
        return s;
    }

    static boolean isRunning(Context c) {
        return RUNNING.equals(status(c));
    }

    static void start(Context c, int minutes, String plantId, String plantName, int priorMin, boolean test) {
        long now = System.currentTimeMillis();
        prefs(c).edit()
            .putString("status", RUNNING)
            .putLong("start", now)
            .putLong("end", now + minutes * 60_000L)
            .putInt("minutes", minutes)
            .putString("plantId", plantId)
            .putString("plantName", plantName)
            .putInt("prior", priorMin)
            .putInt("attempts", 0)
            .putLong("stopped", 0)
            .putBoolean("test", test)
            .apply();
    }

    static void abandon(Context c) {
        prefs(c).edit()
            .putString("status", ABANDONED)
            .putLong("stopped", System.currentTimeMillis())
            .apply();
    }

    static void clear(Context c) {
        prefs(c).edit().putString("status", NONE).apply();
    }

    static long end(Context c) {
        return prefs(c).getLong("end", 0);
    }

    static String plantName(Context c) {
        return prefs(c).getString("plantName", "ta plante");
    }

    /** Session test : rien n'est bloqué ni compté. */
    static boolean isTest(Context c) {
        return prefs(c).getBoolean("test", false);
    }

    static void addAttempt(Context c) {
        SharedPreferences p = prefs(c);
        p.edit().putInt("attempts", p.getInt("attempts", 0) + 1).apply();
    }

    static String json(Context c) {
        SharedPreferences p = prefs(c);
        JSONObject o = new JSONObject();
        try {
            o.put("status", status(c));
            o.put("start", p.getLong("start", 0));
            o.put("end", p.getLong("end", 0));
            o.put("stopped", p.getLong("stopped", 0));
            o.put("minutes", p.getInt("minutes", 0));
            o.put("plantId", p.getString("plantId", ""));
            o.put("plantName", p.getString("plantName", ""));
            o.put("prior", p.getInt("prior", 0));
            o.put("attempts", p.getInt("attempts", 0));
            o.put("test", p.getBoolean("test", false));
            o.put("now", System.currentTimeMillis());
        } catch (Exception ignored) { }
        return o.toString();
    }
}
