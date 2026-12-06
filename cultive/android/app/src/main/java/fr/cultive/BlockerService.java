package fr.cultive;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Intent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Mode prison : pendant une session en cours, toute appli non autorisée qui s'ouvre
 * est aussitôt fermée (retour à l'accueil) et remplacée par l'écran « Retourne bosser ».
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
        if (now - lastBlock < 700) return;
        lastBlock = now;
        Store.addAttempt(this);
        performGlobalAction(GLOBAL_ACTION_HOME);
        Intent i = new Intent(this, BlockActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try { startActivity(i); } catch (Exception ignored) { }
    }

    @Override
    public void onInterrupt() { }
}
