package fr.cmep.gestion;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import android.graphics.Rect;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.text.Text;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** Lit le texte d'une facture (photo ou PDF), directement sur le téléphone. */
class Ocr {
    interface Fin { void texte(String t); }

    private static TextRecognizer lecteur;

    static void lire(Context ctx, File f, Fin fin) {
        new Thread(() -> {
            try {
                InputImage img;
                if (f.getName().toLowerCase().endsWith(".pdf")) {
                    Bitmap b = premierePage(f);
                    if (b == null) { fin.texte(""); return; }
                    img = InputImage.fromBitmap(b, 0);
                } else {
                    img = InputImage.fromFilePath(ctx, Uri.fromFile(f));
                }
                if (lecteur == null) lecteur = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                lecteur.process(img)
                    .addOnSuccessListener(t -> fin.texte(t.getText()))
                    .addOnFailureListener(e -> fin.texte(""));
            } catch (Throwable e) {
                fin.texte("");
            }
        }).start();
    }

    /** Même lecture, mais en attendant le résultat (à appeler hors du fil principal). */
    static String lireBloquant(Context ctx, File f) {
        try {
            InputImage img;
            if (f.getName().toLowerCase().endsWith(".pdf")) {
                Bitmap b = premierePage(f);
                if (b == null) return "";
                img = InputImage.fromBitmap(b, 0);
            } else {
                img = InputImage.fromFilePath(ctx, Uri.fromFile(f));
            }
            if (lecteur == null) lecteur = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            return Tasks.await(lecteur.process(img)).getText();
        } catch (Throwable e) {
            return "";
        }
    }

    /**
     * Relevé bancaire en image (JPG, PNG, capture d'écran) : chaque mot lu avec sa position,
     * ramenée à une page d'environ 600 de large comme un PDF. À appeler hors du fil principal.
     */
    static void motsImage(Context ctx, File f, int page, JSONArray out) throws Exception {
        if (lecteur == null) lecteur = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        Text t = Tasks.await(lecteur.process(InputImage.fromFilePath(ctx, Uri.fromFile(f))));
        List<Text.Element> mots = new ArrayList<>();
        int droite = 1;
        for (Text.TextBlock b : t.getTextBlocks())
            for (Text.Line l : b.getLines())
                for (Text.Element e : l.getElements()) {
                    Rect r = e.getBoundingBox();
                    if (r == null) continue;
                    mots.add(e);
                    droite = Math.max(droite, r.right);
                }
        double echelle = 600.0 / droite;
        for (Text.Element e : mots) {
            Rect r = e.getBoundingBox();
            JSONObject o = new JSONObject();
            o.put("p", page);
            o.put("x", Math.round(r.left * echelle * 10) / 10.0);
            o.put("x2", Math.round(r.right * echelle * 10) / 10.0);
            o.put("y", Math.round(r.exactCenterY() * echelle * 10) / 10.0);
            o.put("h", Math.round(r.height() * echelle * 10) / 10.0);
            o.put("t", e.getText());
            out.put(o);
        }
    }

    /** Première page du PDF en image (environ 1700 pixels de large, fond blanc). */
    private static Bitmap premierePage(File f) {
        try (ParcelFileDescriptor pfd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer r = new PdfRenderer(pfd)) {
            if (r.getPageCount() == 0) return null;
            try (PdfRenderer.Page p = r.openPage(0)) {
                float echelle = 1700f / Math.max(1, p.getWidth());
                int w = Math.round(p.getWidth() * echelle), h = Math.round(p.getHeight() * echelle);
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                b.eraseColor(Color.WHITE);
                p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                return b;
            }
        } catch (Exception e) {
            return null;
        }
    }
}
