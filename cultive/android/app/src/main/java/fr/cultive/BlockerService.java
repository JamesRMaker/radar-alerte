package fr.cultive;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Intent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Mode prison : pendant une session en cours, toute appli non autorisée qui s'ouvre
 * ou l'écran d'accueil du téléphone ramène aussitôt sur la page de session.
 */
public class BlockerService extends AccessibilityService {

    private long lastBlock = 0;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null || e.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence p = e.getPackageName();
        CharSequence cls = e.getClassName();
        if (p == null || cls == null) return;
        String pkg = p.toString();
        if (Allowed.isAllowed(this, pkg)) return;
        if (!Store.isRunning(this) || Store.isTest(this)) return;
        // Seulement les vrais écrans d'applis (pas les claviers, bulles, fenêtres système).
        try {
            getPackageManager().getActivityInfo(new ComponentName(pkg, cls.toString()), 0);
        } catch (Exception notAnActivity) {
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBlock < 500) return;
        lastBlock = now;
        // Appli interdite ou écran d'accueil du téléphone : retour direct sur la page de session.
        Intent i = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try { startActivity(i); } catch (Exception ignored) { }
    }

    @Override
    public void onInterrupt() { }
}
