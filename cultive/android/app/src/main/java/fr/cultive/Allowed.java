package fr.cultive;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Applis qui restent ouvertes pendant une session (tout le reste est bloqué). */
final class Allowed {
    private Allowed() { }

    /** Les applis choisies : Claude, Chrome, Messages, Téléphone, WhatsApp, Horloge. */
    static final Set<String> CHOSEN = new HashSet<>(Arrays.asList(
        // Claude
        "com.anthropic.claude",
        // Chrome
        "com.android.chrome",
        // Messages
        "com.samsung.android.messaging", "com.google.android.apps.messaging",
        // Téléphone (appels) et contacts pour appeler
        "com.samsung.android.dialer", "com.samsung.android.incallui",
        "com.samsung.android.app.telephonyui", "com.samsung.android.app.contacts",
        "com.google.android.dialer", "com.google.android.contacts",
        "com.android.dialer", "com.android.incallui", "com.android.phone",
        "com.android.server.telecom", "com.android.contacts",
        // WhatsApp
        "com.whatsapp", "com.whatsapp.w4b",
        // Horloge
        "com.sec.android.app.clockpackage", "com.google.android.deskclock", "com.android.deskclock",
        // Appareil photo (pour prendre des photos depuis Claude)
        "com.sec.android.app.camera", "com.google.android.GoogleCamera", "com.android.camera", "com.android.camera2"
    ));

    /** Les applis affichées sur la page de session : nom + paquets possibles (le premier installé gagne). */
    static final String[][] SESSION_APPS = {
        {"Claude", "com.anthropic.claude"},
        {"Chrome", "com.android.chrome"},
        {"Messages", "com.samsung.android.messaging", "com.google.android.apps.messaging"},
        {"Téléphone", "com.samsung.android.dialer", "com.google.android.dialer", "com.android.dialer"},
        {"WhatsApp", "com.whatsapp", "com.whatsapp.w4b"},
        {"Horloge", "com.sec.android.app.clockpackage", "com.google.android.deskclock", "com.android.deskclock"},
        {"Appareil photo", "com.sec.android.app.camera", "com.google.android.GoogleCamera", "com.android.camera2", "com.android.camera"},
    };

    /** Le strict nécessaire du système (barre de notifications, partage, choix de fichiers…). */
    static final Set<String> SYSTEM = new HashSet<>(Arrays.asList(
        "fr.cultive", "android", "com.android.systemui",
        "com.google.android.documentsui", "com.android.documentsui",
        "com.google.android.providers.media.module", "com.android.providers.media.module",
        "com.google.android.permissioncontroller", "com.android.permissioncontroller",
        "com.android.intentresolver", "com.samsung.android.emergency",
        "com.samsung.android.app.sos", "com.android.emergency"
    ));

    private static Set<String> launchers;

    static synchronized Set<String> launchers(Context c) {
        if (launchers == null) {
            launchers = new HashSet<>();
            try {
                Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
                List<ResolveInfo> l = c.getPackageManager()
                    .queryIntentActivities(home, PackageManager.MATCH_ALL);
                for (ResolveInfo r : l) launchers.add(r.activityInfo.packageName);
            } catch (Exception ignored) { }
            launchers.add("com.sec.android.app.launcher");
        }
        return launchers;
    }

    /** Applis autorisées pendant une session (l'écran d'accueil du téléphone, lui, ne l'est pas). */
    static boolean isAllowed(Context c, String pkg) {
        if (pkg == null) return true;
        return CHOSEN.contains(pkg) || SYSTEM.contains(pkg);
    }

    static boolean isLauncher(Context c, String pkg) {
        return pkg != null && launchers(c).contains(pkg);
    }
}
