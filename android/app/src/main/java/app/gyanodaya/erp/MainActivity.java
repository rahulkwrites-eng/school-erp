package app.gyanodaya.erp;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * The school app. Its screens and code are inside the APK; the records come from the school's
 * database through its API, so the phone and the website always show the same things.
 * The phone does what a web page cannot do here: save files, print, read aloud, use the camera and the
 * microphone, and show the school's news as notifications (see News).
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/assets/www/index.html";
    private static final int PICK = 1, ASK_MEDIA = 2, ASK_CAMERA_FOR_PICK = 3, ASK_NOTIFY = 4;
    /* the only kinds of links handed to other apps */
    private static final List<String> OUTSIDE = Arrays.asList("https", "http", "tel", "mailto", "sms", "smsto", "upi", "whatsapp", "geo");

    private WebView web;
    private WebView printer; /* kept until the print job has read it */
    private WebViewAssetLoader assets;
    private ValueCallback<Uri[]> picking;
    private WebChromeClient.FileChooserParams picked;
    private Uri shot;
    private PermissionRequest mediaAsk;
    private boolean askedCamera;
    private TextToSpeech voice;
    private boolean voiceReady;
    private long backAt;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web = new WebView(this);
        setContentView(web);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString() + " GyanodayaApp/1.0");

        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (HOST.equals(url.getHost())) return false;
                open(url);
                return true;
            }
        });
        web.setWebChromeClient(new Chrome());

        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        News.now(this); /* back in the app: look at once */
    }

    @Override
    protected void onDestroy() {
        if (voice != null) voice.shutdown();
        super.onDestroy();
    }

    /* Back goes to the page before; from the first page, twice closes the app */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        if (System.currentTimeMillis() - backAt < 2000) {
            super.onBackPressed();
            return;
        }
        backAt = System.currentTimeMillis();
        Toast.makeText(this, R.string.press_back_again, Toast.LENGTH_SHORT).show();
    }

    private void open(Uri url) {
        String scheme = url.getScheme() == null ? "" : url.getScheme().toLowerCase(Locale.ROOT);
        if (!OUTSIDE.contains(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.cannot_open, Toast.LENGTH_SHORT).show();
        }
    }

    /* ---------- choosing a file or taking a photo ---------- */

    private boolean may(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private static List<String> kinds(WebChromeClient.FileChooserParams params) {
        List<String> out = new ArrayList<>();
        for (String entry : params.getAcceptTypes())
            for (String part : entry.split(",")) {
                String p = part.trim().toLowerCase(Locale.ROOT);
                if (!p.isEmpty()) out.add(p);
            }
        return out;
    }

    private static boolean any(List<String> kinds, String start) {
        for (String k : kinds) if (k.startsWith(start)) return true;
        return false;
    }

    private Intent photoIntent() {
        try {
            File dir = new File(getCacheDir(), "camera");
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            File file = File.createTempFile("photo", ".jpg", dir);
            shot = FileProvider.getUriForFile(this, getPackageName() + ".files", file);
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, shot);
            i.setClipData(ClipData.newRawUri("photo", shot));
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return i;
        } catch (IOException e) {
            return null;
        }
    }

    private void choose() {
        List<String> kinds = kinds(picked);
        boolean camera = may(Manifest.permission.CAMERA);
        boolean image = any(kinds, "image/"), video = any(kinds, "video/");

        Intent content = new Intent(Intent.ACTION_GET_CONTENT);
        content.addCategory(Intent.CATEGORY_OPENABLE);
        content.setType("*/*");
        /* only pictures, films and sounds are narrowed down: phones disagree on the names of sheet files */
        boolean media = !kinds.isEmpty();
        for (String k : kinds) media &= k.startsWith("image/") || k.startsWith("video/") || k.startsWith("audio/") || k.equals("application/pdf");
        if (media) content.putExtra(Intent.EXTRA_MIME_TYPES, kinds.toArray(new String[0]));
        content.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, picked.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);

        List<Intent> cameras = new ArrayList<>();
        shot = null;
        if (camera && image) {
            Intent photo = photoIntent();
            if (photo != null) cameras.add(photo);
        }
        if (camera && video) cameras.add(new Intent(MediaStore.ACTION_VIDEO_CAPTURE));

        Intent send;
        if (picked.isCaptureEnabled() && !cameras.isEmpty()) {
            send = cameras.get(0);
        } else {
            send = Intent.createChooser(content, null);
            send.putExtra(Intent.EXTRA_INITIAL_INTENTS, cameras.toArray(new Intent[0]));
        }
        try {
            startActivityForResult(send, PICK);
        } catch (ActivityNotFoundException | SecurityException e) {
            answer(null);
        }
    }

    private void answer(Uri[] got) {
        if (picking != null) picking.onReceiveValue(got);
        picking = null;
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != PICK) return;
        Uri[] got = null;
        if (result == RESULT_OK) {
            ClipData clip = data == null ? null : data.getClipData();
            if (clip != null && clip.getItemCount() > 0) {
                got = new Uri[clip.getItemCount()];
                for (int i = 0; i < got.length; i++) got[i] = clip.getItemAt(i).getUri();
            } else if (data != null && data.getData() != null) {
                got = new Uri[]{data.getData()};
            } else if (shot != null) {
                got = new Uri[]{shot};
            }
        }
        answer(got);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == ASK_MEDIA && mediaAsk != null) {
            answerMedia(mediaAsk);
            mediaAsk = null;
        }
        if (code == ASK_CAMERA_FOR_PICK && picking != null) choose();
        if (code == ASK_NOTIFY) {
            News.now(this);
            web.evaluateJavascript("window.App && window.App.route(true)", null);
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            answer(null);
            picking = callback;
            picked = params;
            List<String> kinds = kinds(params);
            /* asked once, the first time a photo is wanted; refused, the files can still be picked */
            if (!askedCamera && (any(kinds, "image/") || any(kinds, "video/")) && !may(Manifest.permission.CAMERA)) {
                askedCamera = true;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK_CAMERA_FOR_PICK);
                return true;
            }
            choose();
            return true;
        }

        /* the selfie needs the camera; recording a viva needs the camera and the microphone */
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(() -> {
                List<String> ask = new ArrayList<>();
                for (String want : request.getResources()) {
                    String needs = needs(want);
                    if (needs != null && !may(needs)) ask.add(needs);
                }
                if (!HOST.equals(request.getOrigin().getHost())) {
                    request.deny();
                } else if (ask.isEmpty()) {
                    answerMedia(request);
                } else {
                    mediaAsk = request;
                    requestPermissions(ask.toArray(new String[0]), ASK_MEDIA);
                }
            });
        }
    }

    private static String needs(String resource) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }

    /* everything asked for, or nothing: a viva without sound would be no viva */
    private void answerMedia(PermissionRequest request) {
        List<String> give = new ArrayList<>();
        for (String want : request.getResources()) {
            String needs = needs(want);
            if (needs == null) continue;
            if (!may(needs)) {
                request.deny();
                return;
            }
            give.add(want);
        }
        if (give.isEmpty()) request.deny();
        else request.grant(give.toArray(new String[0]));
    }

    /* ---------- what the pages ask the phone to do (only the app's own pages are ever shown here) ---------- */

    private class Bridge {
        @JavascriptInterface
        public void saveFile(final String name, final String mime, final String base64) {
            runOnUiThread(() -> save(name, mime, base64));
        }

        @JavascriptInterface
        public void printHtml(final String name, final String html) {
            runOnUiThread(() -> print(name, html));
        }

        @JavascriptInterface
        public void speak(final String text, final String lang) {
            runOnUiThread(() -> say(text, lang));
        }

        /* news as notifications: the page turns it on with a word made by the school's database */
        @JavascriptInterface
        public void newsOn(String url, String key, String word, String owner, String words) {
            News.on(getApplicationContext(), url, key, word, owner, words);
            runOnUiThread(MainActivity.this::askNotify);
        }

        @JavascriptInterface
        public void newsOff() {
            News.off(getApplicationContext());
        }

        @JavascriptInterface
        public String newsKey() {
            return News.get(getApplicationContext(), "word");
        }

        @JavascriptInterface
        public String newsOwner() {
            return News.get(getApplicationContext(), "owner");
        }

        @JavascriptInterface
        public String newsBlocked() {
            return News.allowed(getApplicationContext()) ? "" : "1";
        }

        @JavascriptInterface
        public void newsAllow() {
            runOnUiThread(MainActivity.this::notifySettings);
        }
    }

    /* Android 13 and later ask the person before an app may show notifications */
    private void askNotify() {
        if (Build.VERSION.SDK_INT >= 33 && !may(Manifest.permission.POST_NOTIFICATIONS))
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFY);
    }

    private void notifySettings() {
        Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.cannot_open, Toast.LENGTH_SHORT).show();
        }
    }

    private void save(String name, String mime, String base64) {
        String safe = String.valueOf(name).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim();
        if (safe.isEmpty() || safe.startsWith(".")) safe = "file" + safe;
        String type = String.valueOf(mime).split(";")[0].trim();
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Uri uri;
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                values.put(MediaStore.Downloads.MIME_TYPE, type);
                uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(bytes);
                }
            } else {
                File file = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), safe);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                }
                uri = FileProvider.getUriForFile(this, getPackageName() + ".files", file);
            }
            Toast.makeText(this, getString(R.string.saved, safe), Toast.LENGTH_LONG).show();
            Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivity(Intent.createChooser(view, safe));
            } catch (ActivityNotFoundException ignored) {
                /* nothing on this phone opens it: it is still saved */
            }
        } catch (Exception e) {
            Toast.makeText(this, R.string.not_saved, Toast.LENGTH_LONG).show();
        }
    }

    private void print(String name, String html) {
        final String job = String.valueOf(name);
        printer = new WebView(this);
        printer.getSettings().setAllowFileAccess(false);
        printer.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assets.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                manager.print(job, view.createPrintDocumentAdapter(job),
                        new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            }
        });
        printer.loadDataWithBaseURL("https://" + HOST + "/assets/www/", html, "text/html", "UTF-8", null);
    }

    private void say(final String text, final String lang) {
        if (voice == null) {
            voice = new TextToSpeech(this, status -> {
                voiceReady = status == TextToSpeech.SUCCESS;
                if (voiceReady) new Handler(Looper.getMainLooper()).post(() -> say(text, lang));
            });
            return;
        }
        if (!voiceReady) return;
        voice.setLanguage(Locale.forLanguageTag(lang));
        voice.setSpeechRate(0.85f);
        voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "erp");
    }
}
