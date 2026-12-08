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

import java.io.File;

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
