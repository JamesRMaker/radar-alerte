package fr.medical.esthetic;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.HashMap;

/**
 * Appli « ME Gestion » : l'interface est une page (dossier me/site) affichée en plein écran.
 * Ce fichier ne fait que le lien avec le téléphone : appareil photo, fichiers, lecture des
 * factures, partage, verrouillage. Les calculs sont faits dans la page.
 */
public class MainActivity extends Activity {

    private WebView impression;
    static final String HOST = "me.app";
    static final String HOME = "https://" + HOST + "/index.html";
    static final String AUTH = "fr.medical.esthetic.fichiers";

    static final int REQ_PHOTO = 1, REQ_DOC = 2, REQ_RELEVE = 3, REQ_SAUVER = 4, REQ_RESTAURER = 5,
        REQ_DEVERROUILLER = 6, REQ_MAIL = 7, REQ_TABLEUR = 8;

    private WebView web;
    private Store store;
    private File photoEnCours;
    private String sauvegardeEnAttente;     // données à écrire dans le fichier choisi
    private boolean enAttenteResultat = false;
    private boolean verrouille = false;
    private long misEnPause = 0;
    private Intent partageRecu;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Pas de capture d'écran de l'appli dans la liste des applis récentes (données sensibles)
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        store = new Store(this);

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(0xF5, 0xF6, 0xF8));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equalsIgnoreCase(request.getUrl().getHost());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (!HOST.equalsIgnoreCase(u.getHost())) {
                    return vide(403);  // rien ne sort sur internet
                }
                String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/+", "");
                if (path.isEmpty()) path = "index.html";
                if (path.contains("..")) return vide(404);
                try {
                    if (path.startsWith("doc/")) {
                        File f = store.doc(path.substring(4));
                        if (!f.exists()) return vide(404);
                        return new WebResourceResponse(mime(f.getName()), null, new FileInputStream(f));
                    }
                    InputStream in = getAssets().open(path);
                    return new WebResourceResponse(mime(path), "utf-8", in);
                } catch (Exception e) {
                    return vide(404);
                }
            }
        });
        partageRecu = getIntent();
        if (doitVerrouiller()) verrouiller();
        web.loadUrl(HOME);
    }

    private static WebResourceResponse vide(int code) {
        return new WebResourceResponse("text/plain", "utf-8", code, "Non",
            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js")) return "application/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".webp")) return "image/webp";
        if (l.endsWith(".pdf")) return "application/pdf";
        return "application/octet-stream";
    }

    void js(String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    void message(String m) {
        runOnUiThread(() -> Toast.makeText(this, m, Toast.LENGTH_LONG).show());
    }

    // ---------------------------------------------------------------- verrouillage

    private boolean doitVerrouiller() {
        if (!store.verrouActif()) return false;
        KeyguardManager km = getSystemService(KeyguardManager.class);
        return km != null && km.isDeviceSecure();
    }

    private void verrouiller() {
        KeyguardManager km = getSystemService(KeyguardManager.class);
        Intent i = km == null ? null : km.createConfirmDeviceCredentialIntent(
            "ME Gestion", "Déverrouillez pour voir les comptes de la société");
        if (i == null) return;
        verrouille = true;
        web.setVisibility(View.INVISIBLE);
        enAttenteResultat = true;
        startActivityForResult(i, REQ_DEVERROUILLER);
    }

    @Override
    protected void onPause() {
        super.onPause();
        misEnPause = SystemClock.elapsedRealtime();
    }

    @Override
    protected void onResume() {
        super.onResume();
        boolean absentLongtemps = misEnPause > 0 && SystemClock.elapsedRealtime() - misEnPause > 120_000;
        if (!verrouille && !enAttenteResultat && absentLongtemps && doitVerrouiller()) verrouiller();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        partageRecu = intent;
        js("window.App && App.pret && App.pret()");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.App && App.retour ? App.retour() : false", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    // ---------------------------------------------------------------- retours des autres applis

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        enAttenteResultat = false;
        misEnPause = 0;
        if (requestCode == REQ_DEVERROUILLER) {
            if (resultCode == RESULT_OK) {
                verrouille = false;
                web.setVisibility(View.VISIBLE);
            } else {
                finish();
            }
            return;
        }
        if (requestCode == REQ_MAIL) {
            // La messagerie ne dit pas toujours si le mail est parti : la page demande confirmation.
            js("App.retourMail && App.retourMail()");
            return;
        }
        if (resultCode != RESULT_OK) {
            if (requestCode == REQ_PHOTO && photoEnCours != null) photoEnCours.delete();
            js("App.annule && App.annule()");
            return;
        }
        Uri uri = data == null ? null : data.getData();
        switch (requestCode) {
            case REQ_PHOTO:
                if (photoEnCours != null && photoEnCours.length() > 0) {
                    nouveauDocument(photoEnCours, "Photo du " + Store.aujourdhui());
                }
                break;
            case REQ_DOC:
                if (data != null && data.getClipData() != null) {
                    ClipData c = data.getClipData();
                    for (int i = 0; i < c.getItemCount(); i++) importerDocument(c.getItemAt(i).getUri());
                } else if (uri != null) {
                    importerDocument(uri);
                }
                break;
            case REQ_RELEVE: {
                java.util.List<Uri> uris = new java.util.ArrayList<>();
                if (data != null && data.getClipData() != null) {
                    ClipData c = data.getClipData();
                    for (int i = 0; i < c.getItemCount(); i++) uris.add(c.getItemAt(i).getUri());
                } else if (uri != null) uris.add(uri);
                if (uris.isEmpty()) break;
                importerReleves(uris);
                break;
            }
            case REQ_SAUVER:
                if (uri != null && sauvegardeEnAttente != null) {
                    String json = sauvegardeEnAttente;
                    sauvegardeEnAttente = null;
                    new Thread(() -> {
                        try {
                            store.sauvegarderVers(uri, json);
                            message("Sauvegarde enregistrée");
                        } catch (Exception e) {
                            message("Sauvegarde impossible : " + e.getMessage());
                        }
                    }).start();
                }
                break;
            case REQ_TABLEUR:
                if (uri != null) new Thread(() -> importerTableur(uri, store.nomDe(uri))).start();
                break;
            case REQ_RESTAURER:
                if (uri != null) {
                    new Thread(() -> {
                        try {
                            String json = store.restaurerDepuis(uri);
                            js("App.onRestaure(" + JSONObject.quote(json) + ")");
                        } catch (Exception e) {
                            message("Restauration impossible : " + e.getMessage());
                        }
                    }).start();
                }
                break;
        }
    }

    /** Relevés bancaires (PDF, images d'un même relevé, CSV…) : lus puis envoyés à la page. */
    private void importerReleves(java.util.List<Uri> uris) {
        js("App.lecture && App.lecture(true, 'Lecture du relevé…')");
        new Thread(() -> {
                JSONArray liste = new JSONArray();
                // Les images choisies ensemble sont lues comme les pages d'un même relevé
                JSONArray motsImages = new JSONArray();
                StringBuilder nomsImages = new StringBuilder();
                int pages = 0;
                for (Uri u : uris) {
                    String nom = store.nomDe(u);
                    String type = getContentResolver().getType(u);
                    try {
                        JSONObject o = new JSONObject();
                        o.put("nom", nom);
                        File f = store.copierCache(u);
                        if (Store.estPdf(f)) o.put("pdf", PdfMots.extraire(this, f));
                        else if ((type != null && type.startsWith("image/")) || Store.estImage(f)) {
                            Ocr.motsImage(this, f, ++pages, motsImages);
                            if (nomsImages.length() > 0) nomsImages.append(", ");
                            nomsImages.append(nom);
                            f.delete();
                            continue;
                        }
                        else o.put("texte", store.lireTexte(Uri.fromFile(f)));
                        f.delete();
                        liste.put(o);
                    } catch (Throwable e) {
                        try {
                            JSONObject o = new JSONObject();
                            o.put("nom", nom);
                            o.put("erreur", String.valueOf(e.getMessage()));
                            liste.put(o);
                        } catch (Exception ignored) { }
                    }
                }
                if (pages > 0) {
                    try {
                        JSONObject o = new JSONObject();
                        o.put("nom", nomsImages.toString());
                        o.put("pdf", motsImages.toString());
                        o.put("image", true);
                        liste.put(o);
                    } catch (Exception ignored) { }
                }
                    js("App.onReleves(" + liste + ")");
        }).start();
    }

    /**
     * Un PDF reçu est-il un relevé de compte plutôt qu'une facture ? Nom du fichier (« Releve », « extrait de compte »)
     * ou texte avec un solde (créditeur, débiteur, ancien, nouveau…) et des colonnes Débit / Crédit.
     */
    static boolean estReleve(String nom, String texte) {
        String n = java.text.Normalizer.normalize(nom == null ? "" : nom, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toUpperCase();
        if (n.matches(".*(RELEVE|EXTRAIT DE COMPTE|EXTRAIT_DE_COMPTE|STATEMENT).*")) return true;
        String t = java.text.Normalizer.normalize(texte == null ? "" : texte, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toUpperCase();
        if (t.length() > 60000) t = t.substring(0, 60000);
        boolean solde = t.matches("(?s).*SOLDE (CREDITEUR|DEBITEUR|AU |PRECEDENT|ANCIEN|NOUVEAU|INITIAL|FINAL|EN EUROS).*") || t.matches("(?s).*(ANCIEN|NOUVEAU) SOLDE.*");
        boolean colonnes = t.contains("DEBIT") && t.contains("CREDIT");
        boolean releve = t.matches("(?s).*(RELEVE|EXTRAIT) (DE|DES|D)? ?(COMPTE|OPERATIONS|INFORMATIONS BANCAIRES).*") || t.contains("RELEVE ET INFORMATIONS BANCAIRES") || t.matches("(?s).*\\bIBAN\\b.*");
        return solde && colonnes && releve;
    }

    private void importerDocument(Uri uri) {
        new Thread(() -> {
            try {
                String nom = store.nomDe(uri);
                if (Tableur.estTableur(nom)) { importerTableur(uri, nom); return; }
                if (nom.toLowerCase().endsWith(".csv")) { java.util.List<Uri> l = new java.util.ArrayList<>(); l.add(uri); importerReleves(l); return; }
                if (nom.toLowerCase().endsWith(".pdf")) {
                    File essai = store.copierCache(uri);
                    String txt = Store.estPdf(essai) ? PdfMots.texte(this, essai) : "";
                    essai.delete();
                    if (estReleve(nom, txt)) { java.util.List<Uri> l = new java.util.ArrayList<>(); l.add(uri); importerReleves(l); return; }
                }
                if (nom.toLowerCase().endsWith(".zip") || store.estZip(uri)) { importerZip(uri, nom); return; }
                File f = store.copierDocument(uri, nom);
                nouveauDocument(f, nom);
            } catch (Exception e) {
                message("Impossible d'importer ce fichier : " + e.getMessage());
            }
        }).start();
    }

    /**
     * Fichier ZIP (par exemple les factures téléchargées depuis Dext) : chaque PDF ou image devient une facture,
     * lue l'une après l'autre ; la page reçoit tout le lot puis un résumé.
     */
    private void importerZip(Uri uri, String nomZip) {
        js("App.lecture && App.lecture(true, 'Lecture des factures du ZIP…')");
        int n = 0;
        try {
            java.util.List<File[]> fichiers = store.extraireZip(uri);
            for (File[] fn : fichiers) {
                File f = fn[0];
                String texte = Ocr.lireBloquant(this, f);
                JSONObject o = new JSONObject();
                o.put("file", f.getName());
                o.put("name", fn[1].getName());
                o.put("mime", mime(f.getName()));
                o.put("text", texte == null ? "" : texte);
                ajouterMotsComptes(o, f, texte);
                o.put("lot", true);
                o.put("zip", nomZip);
                js("App.onDocument(" + o + ")");
                n++;
                js("App.lecture && App.lecture(true, 'Lecture des factures du ZIP… " + n + " / " + fichiers.size() + "')");
            }
        } catch (Exception e) {
            message("ZIP illisible : " + e.getMessage());
        }
        js("App.finLot && App.finLot(" + n + ", " + JSONObject.quote(nomZip) + ")");
    }

    /** Export Excel (.xlsx) ou CSV des factures patients (logiciel AMESLA) : les lignes vont à la page. */
    private void importerTableur(Uri uri, String nom) {
        js("App.lecture && App.lecture(true, 'Lecture des factures patients…')");
        try {
            JSONObject o = new JSONObject();
            o.put("nom", nom);
            if (nom.toLowerCase().endsWith(".csv")) o.put("texte", store.lireTexte(uri));
            else try (InputStream in = getContentResolver().openInputStream(uri)) { o.put("lignes", Tableur.lire(in)); }
            js("App.onTableur(" + o + ")");
        } catch (Throwable e) {
            js("App.lecture && App.lecture(false)");
            message("Tableau illisible : " + e.getMessage());
        }
    }

    /** Le fichier est rangé : on lit le texte de la facture puis on prévient la page. */
    private void nouveauDocument(File f, String nom) {
        js("App.lecture && App.lecture(true)");
        Ocr.lire(this, f, texte -> {
            try {
                JSONObject o = new JSONObject();
                o.put("file", f.getName());
                o.put("name", nom);
                o.put("mime", mime(f.getName()));
                o.put("text", texte == null ? "" : texte);
                ajouterMotsComptes(o, f, texte);
                js("App.onDocument(" + o + ")");
            } catch (Exception ignored) { }
        });
    }

    /**
     * Comptes annuels (plaquette ou liasse de l'expert-comptable) : on joint les mots avec leur position,
     * pour que la page retrouve les colonnes N et N-1 du compte de résultat.
     */
    private void ajouterMotsComptes(JSONObject o, File f, String texte) {
        try {
            if (texte == null || !f.getName().toLowerCase().endsWith(".pdf")) return;
            String u = java.text.Normalizer.normalize(texte, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toUpperCase();
            if (!(u.contains("COMPTE DE RESULTAT") && u.contains("CHIFFRE D"))) return;
            o.put("mots", new JSONArray(PdfMots.extraire(this, f)));
        } catch (Throwable ignored) { }
    }

    private Uri uriPartage(File f) {
        return FileProvider.getUriForFile(this, AUTH, f);
    }

    private void partager(File f, String type, String titre) {
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType(type);
        i.putExtra(Intent.EXTRA_STREAM, uriPartage(f));
        i.putExtra(Intent.EXTRA_SUBJECT, titre);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(i, titre));
    }

    // ---------------------------------------------------------------- pont avec la page

    class Bridge {
        @JavascriptInterface
        public String charger() {
            return store.charger();
        }

        @JavascriptInterface
        public boolean enregistrer(String json) {
            return store.enregistrer(json);
        }

        @JavascriptInterface
        public void verrou(boolean actif) {
            store.setVerrou(actif);
        }

        @JavascriptInterface
        public boolean verrouPossible() {
            KeyguardManager km = getSystemService(KeyguardManager.class);
            return km != null && km.isDeviceSecure();
        }

        /** Document reçu par « Partager » depuis une autre appli (au lancement). */
        @JavascriptInterface
        public void partageEntrant() {
            Intent in = partageRecu;
            partageRecu = null;
            if (in == null) return;
            if (Intent.ACTION_SEND_MULTIPLE.equals(in.getAction())) {
                java.util.ArrayList<Uri> l = in.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (l != null) for (Uri x : l) importerDocument(x);
                return;
            }
            if (!Intent.ACTION_SEND.equals(in.getAction())) return;
            Uri u = in.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) importerDocument(u);
        }

        @JavascriptInterface
        public void photo() {
            runOnUiThread(() -> {
                try {
                    photoEnCours = store.nouveauFichierDoc("jpg");
                    Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    i.putExtra(MediaStore.EXTRA_OUTPUT, uriPartage(photoEnCours));
                    i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    enAttenteResultat = true;
                    startActivityForResult(i, REQ_PHOTO);
                } catch (Exception e) {
                    enAttenteResultat = false;
                    message("Appareil photo indisponible : " + e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void choisirDocument() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/pdf", "application/zip", "application/x-zip-compressed"});
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                enAttenteResultat = true;
                startActivityForResult(i, REQ_DOC);
            });
        }

        @JavascriptInterface
        public void choisirTableur() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                enAttenteResultat = true;
                startActivityForResult(i, REQ_TABLEUR);
            });
        }

        /** Relevé de redevances (page HTML) : impression ou « Enregistrer au format PDF » d'Android. */
        @JavascriptInterface
        public void imprimer(String html, String titre) {
            runOnUiThread(() -> {
                WebView w = new WebView(MainActivity.this);
                impression = w;   // garder une référence le temps de l'impression
                w.setWebViewClient(new WebViewClient() {
                    @Override public void onPageFinished(WebView v, String url) {
                        android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                        pm.print(titre, v.createPrintDocumentAdapter(titre), new android.print.PrintAttributes.Builder()
                            .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
                    }
                });
                w.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            });
        }

        @JavascriptInterface
        public void choisirReleve() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);   // plusieurs relevés PDF d'un coup
                enAttenteResultat = true;
                startActivityForResult(i, REQ_RELEVE);
            });
        }

        @JavascriptInterface
        public void ouvrirDocument(String fichier) {
            runOnUiThread(() -> {
                try {
                    File f = store.doc(fichier);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uriPartage(f), mime(f.getName()));
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(i);
                } catch (Exception e) {
                    message("Aucune appli pour ouvrir ce document");
                }
            });
        }

        @JavascriptInterface
        public void partagerDocument(String fichier) {
            runOnUiThread(() -> {
                try {
                    File f = store.doc(fichier);
                    partager(f, mime(f.getName()), f.getName());
                } catch (Exception e) {
                    message("Partage impossible");
                }
            });
        }

        @JavascriptInterface
        public void supprimerDocument(String fichier) {
            store.doc(fichier).delete();
        }

        @JavascriptInterface
        public void relireDocument(String fichier) {
            File f = store.doc(fichier);
            Ocr.lire(MainActivity.this, f, texte ->
                js("App.onRelu(" + JSONObject.quote(fichier) + "," + JSONObject.quote(texte == null ? "" : texte) + ")"));
        }

        /** Relit plusieurs documents d'un coup (factures PDF lues avant la lecture de toutes les pages). */
        @JavascriptInterface
        public void relireTout(String fichiersJson) {
            new Thread(() -> {
                JSONArray out = new JSONArray();
                try {
                    JSONArray a = new JSONArray(fichiersJson);
                    for (int i = 0; i < a.length(); i++) {
                        String nom = a.getString(i);
                        File f = store.doc(nom);
                        if (!f.exists()) continue;
                        JSONObject o = new JSONObject();
                        o.put("file", nom);
                        String t = Ocr.lireBloquant(MainActivity.this, f);
                        o.put("text", t);
                        ajouterMotsComptes(o, f, t);
                        out.put(o);
                        final int n = i + 1, total = a.length();
                        js("App.lecture(true,'Lecture des factures : " + n + " / " + total + "')");
                    }
                } catch (Exception ignored) { }
                js("App.onReluTous(" + out + ")");
            }).start();
        }

        /** Dossier pour l'expert-comptable : un tableau CSV + les justificatifs, en un seul zip. */
        @JavascriptInterface
        public void exporterComptable(String nomZip, String csv, String fichiersJson) {
            new Thread(() -> {
                try {
                    JSONArray a = new JSONArray(fichiersJson);
                    File zip = store.zipComptable(nomZip, csv, a);
                    runOnUiThread(() -> partager(zip, "application/zip", nomZip));
                } catch (Exception e) {
                    message("Export impossible : " + e.getMessage());
                }
            }).start();
        }

        @JavascriptInterface
        public void sauvegarder(String nom, String json) {
            runOnUiThread(() -> {
                sauvegardeEnAttente = json;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/zip");
                i.putExtra(Intent.EXTRA_TITLE, nom);
                enAttenteResultat = true;
                startActivityForResult(i, REQ_SAUVER);
            });
        }

        @JavascriptInterface
        public void restaurer() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                enAttenteResultat = true;
                startActivityForResult(i, REQ_RESTAURER);
            });
        }

        /** Prépare un e-mail avec une facture en pièce jointe (l'utilisateur appuie lui-même sur Envoyer). */
        @JavascriptInterface
        public void envoyerMail(String adresse, String sujet, String corps, String fichier, String nomJoint) {
            runOnUiThread(() -> {
                try {
                    File f = store.copiePourPartage(fichier, nomJoint);
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime(f.getName()));
                    i.putExtra(Intent.EXTRA_EMAIL, new String[]{adresse});
                    i.putExtra(Intent.EXTRA_SUBJECT, sujet);
                    i.putExtra(Intent.EXTRA_TEXT, corps);
                    i.putExtra(Intent.EXTRA_STREAM, uriPartage(f));
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    enAttenteResultat = true;
                    startActivityForResult(i, REQ_MAIL);
                } catch (Exception e) {
                    enAttenteResultat = false;
                    message("Aucune messagerie trouvée : " + e.getMessage());
                    js("App.retourMail && App.retourMail(true)");
                }
            });
        }

        @JavascriptInterface
        public void toast(String m) {
            message(m);
        }
    }
}
