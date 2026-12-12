package fr.medical.esthetic;

import android.content.Context;

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.PDPage;
import com.tom_roush.pdfbox.text.PDFTextStripper;
import com.tom_roush.pdfbox.text.TextPosition;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.util.List;

/**
 * Extrait les mots d'un relevé bancaire PDF avec leur position sur la page.
 * La page (logic.js) s'en sert pour retrouver les colonnes Date / Libellé / Débit / Crédit.
 */
class PdfMots {
    private static boolean pret = false;

    /**
     * Texte de toutes les pages d'un PDF (factures sur plusieurs pages : le total est souvent à la fin).
     * Les pages sont séparées par un saut de page. Vide si le PDF est un scan sans texte.
     */
    static String texte(Context ctx, File f) {
        try {
            if (!pret) { PDFBoxResourceLoader.init(ctx.getApplicationContext()); pret = true; }
            try (PDDocument doc = PDDocument.load(f)) {
                doc.setAllSecurityToBeRemoved(true);
                PDFTextStripper s = new PDFTextStripper();
                s.setSortByPosition(true);
                s.setStartPage(1);
                s.setEndPage(Math.min(doc.getNumberOfPages(), 15));
                s.setPageEnd("\n\f\n");
                return s.getText(doc);
            }
        } catch (Throwable e) {
            return "";
        }
    }

    static String extraire(Context ctx, File f) throws Exception {
        if (!pret) { PDFBoxResourceLoader.init(ctx.getApplicationContext()); pret = true; }
        JSONArray out = new JSONArray();
        try (PDDocument doc = PDDocument.load(f)) {
            doc.setAllSecurityToBeRemoved(true);
            Lecteur l = new Lecteur(out);
            l.setSortByPosition(true);
            l.getText(doc);
        }
        return out.toString();
    }

    private static class Lecteur extends PDFTextStripper {
        private final JSONArray out;
        private int page = 0;
        private final StringBuilder mot = new StringBuilder();
        private float x, x2, y;

        Lecteur(JSONArray o) throws IOException {
            super();
            out = o;
        }

        @Override
        protected void startPage(PDPage p) throws IOException {
            fin();
            page++;
            super.startPage(p);
        }

        @Override
        protected void writeString(String text, List<TextPosition> positions) throws IOException {
            for (TextPosition tp : positions) {
                String u = tp.getUnicode();
                float px = tp.getXDirAdj(), w = tp.getWidthDirAdj(), py = tp.getYDirAdj();
                if (u == null || u.trim().isEmpty()) { fin(); continue; }
                // un écart horizontal ou un changement de ligne sépare deux mots
                if (mot.length() > 0 && (px - x2 > Math.max(w, 1f) * 0.5f || Math.abs(py - y) > 2f)) fin();
                if (mot.length() == 0) { x = px; y = py; }
                mot.append(u);
                x2 = px + w;
            }
            fin();
        }

        private void fin() {
            if (mot.length() == 0) return;
            try {
                JSONObject o = new JSONObject();
                o.put("p", page);
                o.put("x", Math.round(x * 10) / 10.0);
                o.put("x2", Math.round(x2 * 10) / 10.0);
                o.put("y", Math.round(y * 10) / 10.0);
                o.put("t", mot.toString());
                out.put(o);
            } catch (Exception ignored) { }
            mot.setLength(0);
        }
    }
}
