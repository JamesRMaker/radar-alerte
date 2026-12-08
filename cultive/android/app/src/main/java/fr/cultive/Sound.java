package fr.cultive;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.ShortBuffer;

/**
 * Ambiance « Mon bruit blanc » : le son enregistré est décodé une fois en mémoire,
 * puis rejoué en boucle échantillon par échantillon. La fin de la boucle s'enchaîne
 * exactement sur son début (fondu préparé dans le fichier), donc aucune coupure.
 * Il continue quand tu passes sur Claude ou Chrome.
 */
final class Sound {
    private Sound() { }

    private static Context app;
    private static Thread thread;
    private static volatile boolean running = false;
    private static volatile String kind = "";
    private static volatile float volume = 1f;
    private static volatile int gen = 0;

    // Son décodé (16 bits entrelacé)
    private static short[] pcm;
    private static int pcmLen, pcmRate = 44100, pcmCh = 2;
    private static String pcmName;

    static boolean isFile(String k) { return "video".equals(k); }

    static void init(Context c) { if (app == null) app = c.getApplicationContext(); }

    static synchronized void play(String k, float vol) {
        volume = Math.max(0f, Math.min(1f, vol));
        if (k == null || !isFile(k)) { stop(); return; }
        if (running && k.equals(kind)) return;
        kind = k;
        running = true;
        final int my = ++gen;
        thread = new Thread(() -> loop(k, my), "cultive-son");
        thread.setPriority(Thread.MAX_PRIORITY);
        thread.start();
    }

    static synchronized void setVolume(float v) {
        volume = Math.max(0f, Math.min(1f, v));
    }

    static synchronized void stop() {
        running = false;
        gen++;
        thread = null;
    }

    static boolean isPlaying() { return running; }

    /** Décode le fichier OGG des assets en PCM (une seule fois). */
    private static synchronized boolean load(String name) {
        if (pcm != null && name.equals(pcmName)) return true;
        MediaExtractor ex = new MediaExtractor();
        MediaCodec codec = null;
        try {
            AssetFileDescriptor fd = app.getAssets().openFd("sons/" + name + ".ogg");
            ex.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            MediaFormat f = ex.getTrackFormat(0);
            ex.selectTrack(0);
            int rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int ch = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            long durUs = f.containsKey(MediaFormat.KEY_DURATION) ? f.getLong(MediaFormat.KEY_DURATION) : 200_000_000L;
            short[] out = new short[(int) (durUs / 1_000_000.0 * rate * ch) + rate * ch];
            int pos = 0;
            codec = MediaCodec.createDecoderByType(f.getString(MediaFormat.KEY_MIME));
            codec.configure(f, null, null, 0);
            codec.start();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inDone = false;
            while (true) {
                if (!inDone) {
                    int ii = codec.dequeueInputBuffer(10_000);
                    if (ii >= 0) {
                        ByteBuffer ib = codec.getInputBuffer(ii);
                        int n = ex.readSampleData(ib, 0);
                        if (n < 0) {
                            codec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inDone = true;
                        } else {
                            codec.queueInputBuffer(ii, 0, n, ex.getSampleTime(), 0);
                            ex.advance();
                        }
                    }
                }
                int oi = codec.dequeueOutputBuffer(info, 10_000);
                if (oi >= 0) {
                    ByteBuffer ob = codec.getOutputBuffer(oi);
                    if (ob != null && info.size > 0) {
                        ob.position(info.offset);
                        ob.limit(info.offset + info.size);
                        ShortBuffer sb = ob.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
                        int n = sb.remaining();
                        if (pos + n > out.length) {
                            short[] bigger = new short[(pos + n) * 2];
                            System.arraycopy(out, 0, bigger, 0, pos);
                            out = bigger;
                        }
                        sb.get(out, pos, n);
                        pos += n;
                    }
                    codec.releaseOutputBuffer(oi, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
                } else if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat of = codec.getOutputFormat();
                    rate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                }
            }
            int len = pos - (pos % ch);
            // Sécurité : si le décodeur ajoute un peu de silence au début ou à la fin, on l'enlève…
            int start = 0, limit = Math.min(len / 4, rate * ch / 4);
            while (start < limit && isQuiet(out, start, ch)) start += ch;
            int end = len;
            while (len - end < limit && end - ch > start && isQuiet(out, end - ch, ch)) end -= ch;
            if (start > 0) System.arraycopy(out, start, out, 0, end - start);
            len = end - start;
            // …puis on raccorde la fin sur le début par un fondu de 40 ms : la boucle est continue.
            int fadeFrames = Math.min(rate / 25, len / ch / 4);
            for (int i = 0; i < fadeFrames; i++) {
                double t = (i + 0.5) / fadeFrames;
                double fin = Math.sin(t * Math.PI / 2), fout = Math.cos(t * Math.PI / 2);
                for (int c = 0; c < ch; c++) {
                    int a = i * ch + c, b = len - fadeFrames * ch + i * ch + c;
                    out[a] = (short) Math.max(-32768, Math.min(32767, Math.round(out[a] * fin + out[b] * fout)));
                }
            }
            len -= fadeFrames * ch;
            pcm = out;
            pcmLen = len;
            pcmRate = rate;
            pcmCh = ch;
            pcmName = name;
            return pcmLen > 0;
        } catch (Exception e) {
            return false;
        } finally {
            try { if (codec != null) { codec.stop(); codec.release(); } } catch (Exception ignored) { }
            ex.release();
        }
    }

    private static boolean isQuiet(short[] a, int at, int ch) {
        for (int c = 0; c < ch; c++) if (Math.abs(a[at + c]) > 40) return false;
        return true;
    }

    private static void loop(String name, int my) {
        if (!load(name) || gen != my) { if (gen == my) running = false; return; }
        int chMask = pcmCh == 1 ? AudioFormat.CHANNEL_OUT_MONO : AudioFormat.CHANNEL_OUT_STEREO;
        int min = AudioTrack.getMinBufferSize(pcmRate, chMask, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack track;
        try {
            track = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder()
                    .setSampleRate(pcmRate)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setChannelMask(chMask).build())
                .setBufferSizeInBytes(Math.max(min * 2, pcmRate * pcmCh / 2))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build();
            track.play();
        } catch (Exception e) {
            if (gen == my) running = false;
            return;
        }
        short[] buf = new short[4096 - (4096 % pcmCh)];
        int pos = 0;
        float applied = 0f;                       // fondu d'entrée de 1,5 s
        float step = 1f / (pcmRate * 1.5f);
        while (running && gen == my) {
            float vol = volume;
            for (int i = 0; i < buf.length; i += pcmCh) {
                if (applied < vol) applied = Math.min(vol, applied + step);
                else if (applied > vol) applied = Math.max(vol, applied - step);
                for (int c = 0; c < pcmCh; c++) buf[i + c] = (short) (pcm[pos + c] * applied);
                pos += pcmCh;
                if (pos >= pcmLen) pos = 0;      // la boucle reprend sans aucun trou
            }
            try { track.write(buf, 0, buf.length); } catch (Exception e) { break; }
        }
        try { track.pause(); track.flush(); track.stop(); track.release(); } catch (Exception ignored) { }
    }
}
