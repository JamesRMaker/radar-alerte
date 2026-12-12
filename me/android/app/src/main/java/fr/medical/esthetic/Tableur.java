package fr.medical.esthetic;

import android.util.Xml;

import org.json.JSONArray;
import org.xmlpull.v1.XmlPullParser;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Lecture d'un tableau Excel (.xlsx) sans bibliothèque : le fichier est un ZIP de XML.
 * On lit la première feuille et on rend ses lignes (tableau de textes), la première étant l'en-tête.
 * Sert à importer l'export « Facturations détaillées » du logiciel AMESLA.
 */
final class Tableur {
    private Tableur() { }

    static boolean estTableur(String nom) {
        String n = nom == null ? "" : nom.toLowerCase();
        return n.endsWith(".xlsx") || n.endsWith(".csv");
    }

    /** Lignes du tableau en JSON : [["N°","Date factures",…],["F/02115","13/06/2026",…],…] */
    static JSONArray lire(InputStream in) throws Exception {
        byte[] partages = null, feuille = null;
        String nomFeuille = null;
        try (ZipInputStream z = new ZipInputStream(in)) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                String n = e.getName();
                if (n.equals("xl/sharedStrings.xml")) partages = tout(z);
                else if (n.startsWith("xl/worksheets/sheet") && n.endsWith(".xml")
                        && (nomFeuille == null || n.compareTo(nomFeuille) < 0)) { feuille = tout(z); nomFeuille = n; }
            }
        }
        if (feuille == null) throw new Exception("aucune feuille dans ce fichier Excel");
        List<String> textes = partages == null ? new ArrayList<>() : textesPartages(partages);
        return lignes(feuille, textes);
    }

    private static byte[] tout(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        return o.toByteArray();
    }

    private static XmlPullParser parseur(byte[] xml) throws Exception {
        XmlPullParser p = Xml.newPullParser();
        p.setInput(new ByteArrayInputStream(xml), StandardCharsets.UTF_8.name());
        return p;
    }

    private static List<String> textesPartages(byte[] xml) throws Exception {
        List<String> l = new ArrayList<>();
        XmlPullParser p = parseur(xml);
        StringBuilder cur = null;
        boolean dansT = false;
        for (int ev = p.getEventType(); ev != XmlPullParser.END_DOCUMENT; ev = p.next()) {
            if (ev == XmlPullParser.START_TAG) {
                if ("si".equals(p.getName())) cur = new StringBuilder();
                else if ("t".equals(p.getName())) dansT = true;
                else if ("rPh".equals(p.getName())) dansT = false;
            } else if (ev == XmlPullParser.TEXT && dansT && cur != null) {
                cur.append(p.getText());
            } else if (ev == XmlPullParser.END_TAG) {
                if ("t".equals(p.getName())) dansT = false;
                else if ("si".equals(p.getName()) && cur != null) { l.add(cur.toString()); cur = null; }
            }
        }
        return l;
    }

    /** Colonne « AB12 » → 27 */
    private static int colonne(String ref) {
        int c = 0;
        for (int i = 0; i < ref.length(); i++) {
            char ch = ref.charAt(i);
            if (ch < 'A' || ch > 'Z') break;
            c = c * 26 + (ch - 'A' + 1);
        }
        return c - 1;
    }

    private static JSONArray lignes(byte[] xml, List<String> partages) throws Exception {
        JSONArray rows = new JSONArray();
        XmlPullParser p = parseur(xml);
        List<String> ligne = null;
        String type = null;
        int col = -1;
        StringBuilder val = null;
        boolean texte = false;
        for (int ev = p.getEventType(); ev != XmlPullParser.END_DOCUMENT; ev = p.next()) {
            if (ev == XmlPullParser.START_TAG) {
                String n = p.getName();
                if ("row".equals(n)) ligne = new ArrayList<>();
                else if ("c".equals(n) && ligne != null) {
                    String r = p.getAttributeValue(null, "r");
                    col = r == null ? ligne.size() : colonne(r);
                    type = p.getAttributeValue(null, "t");
                    val = new StringBuilder();
                } else if (("v".equals(n) || "t".equals(n)) && val != null) texte = true;
            } else if (ev == XmlPullParser.TEXT && texte && val != null) {
                val.append(p.getText());
            } else if (ev == XmlPullParser.END_TAG) {
                String n = p.getName();
                if ("v".equals(n) || "t".equals(n)) texte = false;
                else if ("c".equals(n) && ligne != null && val != null) {
                    String v = val.toString();
                    if ("s".equals(type)) {
                        try { v = partages.get(Integer.parseInt(v.trim())); } catch (Exception ignored) { }
                    }
                    while (ligne.size() < col) ligne.add("");
                    if (col >= 0 && col < ligne.size()) ligne.set(col, v); else ligne.add(v);
                    val = null;
                } else if ("row".equals(n) && ligne != null) {
                    rows.put(new JSONArray(ligne));
                    ligne = null;
                }
            }
        }
        return rows;
    }
}
