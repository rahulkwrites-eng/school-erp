package app.gyanodaya.erp;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/**
 * News for this phone: a child marked absent, a new notice, a birthday wish, a fee reminder.
 * The phone asks the school's database about every 15 minutes (the shortest Android allows), with a long
 * word of its own that opens nothing but this news. No paid service and no other account.
 */
final class News {
    private static final String STORE = "news", CHANNEL = "school", EVERY = "news", NOW = "news-now";
    private static final int KEEP = 300;

    private News() {
    }

    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    static String get(Context c, String name) {
        return store(c).getString(name, "");
    }

    static boolean allowed(Context c) {
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    /** the page turned the news on: keep what is needed to ask, and start asking */
    static void on(Context c, String url, String key, String word, String owner, String words) {
        if (url == null || !url.startsWith("https://") || key == null || word == null || word.isEmpty()) return;
        store(c).edit().clear().putString("url", url).putString("key", key).putString("word", word)
                .putString("owner", String.valueOf(owner)).putString("words", String.valueOf(words)).apply();
        channel(c);
        PeriodicWorkRequest every = new PeriodicWorkRequest.Builder(NewsWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(online()).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(EVERY, ExistingPeriodicWorkPolicy.UPDATE, every);
        now(c);
    }

    /** one extra look, right away */
    static void now(Context c) {
        if (get(c, "word").isEmpty()) return;
        WorkManager.getInstance(c).enqueueUniqueWork(NOW, ExistingWorkPolicy.REPLACE,
                new OneTimeWorkRequest.Builder(NewsWorker.class).setConstraints(online()).build());
    }

    static void off(Context c) {
        store(c).edit().clear().apply();
        WorkManager.getInstance(c).cancelUniqueWork(EVERY);
        WorkManager.getInstance(c).cancelUniqueWork(NOW);
        NotificationManagerCompat.from(c).cancelAll();
    }

    private static Constraints online() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    private static JSONObject words(Context c) {
        try {
            return new JSONObject(get(c, "words"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    private static void channel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        String label = words(c).optString("channel", "School");
        c.getSystemService(NotificationManager.class)
                .createNotificationChannel(new NotificationChannel(CHANNEL, label, NotificationManager.IMPORTANCE_DEFAULT));
    }

    /** asks once; runs in the background */
    static void check(Context c) throws IOException, JSONException {
        String word = get(c, "word");
        if (word.isEmpty() || !allowed(c)) return;
        JSONObject answer = ask(get(c, "url"), get(c, "key"), word);
        if (!word.equals(get(c, "word"))) return; /* turned off, or someone else, meanwhile */
        if (!answer.optBoolean("ok")) {
            off(c);
            return;
        }
        JSONArray items = answer.optJSONArray("items");
        if (items == null) return;
        SharedPreferences s = store(c);
        /* the very first look shows only today's, so a week of old notices does not arrive at once */
        boolean first = !s.contains("seen");
        JSONArray before = new JSONArray(s.getString("seen", "[]"));
        Set<String> known = new HashSet<>();
        for (int i = 0; i < before.length(); i++) known.add(before.getString(i));

        String school = text(answer, "school");
        for (int i = items.length() - 1; i >= 0; i--) { /* oldest first, so the newest ends on top */
            JSONObject item = items.getJSONObject(i);
            if (!known.contains(item.getString("id")) && (!first || item.optBoolean("today"))) show(c, item, school);
        }

        JSONArray keep = new JSONArray();
        Set<String> kept = new HashSet<>();
        for (int i = 0; i < items.length() && keep.length() < KEEP; i++) {
            String id = items.getJSONObject(i).getString("id");
            if (kept.add(id)) keep.put(id);
        }
        for (int i = 0; i < before.length() && keep.length() < KEEP; i++) {
            String id = before.getString(i);
            if (kept.add(id)) keep.put(id);
        }
        s.edit().putString("seen", keep.toString()).apply();
    }

    private static JSONObject ask(String url, String key, String word) throws IOException, JSONException {
        HttpURLConnection con = (HttpURLConnection) new URL(url + "/rest/v1/rpc/phone_news").openConnection();
        try {
            con.setConnectTimeout(20000);
            con.setReadTimeout(20000);
            con.setRequestMethod("POST");
            con.setRequestProperty("apikey", key);
            con.setRequestProperty("Content-Type", "application/json");
            con.setDoOutput(true);
            try (OutputStream out = con.getOutputStream()) {
                out.write(new JSONObject().put("p_key", word).toString().getBytes(StandardCharsets.UTF_8));
            }
            int code = con.getResponseCode();
            if (code != 200) throw new IOException("news " + code);
            StringBuilder body = new StringBuilder();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(con.getInputStream(), StandardCharsets.UTF_8))) {
                char[] buf = new char[4096];
                for (int n; (n = in.read(buf)) > 0; ) body.append(buf, 0, n);
            }
            return new JSONObject(body.toString());
        } finally {
            con.disconnect();
        }
    }

    /* a value that is empty in the database arrives as null, which optString would spell out */
    private static String text(JSONObject from, String name) {
        return from.isNull(name) ? "" : from.optString(name);
    }

    private static void show(Context c, JSONObject item, String school) {
        JSONObject words = words(c);
        String kind = text(item, "kind"), name = text(item, "name"), date = text(item, "date"), body = text(item, "body");
        String title, line;
        if (kind.equals("absent")) {
            title = words.optString("absentTitle");
            line = words.optString("absent").replace("{name}", name).replace("{date}", date);
        } else if (kind.equals("wish")) {
            title = words.optString("wishTitle");
            line = body.isEmpty() ? words.optString("wish").replace("{name}", name) : body;
        } else if (kind.equals("fee")) {
            title = words.optString("feeTitle");
            line = body;
        } else {
            title = text(item, "title");
            line = body.isEmpty() ? school : body;
        }
        PendingIntent open = PendingIntent.getActivity(c, 0,
                new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder note = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_news)
                .setColor(0xFF3D3B8E)
                .setContentTitle(title)
                .setContentText(line)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(line))
                .setSubText(school)
                .setContentIntent(open)
                .setAutoCancel(true);
        try {
            NotificationManagerCompat.from(c).notify(text(item, "id").hashCode(), note.build());
        } catch (SecurityException e) {
            /* notifications were switched off a moment ago */
        }
    }
}
