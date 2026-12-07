package fr.cultive;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.MediaPlayer;

import java.util.Random;

/**
 * Ambiances sonores fabriquées en direct (aucun fichier son) : pluie, vagues, feu de bois,
 * forêt, bruit brun. Elles continuent quand tu passes sur Claude ou Chrome.
 */
final class Sound {
    private Sound() { }

    private static final int RATE = 44100;
    private static Thread thread;
    private static volatile boolean running = false;
    private static volatile String kind = "";
    private static volatile float volume = 0.6f;
    private static volatile int gen = 0;
    private static Context app;
    private static MediaPlayer player;

    /** Sons enregistrés (fichiers dans l'appli), joués en boucle. */
    static boolean isFile(String k) { return "video".equals(k); }

    static void init(Context c) { if (app == null) app = c.getApplicationContext(); }

    private static void startFile(String k) {
        if (player != null) return;
        try {
            AssetFileDescriptor fd = app.getAssets().openFd("sons/" + k + ".ogg");
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            mp.setLooping(true);
            mp.setVolume(volume, volume);
            mp.prepare();
            mp.start();
            player = mp;
        } catch (Exception e) {
            player = null;
        }
    }

    private static void stopFile() {
        if (player == null) return;
        try { player.stop(); } catch (Exception ignored) { }
        try { player.release(); } catch (Exception ignored) { }
        player = null;
    }

    static synchronized void play(String k, float vol) {
        volume = Math.max(0f, Math.min(1f, vol));
        if (k == null || k.isEmpty() || "aucun".equals(k)) { stop(); return; }
        if (isFile(k)) {
            running = false;
            gen++;
            kind = k;
            startFile(k);
            if (player != null) player.setVolume(volume, volume);
            return;
        }
        stopFile();
        kind = k;
        if (running) return;
        running = true;
        final int my = ++gen;
        thread = new Thread(() -> loop(my), "cultive-son");
        thread.setPriority(Thread.MAX_PRIORITY);
        thread.start();
    }

    static synchronized void setVolume(float v) {
        volume = Math.max(0f, Math.min(1f, v));
        if (player != null) player.setVolume(volume, volume);
    }

    static synchronized void stop() {
        running = false;
        gen++;
        thread = null;
        stopFile();
    }

    static boolean isPlaying() { return running || player != null; }

    private static void loop(int my) {
        int min = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int bufSize = Math.max(min, RATE / 5);
        AudioTrack track;
        try {
            track = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder()
                    .setSampleRate(RATE)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(bufSize * 2)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
            track.play();
        } catch (Exception e) {
            if (gen == my) running = false;
            return;
        }

        Random rnd = new Random();
        short[] buf = new short[2048];
        // États des générateurs
        double b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; // bruit rose
        double brown = 0, lp = 0, hp = 0, prevPink = 0;
        double wHp = 0, wPrev = 0, wLp = 0;  // bruit blanc doux
        double t = 0;
        double fade = 0;                // fondu d'entrée
        // Gouttes / crépitements / oiseaux
        double dropEnv = 0, dropFreq = 0, dropPhase = 0;
        double crackEnv = 0;
        double birdEnv = 0, birdPhase = 0, birdFreq = 0, birdSweep = 0;
        int birdNotes = 0; double birdGap = 0;

        while (running && gen == my) {
            String k = kind;
            float vol = volume;
            for (int i = 0; i < buf.length; i++) {
                double white = rnd.nextDouble() * 2 - 1;
                // Bruit rose (Paul Kellet)
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.96900 * b2 + white * 0.1538520;
                b3 = 0.86650 * b3 + white * 0.3104856;
                b4 = 0.55000 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.0168980;
                double pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
                b6 = white * 0.115926;
                // Bruit brun
                brown = (brown + 0.02 * white) / 1.02;
                double br = brown * 3.5;

                double s;
                switch (k) {
                    case "pluie": {
                        hp = pink - prevPink + 0.97 * hp;   // passe-haut doux
                        prevPink = pink;
                        double bed = hp * 0.55 + pink * 0.25;
                        if (dropEnv < 0.001 && rnd.nextDouble() < 0.0009) {
                            dropEnv = 0.25 + rnd.nextDouble() * 0.35;
                            dropFreq = 1500 + rnd.nextDouble() * 2500;
                        }
                        dropPhase += 2 * Math.PI * dropFreq / RATE;
                        double drop = Math.sin(dropPhase) * dropEnv;
                        dropEnv *= 0.9965;
                        dropFreq *= 0.99995;
                        s = bed + drop * 0.35;
                        break;
                    }
                    case "vagues": {
                        double cycle = (t % 9.0) / 9.0;
                        double swell = Math.pow(Math.sin(Math.PI * cycle), 3);
                        lp += (pink - lp) * (0.05 + 0.25 * swell);
                        s = lp * (0.25 + 1.3 * swell) + br * 0.25;
                        break;
                    }
                    case "feu": {
                        lp += (br - lp) * 0.08;
                        if (rnd.nextDouble() < 0.0006) crackEnv = 0.5 + rnd.nextDouble() * 0.6;
                        double crack = white * crackEnv;
                        crackEnv *= 0.985;
                        if (rnd.nextDouble() < 0.004) crack += white * 0.25;
                        s = lp * 1.4 + crack * 0.5;
                        break;
                    }
                    case "foret": {
                        lp += (pink - lp) * 0.06;
                        double wind = lp * (0.6 + 0.4 * Math.sin(2 * Math.PI * t / 13.0));
                        if (birdNotes <= 0 && birdEnv < 0.001) {
                            birdGap -= 1.0 / RATE;
                            if (birdGap <= 0 && rnd.nextDouble() < 0.00004) {
                                birdNotes = 2 + rnd.nextInt(5);
                                birdGap = 0;
                            }
                        }
                        if (birdNotes > 0 && birdEnv < 0.001) {
                            birdEnv = 0.3 + rnd.nextDouble() * 0.2;
                            birdFreq = 2600 + rnd.nextDouble() * 1800;
                            birdSweep = (rnd.nextBoolean() ? 1 : -1) * (0.9998 + rnd.nextDouble() * 0.0001);
                            birdNotes--;
                            if (birdNotes == 0) birdGap = 4 + rnd.nextDouble() * 10;
                        }
                        birdPhase += 2 * Math.PI * birdFreq / RATE;
                        birdFreq = birdSweep > 0 ? birdFreq * 1.00004 : birdFreq * 0.99996;
                        double bird = Math.sin(birdPhase) * birdEnv;
                        birdEnv *= 0.9993;
                        s = wind * 0.7 + bird * 0.25;
                        break;
                    }
                    case "blanc": {
                        // Bruit rose sans les basses profondes (passe-haut ~150 Hz) et adouci dans les aigus :
                        // il « porte » bien dans des écouteurs ouverts sans les faire saturer.
                        wHp = 0.979 * (wHp + pink - wPrev);
                        wPrev = pink;
                        wLp += (wHp - wLp) * 0.55;
                        s = wLp * 1.7;
                        break;
                    }
                    default: // "brun"
                        s = br * 0.9;
                }
                t += 1.0 / RATE;
                if (fade < 1) fade += 1.0 / (RATE * 2.0);
                double v = Math.tanh(s * vol * fade) * 0.95;   // jamais d'écrêtage brutal (= pas de grésillement)
                buf[i] = (short) (v * 30000);
            }
            try { track.write(buf, 0, buf.length); } catch (Exception e) { break; }
        }
        try { track.pause(); track.flush(); track.stop(); track.release(); } catch (Exception ignored) { }
    }
}
