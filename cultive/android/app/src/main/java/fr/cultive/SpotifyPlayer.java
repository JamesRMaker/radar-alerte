package fr.cultive;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

import com.spotify.sdk.android.auth.AuthorizationClient;
import com.spotify.sdk.android.auth.AuthorizationRequest;
import com.spotify.sdk.android.auth.AuthorizationResponse;

import java.util.concurrent.atomic.AtomicBoolean;
import android.os.Handler;
import android.os.Looper;

import com.spotify.android.appremote.api.ConnectionParams;
import com.spotify.android.appremote.api.Connector;
import com.spotify.android.appremote.api.SpotifyAppRemote;

/**
 * Lance un morceau dans l'appli Spotify, en arrière-plan, sans quitter Cultive
 * (kit officiel « App Remote » de Spotify ; Spotify Premium nécessaire pour un morceau précis).
 */
final class SpotifyPlayer {
    private SpotifyPlayer() { }

    static final String CLIENT_ID = "3366822f67974d06bb70a5851aa9cc61";
    static final String REDIRECT = "cultive://callback";

    interface Result { void done(String status); }

    private static SpotifyAppRemote remote;
    private static final Handler main = new Handler(Looper.getMainLooper());

    static final int REQ_LOGIN = 9;

    /** Autorisation officielle (écran Spotify) : à faire une fois. */
    static void login(Activity a) {
        AuthorizationRequest.Builder b = new AuthorizationRequest.Builder(
            CLIENT_ID, AuthorizationResponse.Type.TOKEN, REDIRECT);
        b.setScopes(new String[]{"app-remote-control", "user-modify-playback-state", "user-read-playback-state"});
        b.setShowDialog(false);
        AuthorizationClient.openLoginActivity(a, REQ_LOGIN, b.build());
    }

    /** Réponse de l'écran d'autorisation : « ok » ou « error:… ». */
    static String loginResult(int resultCode, Intent data) {
        AuthorizationResponse r = AuthorizationClient.getResponse(resultCode, data);
        if (r == null) return "error:login sans réponse";
        switch (r.getType()) {
            case TOKEN: return "ok";
            case ERROR: return "error:login " + r.getError();
            default: return "error:login " + r.getType();
        }
    }

    private static void withRemote(Context c, boolean showAuth, Result onFail0, Runnable then0) {
        if (remote != null && remote.isConnected()) { then0.run(); return; }
        // Une seule réponse, et une erreur claire si Spotify ne répond pas du tout.
        AtomicBoolean answered = new AtomicBoolean(false);
        Result onFail = st -> { if (answered.compareAndSet(false, true)) onFail0.done(st); };
        Runnable then = () -> { if (answered.compareAndSet(false, true)) then0.run(); };
        main.postDelayed(() -> onFail.done("error:timeout (Spotify ne répond pas)"), 15000);
        ConnectionParams params = new ConnectionParams.Builder(CLIENT_ID)
            .setRedirectUri(REDIRECT)
            .showAuthView(showAuth)
            .build();
        SpotifyAppRemote.connect(c, params, new Connector.ConnectionListener() {
            @Override public void onConnected(SpotifyAppRemote r) {
                remote = r;
                then.run();
            }
            @Override public void onFailure(Throwable t) {
                remote = null;
                String name = t == null ? "" : t.getClass().getSimpleName();
                String msg = t == null || t.getMessage() == null ? "" : t.getMessage();
                onFail.done("error:" + name + " " + msg);
            }
        });
    }

    /** Se connecter (et demander l'autorisation la première fois). */
    static void connect(Context c, Result r) {
        main.post(() -> withRemote(c, true, r, () -> r.done("connected")));
    }

    static void play(Context c, String uri, Result r) {
        main.post(() -> withRemote(c, true, r, () -> {
            try {
                remote.getPlayerApi().play(uri)
                    .setResultCallback(x -> r.done("playing"))
                    .setErrorCallback(t -> r.done("error:" + (t == null ? "" : t.getMessage())));
            } catch (Exception e) {
                r.done("error:" + e.getMessage());
            }
        }));
    }

    static void pause(Context c, Result r) {
        main.post(() -> {
            if (remote == null || !remote.isConnected()) { r.done("paused"); return; }
            try {
                remote.getPlayerApi().pause()
                    .setResultCallback(x -> r.done("paused"))
                    .setErrorCallback(t -> r.done("error:" + (t == null ? "" : t.getMessage())));
            } catch (Exception e) {
                r.done("error:" + e.getMessage());
            }
        });
    }

    static void disconnect() {
        main.post(() -> {
            if (remote != null) {
                try { SpotifyAppRemote.disconnect(remote); } catch (Exception ignored) { }
                remote = null;
            }
        });
    }
}
