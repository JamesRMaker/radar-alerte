package fr.cmep.gestion;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import org.json.JSONArray;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Rangement des données : tout est dans la mémoire privée de l'appli, sur le téléphone. */
class Store {
    private final Context ctx;
    private final File dir, docs, data;
    private final SharedPreferences prefs;

    Store(Context c) {
        ctx = c.getApplicationContext();
        dir = new File(ctx.getFilesDir(), "cmep");
        docs = new File(dir, "docs");
        docs.mkdirs();
        data = new File(dir, "donnees.json");
        prefs = ctx.getSharedPreferences("cmep", Context.MODE_PRIVATE);
    }

    static String aujourdhui() {
        return new SimpleDateFormat("dd/MM/yyyy", Locale.FRANCE).format(new Date());
    }

    boolean verrouActif() { return prefs.getBoolean("verrou", true); }
    void setVerrou(boolean v) { prefs.edit().putBoolean("verrou", v).apply(); }

    File doc(String nom) {
        return new File(docs, new File(nom).getName());   // jamais en dehors du dossier
    }

    File nouveauFichierDoc(String ext) {
        return new File(docs, UUID.randomUUID().toString().substring(0, 12) + "." + ext);
    }

    synchronized String charger() {
        try {
            if (!data.exists()) return "";
            return new String(lire(new FileInputStream(data)), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    /** Écrit d'abord dans un fichier temporaire : un arrêt brutal ne peut pas abîmer les données. */
    synchronized boolean enregistrer(String json) {
        try {
            File tmp = new File(dir, "donnees.tmp");
            try (OutputStream o = new FileOutputStream(tmp)) {
                o.write(json.getBytes(StandardCharsets.UTF_8));
                ((FileOutputStream) o).getFD().sync();
            }
            if (data.exists()) {
                File bak = new File(dir, "donnees.bak");
                bak.delete();
                data.renameTo(bak);
            }
            return tmp.renameTo(data);
        } catch (Exception e) {
            return false;
        }
    }

    String nomDe(Uri u) {
        try (Cursor c = ctx.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) { }
        String p = u.getLastPathSegment();
        return p == null ? "document" : p;
    }

    File copierDocument(Uri u, String nom) throws Exception {
        String ext = "jpg";
        String type = ctx.getContentResolver().getType(u);
        String l = nom.toLowerCase(Locale.ROOT);
        if ((type != null && type.contains("pdf")) || l.endsWith(".pdf")) ext = "pdf";
        else if (l.endsWith(".png") || (type != null && type.contains("png"))) ext = "png";
        else if (l.endsWith(".webp") || (type != null && type.contains("webp"))) ext = "webp";
        File f = nouveauFichierDoc(ext);
        try (InputStream in = ctx.getContentResolver().openInputStream(u);
             OutputStream o = new FileOutputStream(f)) {
            copier(in, o);
        }
        return f;
    }

    File copierCache(Uri u) throws Exception {
        File f = new File(ctx.getCacheDir(), "releve-" + UUID.randomUUID());
        try (InputStream in = ctx.getContentResolver().openInputStream(u);
             OutputStream o = new FileOutputStream(f)) {
            copier(in, o);
        }
        return f;
    }

    /** Copie d'un justificatif avec un nom lisible, pour l'envoyer en pièce jointe. */
    File copiePourPartage(String fichier, String nom) throws Exception {
        File dossier = new File(ctx.getCacheDir(), "partage");
        dossier.mkdirs();
        File src = doc(fichier);
        String ext = src.getName().contains(".") ? src.getName().substring(src.getName().lastIndexOf('.')) : "";
        String propre = nom.replaceAll("[^A-Za-z0-9 ._-]", "_");
        if (!propre.toLowerCase().endsWith(ext.toLowerCase())) propre += ext;
        File f = new File(dossier, propre);
        try (InputStream in = new FileInputStream(src); OutputStream o = new FileOutputStream(f)) { copier(in, o); }
        return f;
    }

    boolean estZip(Uri u) {
        try (InputStream in = ctx.getContentResolver().openInputStream(u)) {
            byte[] b = new byte[4];
            return in.read(b) == 4 && b[0] == 'P' && b[1] == 'K' && b[2] == 3 && b[3] == 4;
        } catch (Exception e) {
            return false;
        }
    }

    /** Range chaque PDF / image du ZIP comme document. Renvoie [fichier rangé, nom d'origine]. */
    java.util.List<File[]> extraireZip(Uri u) throws Exception {
        java.util.List<File[]> out = new java.util.ArrayList<>();
        try (InputStream in = ctx.getContentResolver().openInputStream(u);
             ZipInputStream z = new ZipInputStream(in)) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                if (e.isDirectory()) continue;
                String nom = new File(e.getName()).getName();
                String l = nom.toLowerCase(Locale.ROOT);
                if (nom.startsWith(".") || nom.startsWith("__")) continue;
                String ext = l.endsWith(".pdf") ? "pdf" : (l.endsWith(".jpg") || l.endsWith(".jpeg")) ? "jpg"
                    : l.endsWith(".png") ? "png" : l.endsWith(".webp") ? "webp" : null;
                if (ext == null) continue;
                File f = nouveauFichierDoc(ext);
                try (OutputStream o = new FileOutputStream(f)) { copier(z, o); }
                out.add(new File[]{f, new File(nom)});
            }
        }
        return out;
    }

    static boolean estPdf(File f) {
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[1024];
            int n = in.read(b);
            return n > 4 && new String(b, 0, n, StandardCharsets.ISO_8859_1).contains("%PDF");
        } catch (Exception e) {
            return false;
        }
    }

