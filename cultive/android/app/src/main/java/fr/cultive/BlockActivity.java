package fr.cultive;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.Random;

/** Écran affiché à la place d'une appli bloquée pendant une session. */
public class BlockActivity extends Activity {

    private static final String[][] QUOTES = {
        {"Pendant qu'on la diffère, la vie passe.", "Sénèque"},
        {"Ce n'est pas que nous ayons peu de temps, c'est que nous en perdons beaucoup.", "Sénèque"},
        {"Tout le malheur des hommes vient d'une seule chose, qui est de ne savoir pas demeurer en repos, dans une chambre.", "Pascal"},
        {"Il faut cultiver notre jardin.", "Voltaire"},
        {"Le hasard ne favorise que les esprits préparés.", "Louis Pasteur"},
        {"Pas un jour sans une ligne.", "Pline l'Ancien"},
        {"Ne te conduis pas comme si tu devais vivre dix mille ans.", "Marc Aurèle"},
        {"Tu peux remettre à plus tard, mais le temps, lui, ne t'attendra pas.", "Benjamin Franklin"},
    };

    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView timeView;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!Store.isRunning(BlockActivity.this)) {
                timeView.setText("Session terminée !");
                return;
            }
            long left = Math.max(0, Store.end(BlockActivity.this) - System.currentTimeMillis());
            long s = left / 1000;
            timeView.setText(String.format("Encore %d:%02d", s / 60, s % 60));
            handler.postDelayed(this, 1000);
        }
    };

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        return t;
    }

    private TextView button(String s, int bg, int fg) {
        TextView b = text(s, 17, fg, true);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(28));
        b.setBackground(d);
        b.setPadding(dp(24), dp(16), dp(24), dp(16));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        b.setLayoutParams(lp);
        return b;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(40), dp(28), dp(40));
        root.setBackgroundColor(Color.rgb(0x1E, 0x3A, 0x2C));

        root.addView(text("🌱", 64, Color.WHITE, false));
        TextView title = text("Retourne bosser !", 32, Color.WHITE, true);
        title.setPadding(0, dp(12), 0, dp(6));
        root.addView(title);
        root.addView(text(Store.plantName(this) + " est en train de pousser.\nSi tu abandonnes, elle fanera.",
            16, Color.rgb(0xCF, 0xE8, 0xD8), false));

        timeView = text("", 22, Color.rgb(0xF2, 0xB2, 0x4C), true);
        timeView.setPadding(0, dp(20), 0, dp(20));
        root.addView(timeView);

        String[] q = QUOTES[new Random().nextInt(QUOTES.length)];
        TextView quote = text("« " + q[0] + " »\n— " + q[1], 15, Color.rgb(0xE8, 0xE4, 0xD8), false);
        quote.setTypeface(Typeface.create("serif", Typeface.ITALIC));
        quote.setPadding(0, 0, 0, dp(24));
        root.addView(quote);

        TextView back = button("J'y retourne", Color.rgb(0xF2, 0xB2, 0x4C), Color.rgb(0x1E, 0x3A, 0x2C));
        back.setOnClickListener(v -> {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        });
        root.addView(back);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        TextView claude = button("Claude", Color.rgb(0x2F, 0x6B, 0x4F), Color.WHITE);
        TextView chrome = button("Chrome", Color.rgb(0x2F, 0x6B, 0x4F), Color.WHITE);
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
        half.topMargin = dp(12);
        half.setMarginEnd(dp(6));
        claude.setLayoutParams(half);
        LinearLayout.LayoutParams half2 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
        half2.topMargin = dp(12);
        half2.setMarginStart(dp(6));
        chrome.setLayoutParams(half2);
        claude.setOnClickListener(v -> open("com.anthropic.claude"));
        chrome.setOnClickListener(v -> open("com.android.chrome"));
        row.addView(claude);
        row.addView(chrome);
        root.addView(row, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        setContentView(root);
    }

    private void open(String pkg) {
        Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
        if (i != null) {
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.removeCallbacks(tick);
        handler.post(tick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    @Override
    public void onBackPressed() {
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
