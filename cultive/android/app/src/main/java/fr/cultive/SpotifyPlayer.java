package fr.cultive;

import android.content.Context;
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

    private static void withRemote(Context c, boolean showAuth, Result onFail, Runnable then) {
        if (remote != null && remote.isConnected()) { then.run(); return; }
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