    static boolean estImage(File f) {
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[12];
            int n = in.read(b);
            if (n < 4) return false;
            if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8) return true;                 // JPEG
            if ((b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return true;  // PNG
            return n >= 12 && b[0] == 'R' && b[1] == 'I' && b[8] == 'W' && b[9] == 'E';       // WEBP
        } catch (Exception e) {
            return false;
        }
    }

    /** Relevé bancaire : on essaie l'UTF-8, sinon l'encodage Windows des vieux exports. */
    String lireTexte(Uri u) throws Exception {
        byte[] b;
        try (InputStream in = ctx.getContentResolver().openInputStream(u)) {
            b = lire(in);
        }
        try {
            return StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(b)).toString().replace("﻿", "");
        } catch (CharacterCodingException e) {
            return new String(b, Charset.forName("windows-1252"));
        }
    }

    File zipComptable(String nomZip, String csv, JSONArray fichiers) throws Exception {
        File dossier = new File(ctx.getCacheDir(), "partage");
        dossier.mkdirs();
        for (File old : dossier.listFiles()) old.delete();
        File zip = new File(dossier, nomZip.replaceAll("[^A-Za-z0-9 ._-]", "_"));
        try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(zip))) {
            z.putNextEntry(new ZipEntry("operations.csv"));
            // Le BOM permet à Excel de bien afficher les accents
            z.write(new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF});
            z.write(csv.getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
            Set<String> vus = new HashSet<>();
            for (int i = 0; i < fichiers.length(); i++) {
                String src = fichiers.getJSONObject(i).getString("file");
                String nom = fichiers.getJSONObject(i).getString("name").replaceAll("[^A-Za-z0-9 ._-]", "_");
                File f = doc(src);
                if (!f.exists() || !vus.add(nom)) continue;
                z.putNextEntry(new ZipEntry("justificatifs/" + nom));
                try (InputStream in = new FileInputStream(f)) { copier(in, z); }
                z.closeEntry();
            }
        }
        return zip;
    }

    void sauvegarderVers(Uri u, String json) throws Exception {
        try (OutputStream out = ctx.getContentResolver().openOutputStream(u, "wt");
             ZipOutputStream z = new ZipOutputStream(out)) {
            z.putNextEntry(new ZipEntry("donnees.json"));
            z.write(json.getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
            File[] liste = docs.listFiles();
            if (liste != null) for (File f : liste) {
                z.putNextEntry(new ZipEntry("docs/" + f.getName()));
                try (InputStream in = new FileInputStream(f)) { copier(in, z); }
                z.closeEntry();
            }
        }
    }

    /** Remet les justificatifs en place et renvoie les données (la page les enregistre). */
    String restaurerDepuis(Uri u) throws Exception {
        String json = null;
        try (InputStream in = ctx.getContentResolver().openInputStream(u);
             ZipInputStream z = new ZipInputStream(in)) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                String n = e.getName();
                if (n.equals("donnees.json")) {
                    json = new String(lire(z), StandardCharsets.UTF_8);
                } else if (n.startsWith("docs/") && !e.isDirectory()) {
                    File f = doc(n.substring(5));
                    try (OutputStream o = new FileOutputStream(f)) { copier(z, o); }
                }
            }
        }
        if (json == null) throw new Exception("ce n'est pas une sauvegarde CMEP Gestion");
        return json;
    }

    static byte[] lire(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        copier(in, b);
        return b.toByteArray();
    }

    static void copier(InputStream in, OutputStream o) throws Exception {
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
    }
}
