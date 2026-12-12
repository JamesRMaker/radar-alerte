package fr.medical.esthetic;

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
        new Thread(() -> fin.texte(lireBloquant(ctx, f))).start();
    }

    /**
     * Texte d'une facture, en attendant le résultat (à appeler hors du fil principal).
     * PDF : d'abord le texte du fichier, toutes pages (exact, et le total des factures de plusieurs
     * pages comme HelloDoc est souvent à la fin) ; si c'est un scan, lecture des 3 premières pages.
     */
    static String lireBloquant(Context ctx, File f) {
        try {
            if (lecteur == null) lecteur = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            if (f.getName().toLowerCase().endsWith(".pdf")) {
                String t = PdfMots.texte(ctx, f);
                if (t.replaceAll("[^A-Za-z0-9]", "").length() >= 40) return t;
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < 3; i++) {
                    Bitmap b = page(f, i);
                    if (b == null) break;
                    sb.append(Tasks.await(lecteur.process(InputImage.fromBitmap(b, 0))).getText()).append("\n\f\n");
                    b.recycle();
                }
                return sb.toString();
            }
            return Tasks.await(lecteur.process(InputImage.fromFilePath(ctx, Uri.fromFile(f)))).getText();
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

    /** Une page du PDF en image (environ 1700 pixels de large, fond blanc), null s'il n'y en a pas. */
    private static Bitmap page(File f, int n) {
        try (ParcelFileDescriptor pfd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
             PdfRenderer r = new PdfRenderer(pfd)) {
            if (n >= r.getPageCount()) return null;
            try (PdfRenderer.Page p = r.openPage(n)) {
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
