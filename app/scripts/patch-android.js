// Applies Neutrix's settings to the Android project that `npx cap add android` generates.
// Run from the app/ folder (GitHub Actions does this on every build).
//  - camera permission (photos of reports, exercise coach), microphone for Emma
//  - version number from the build number
//  - signing with the Neutrix key from GitHub secrets (or the debug key if the secrets are missing)
//  - Google sign-in, only when google-services.json is present
//  - next-dose home-screen widget and fingerprint app lock (NxKit plugin, written below)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'android');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => fs.writeFileSync(path.join(root, p), s);
const must = (ok, what) => { if (!ok) { console.error('patch-android: could not ' + what); process.exit(1); } };

// ---------- AndroidManifest: permissions ----------
const manifestPath = 'app/src/main/AndroidManifest.xml';
let manifest = read(manifestPath);
const perms = [
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    // Neutrix Assistant: talk to it (speech recognition) and it talks back (text to speech)
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    // Emma's real-time voice (Gemini Live) records and plays audio inside the app window
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    // Weather and air alerts use the phone's location (town level), asked on first use
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-feature android:name="android.hardware.location" android:required="false" />',
    // Medicine reminders (Android 13+ asks before showing notifications)
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    // Medicine reminders at the exact minute (not delayed by Android's battery saving)
    '<uses-permission android:name="android.permission.USE_EXACT_ALARM" />',
    '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />',
    // one-tap "Update": the app downloads the new APK and opens Android's installer
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
    '<queries><intent><action android:name="android.speech.RecognitionService" /></intent><intent><action android:name="android.intent.action.TTS_SERVICE" /></intent></queries>'
];
perms.forEach(p => { if (!manifest.includes(p)) manifest = manifest.replace('</manifest>', `    ${p}\n</manifest>`); });
write(manifestPath, manifest);
console.log('patch-android: camera, microphone, location and notification permissions added');

// ---------- app/build.gradle: version + signing ----------
const gradlePath = 'app/build.gradle';
let gradle = read(gradlePath);
const run = parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10);
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${100 + run}`).replace(/versionName\s+"[^"]*"/, `versionName "2.${run}"`);
must(/versionCode \d+/.test(gradle), 'set the version');

const signing = `
    signingConfigs {
        neutrix {
            def ks = System.getenv("NEUTRIX_KEYSTORE_FILE")
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv("NEUTRIX_KEYSTORE_PASSWORD")
                keyAlias System.getenv("NEUTRIX_KEY_ALIAS") ?: "neutrix"
                keyPassword System.getenv("NEUTRIX_KEYSTORE_PASSWORD")
            }
        }
    }
`;
if (!gradle.includes('signingConfigs {')) {
    gradle = gradle.replace(/(\n\s*buildTypes\s*\{)/, signing + '$1');
}
if (!gradle.includes('signingConfigs.neutrix :')) gradle = gradle.replace(/(release\s*\{\s*\n)/,`$1            signingConfig System.getenv("NEUTRIX_KEYSTORE_FILE") ? signingConfigs.neutrix : signingConfigs.debug\n`);
must(gradle.includes('signingConfigs.neutrix'), 'add signing');
write(gradlePath, gradle);
console.log('patch-android: version', 100 + run, '/ signing', process.env.NEUTRIX_KEYSTORE_FILE ? 'Neutrix key' : 'debug key');

// ---------- Google sign-in (needs google-services.json from Firebase) ----------
const services = path.join(root, 'app', 'google-services.json');
if (fs.existsSync(services)) {
    const varsPath = 'variables.gradle';
    let vars = read(varsPath);
    if (!vars.includes('rgcfaIncludeGoogle')) {
        vars = vars.replace(/ext\s*\{/, 'ext {\n    rgcfaIncludeGoogle = true');
        write(varsPath, vars);
    }
    console.log('patch-android: Google sign-in on');
} else {
    console.log('patch-android: no google-services.json, Google sign-in off (email sign-in still works)');
}

// ---------- Neutrix native extras: next-dose home-screen widget + fingerprint app lock ----------
// A small Capacitor plugin ("NxKit") written here, so no extra npm package is needed:
//  - NxKit.setWidget({ title, line, sub })  saves the next dose and refreshes the widget
//  - NxKit.canLock() / NxKit.unlock({ title, subtitle })  uses Android's own fingerprint / face / PIN screen
const pkg = 'com.neutrinos.neutrixhealth';
const javaDir = path.join(root, 'app/src/main/java', ...pkg.split('.'));
const resDir = path.join(root, 'app/src/main/res');
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

put(path.join(javaDir, 'NxKitPlugin.java'), `package ${pkg};

import android.content.Context;
import android.content.SharedPreferences;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.annotation.ActivityCallback;
import android.content.Intent;
import com.getcapacitor.PermissionState;
import com.getcapacitor.JSArray;
import android.telephony.SmsManager;
import org.json.JSONObject;
import java.util.ArrayList;

@CapacitorPlugin(name = "NxKit", permissions = { @Permission(alias = "sms", strings = { android.Manifest.permission.SEND_SMS }) })
public class NxKitPlugin extends Plugin {
    // Spoken reminders: the phone says them at these times (NxSpeak), even with the app closed
    @PluginMethod
    public void speakAt(PluginCall call) {
        try {
            JSArray items = call.getArray("items", new JSArray());
            ArrayList<JSONObject> list = new ArrayList<>();
            for (int i = 0; i < items.length(); i++) list.add(items.getJSONObject(i));
            if (call.getBoolean("keep", false)) NxSpeak.add(getContext(), list); else NxSpeak.schedule(getContext(), list);
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // Health Connect (NxHealth): status, ask to read, read
    @PluginMethod
    public void healthStatus(PluginCall call) {
        JSObject o = new JSObject();
        String st = NxHealth.status(getContext());
        o.put("status", st);
        o.put("granted", "ok".equals(st) && NxHealth.granted(getContext()));
        call.resolve(o);
    }

    @PluginMethod
    public void healthConnect(PluginCall call) {
        if (!"ok".equals(NxHealth.status(getContext()))) {
            // not installed (or too old): open its Play Store page
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("market://details?id=" + NxHealth.PROVIDER + "&url=healthconnect%3A%2F%2Fonboarding"));
                i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (Exception e) { }
            JSObject o = new JSObject(); o.put("granted", false); o.put("status", "missing"); call.resolve(o); return;
        }
        startActivityForResult(call, NxHealth.requestIntent(getContext()), "healthResult");
    }

    @ActivityCallback
    private void healthResult(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        try {
            java.util.Set<String> g = NxHealth.contract().parseResult(result.getResultCode(), result.getData());
            o.put("granted", g != null && !g.isEmpty());
        } catch (Exception e) { o.put("granted", NxHealth.granted(getContext())); }
        call.resolve(o);
    }

    @PluginMethod
    public void healthRead(PluginCall call) {
        try { call.resolve(NxHealth.readAll(getContext(), call.getInt("days", 7))); }
        catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // Distress with no internet: SMS with the location, sent straight from the phone
    @PluginMethod
    public void sendSms(PluginCall call) {
        JSObject o = new JSObject();
        if (getPermissionState("sms") != PermissionState.GRANTED) { o.put("result", "noperm"); call.resolve(o); return; }
        try {
            JSArray nums = call.getArray("numbers", new JSArray());
            String text = call.getString("text", "");
            SmsManager sm = android.os.Build.VERSION.SDK_INT >= 31 ? getContext().getSystemService(SmsManager.class) : SmsManager.getDefault();
            ArrayList<String> parts = sm.divideMessage(text);
            int sent = 0;
            for (int i = 0; i < nums.length(); i++) {
                String n = nums.getString(i).replaceAll("[^0-9+]", "");
                if (n.length() < 6) continue;
                sm.sendMultipartTextMessage(n, null, parts, null, null);
                sent++;
            }
            o.put("result", sent > 0 ? "sent" : "nonumber");
        } catch (Exception e) { o.put("result", "error"); o.put("error", String.valueOf(e.getMessage())); }
        call.resolve(o);
    }

    private static final int AUTH = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    @PluginMethod
    public void setWidget(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(NxWidget.PREFS, Context.MODE_PRIVATE);
        p.edit()
            .putString("title", call.getString("title", "Neutrix Health"))
            .putString("line", call.getString("line", ""))
            .putString("sub", call.getString("sub", ""))
            .apply();
        NxWidget.refresh(getContext());
        call.resolve();
    }

    @PluginMethod
    public void canLock(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", BiometricManager.from(getContext()).canAuthenticate(AUTH) == BiometricManager.BIOMETRIC_SUCCESS);
        call.resolve(o);
    }

    @PluginMethod
    public void unlock(final PluginCall call) {
        final FragmentActivity activity = (FragmentActivity) getActivity();
        activity.runOnUiThread(() -> {
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(call.getString("title", "Unlock Neutrix"))
                .setSubtitle(call.getString("subtitle", ""))
                .setAllowedAuthenticators(AUTH)
                .build();
            BiometricPrompt prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    JSObject o = new JSObject();
                    o.put("ok", true);
                    call.resolve(o);
                }
                @Override
                public void onAuthenticationError(int code, CharSequence msg) {
                    JSObject o = new JSObject();
                    o.put("ok", false);
                    o.put("error", String.valueOf(msg));
                    call.resolve(o);
                }
            });
            prompt.authenticate(info);
        });
    }
}
`);

put(path.join(javaDir, 'NxSpeak.java'), `package ${pkg};

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import org.json.JSONObject;
import java.util.List;
import java.util.Locale;

// Spoken medicine reminders: at each time the phone's own voice says the reminder (not in silent / vibrate mode)
public class NxSpeak extends BroadcastReceiver {
    static final String PREFS = "nx_speak";
    static final int BASE = 9100;

    static PendingIntent pi(Context c, int n, JSONObject it) {
        Intent i = new Intent(c, NxSpeak.class).setAction("nx.speak." + n);
        if (it != null) i.putExtra("text", it.optString("text")).putExtra("lang", it.optString("lang", "en-IN")).putExtra("fallback", it.optString("fallback"));
        return PendingIntent.getBroadcast(c, BASE + n, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void set(Context c, int n, JSONObject it) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long at = it.optLong("at", 0);
        if (at <= System.currentTimeMillis()) return;
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, n, it));
        else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, n, it));
    }

    static void schedule(Context c, List<JSONObject> items) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        int old = p.getInt("count", 0);
        for (int n = 0; n < old; n++) am.cancel(pi(c, n, null));
        int count = Math.min(items.size(), 60);
        for (int n = 0; n < count; n++) set(c, n, items.get(n));
        p.edit().putInt("count", count).apply();
    }

    // one extra (the "test" when it is switched on), without touching the others
    static void add(Context c, List<JSONObject> items) {
        for (int n = 0; n < items.size(); n++) set(c, 70 + n, items.get(n));
    }

    @Override
    public void onReceive(Context c, Intent i) {
        final String text = i.getStringExtra("text"), fallback = i.getStringExtra("fallback"), lang = i.getStringExtra("lang");
        if (text == null || text.isEmpty()) return;
        AudioManager audio = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (audio != null && audio.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return;
        final PendingResult done = goAsync();
        final Handler h = new Handler(Looper.getMainLooper());
        final TextToSpeech[] tts = new TextToSpeech[1];
        final Runnable finish = () -> { try { if (tts[0] != null) tts[0].shutdown(); } catch (Exception e) { } try { done.finish(); } catch (Exception e) { } };
        h.postDelayed(finish, 25000);
        tts[0] = new TextToSpeech(c.getApplicationContext(), status -> {
            TextToSpeech t = tts[0];
            if (t == null || status != TextToSpeech.SUCCESS) { h.removeCallbacks(finish); h.post(finish); return; }
            Locale loc = Locale.forLanguageTag(lang == null ? "en-IN" : lang);
            boolean has = t.isLanguageAvailable(loc) >= TextToSpeech.LANG_AVAILABLE;
            t.setLanguage(has ? loc : new Locale("en", "IN"));
            t.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            t.setSpeechRate(0.9f);
            t.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { h.removeCallbacks(finish); h.postDelayed(finish, 300); }
                @Override public void onError(String id) { h.removeCallbacks(finish); h.post(finish); }
            });
            t.speak(has || fallback == null || fallback.isEmpty() ? text : fallback, TextToSpeech.QUEUE_FLUSH, null, "nx");
        });
    }
}
`);

// Health Connect: read BP, sugar, weight, temperature, pulse and steps for the Recovery Tracker (same as the Flutter app)
put(path.join(javaDir, 'NxHealth.java'), `package ${pkg};

import android.content.Context;
import android.content.Intent;
import androidx.activity.result.contract.ActivityResultContract;
import androidx.health.connect.client.HealthConnectClient;
import androidx.health.connect.client.PermissionController;
import androidx.health.connect.client.aggregate.AggregationResult;
import androidx.health.connect.client.permission.HealthPermission;
import androidx.health.connect.client.records.BloodGlucoseRecord;
import androidx.health.connect.client.records.BloodPressureRecord;
import androidx.health.connect.client.records.BodyTemperatureRecord;
import androidx.health.connect.client.records.HeartRateRecord;
import androidx.health.connect.client.records.Record;
import androidx.health.connect.client.records.StepsRecord;
import androidx.health.connect.client.records.WeightRecord;
import androidx.health.connect.client.request.AggregateRequest;
import androidx.health.connect.client.request.ReadRecordsRequest;
import androidx.health.connect.client.response.ReadRecordsResponse;
import androidx.health.connect.client.time.TimeRangeFilter;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import kotlin.coroutines.Continuation;
import kotlin.coroutines.EmptyCoroutineContext;
import kotlin.jvm.JvmClassMappingKt;
import kotlinx.coroutines.BuildersKt;

public class NxHealth {
    static final String PROVIDER = "com.google.android.apps.healthdata";
    static final Class<?>[] TYPES = { BloodPressureRecord.class, BloodGlucoseRecord.class, WeightRecord.class, BodyTemperatureRecord.class, HeartRateRecord.class, StepsRecord.class };

    interface Suspended { Object run(Continuation c); }
    @SuppressWarnings({ "unchecked", "rawtypes" })
    static <T> T blocking(Suspended f) throws InterruptedException {
        return (T) BuildersKt.runBlocking(EmptyCoroutineContext.INSTANCE, (scope, c) -> f.run((Continuation) c));
    }

    /** "ok", "missing" (install / update Health Connect) or "unsupported" */
    static String status(Context c) {
        try {
            int s = HealthConnectClient.Companion.getSdkStatus(c, PROVIDER);
            if (s == HealthConnectClient.SDK_AVAILABLE) return "ok";
            if (s == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return "missing";
            return android.os.Build.VERSION.SDK_INT >= 28 ? "missing" : "unsupported";
        } catch (Throwable e) { return "unsupported"; }
    }

    @SuppressWarnings({ "unchecked", "rawtypes" })
    static Set<String> permissions() {
        Set<String> out = new HashSet<>();
        for (Class<?> t : TYPES) out.add(HealthPermission.Companion.getReadPermission(JvmClassMappingKt.getKotlinClass((Class) t)));
        return out;
    }

    static ActivityResultContract<Set<String>, Set<String>> contract() {
        return PermissionController.Companion.createRequestPermissionResultContract(PROVIDER);
    }

    static Intent requestIntent(Context c) { return contract().createIntent(c, permissions()); }

    static boolean granted(Context c) {
        try {
            HealthConnectClient hc = HealthConnectClient.Companion.getOrCreate(c, PROVIDER);
            Set<String> g = blocking(k -> hc.getPermissionController().getGrantedPermissions(k));
            return g != null && !g.isEmpty();
        } catch (Throwable e) { return false; }
    }

    @SuppressWarnings({ "unchecked", "rawtypes" })
    static <T extends Record> List<T> read(HealthConnectClient hc, Class<T> type, Instant from, Instant to) throws InterruptedException {
        ReadRecordsRequest<T> req = new ReadRecordsRequest<>(JvmClassMappingKt.getKotlinClass(type), TimeRangeFilter.Companion.between(from, to),
            Collections.emptySet(), true, 1000, null);
        ReadRecordsResponse<T> r = blocking(k -> hc.readRecords(req, k));
        return r.getRecords();
    }

    /** Readings since \`days\` days ago, as simple rows; JS adds the new ones to the tracker. */
    static JSObject readAll(Context c, int days) throws Exception {
        HealthConnectClient hc = HealthConnectClient.Companion.getOrCreate(c, PROVIDER);
        Instant to = Instant.now(), from = to.minusSeconds(days * 86400L);
        JSArray rows = new JSArray();
        try { for (BloodPressureRecord r : read(hc, BloodPressureRecord.class, from, to)) {
            JSObject o = new JSObject(); o.put("kind", "bp"); o.put("id", r.getMetadata().getId()); o.put("at", r.getTime().toEpochMilli());
            o.put("sys", r.getSystolic().getMillimetersOfMercury()); o.put("dia", r.getDiastolic().getMillimetersOfMercury()); rows.put(o); } } catch (SecurityException e) { }
        try { for (BloodGlucoseRecord r : read(hc, BloodGlucoseRecord.class, from, to)) {
            JSObject o = new JSObject(); o.put("kind", "sugar"); o.put("id", r.getMetadata().getId()); o.put("at", r.getTime().toEpochMilli());
            o.put("v", r.getLevel().getMilligramsPerDeciliter()); rows.put(o); } } catch (SecurityException e) { }
        try { for (WeightRecord r : read(hc, WeightRecord.class, from, to)) {
            JSObject o = new JSObject(); o.put("kind", "weight"); o.put("id", r.getMetadata().getId()); o.put("at", r.getTime().toEpochMilli());
            o.put("v", r.getWeight().getKilograms()); rows.put(o); } } catch (SecurityException e) { }
        try { for (BodyTemperatureRecord r : read(hc, BodyTemperatureRecord.class, from, to)) {
            JSObject o = new JSObject(); o.put("kind", "temp"); o.put("id", r.getMetadata().getId()); o.put("at", r.getTime().toEpochMilli());
            o.put("v", r.getTemperature().getCelsius()); rows.put(o); } } catch (SecurityException e) { }
        try { for (HeartRateRecord r : read(hc, HeartRateRecord.class, from, to)) {
            for (HeartRateRecord.Sample sm : r.getSamples()) {
                JSObject o = new JSObject(); o.put("kind", "pulse"); o.put("id", r.getMetadata().getId() + "@" + sm.getTime().toEpochMilli()); o.put("at", sm.getTime().toEpochMilli());
                o.put("v", sm.getBeatsPerMinute()); rows.put(o); } } } catch (SecurityException e) { }
        JSObject out = new JSObject();
        out.put("rows", rows);
        try {
            Instant mid = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant();
            Set metrics = new HashSet<>(); metrics.add(StepsRecord.COUNT_TOTAL);
            AggregateRequest ar = new AggregateRequest(metrics, TimeRangeFilter.Companion.between(mid, to), Collections.emptySet());
            AggregationResult res = blocking(k -> hc.aggregate(ar, k));
            Long steps = res.get(StepsRecord.COUNT_TOTAL);
            if (steps != null) out.put("steps", steps);
        } catch (Throwable e) { }
        return out;
    }
}
`);

put(path.join(javaDir, 'NxWidget.java'), `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class NxWidget extends AppWidgetProvider {
    static final String PREFS = "nx_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    static RemoteViews views(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.nx_widget);
        v.setTextViewText(R.id.nxw_title, p.getString("title", "Neutrix Health"));
        v.setTextViewText(R.id.nxw_line, p.getString("line", "Open the app to see your medicines"));
        v.setTextViewText(R.id.nxw_sub, p.getString("sub", ""));
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.nxw_root, pi);
        return v;
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, NxWidget.class));
        for (int id : ids) m.updateAppWidget(id, views(c));
    }
}
`);

put(path.join(resDir, 'drawable/nx_widget_bg.xml'), `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient android:startColor="#0f3a3a" android:endColor="#071417" android:angle="315" />
    <corners android:radius="24dp" />
    <stroke android:width="1dp" android:color="#1d3d47" />
</shape>
`);
put(path.join(resDir, 'layout/nx_widget.xml'), `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/nxw_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center_vertical"
    android:padding="14dp"
    android:background="@drawable/nx_widget_bg">
    <TextView android:id="@+id/nxw_title" android:layout_width="wrap_content" android:layout_height="wrap_content"
        android:text="Next dose" android:textColor="#ffb547" android:textSize="12sp" android:textStyle="bold" android:letterSpacing="0.08" />
    <TextView android:id="@+id/nxw_line" android:layout_width="match_parent" android:layout_height="wrap_content"
        android:layout_marginTop="4dp" android:text="Neutrix Health" android:textColor="#eaf6f4" android:textSize="17sp" android:textStyle="bold"
        android:maxLines="2" android:ellipsize="end" />
    <TextView android:id="@+id/nxw_sub" android:layout_width="match_parent" android:layout_height="wrap_content"
        android:layout_marginTop="4dp" android:textColor="#8fb3b0" android:textSize="12sp" android:maxLines="1" android:ellipsize="end" />
</LinearLayout>
`);
put(path.join(resDir, 'xml/nx_widget_info.xml'), `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="180dp"
    android:minHeight="80dp"
    android:targetCellWidth="3"
    android:targetCellHeight="1"
    android:resizeMode="horizontal|vertical"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/nx_widget"
    android:description="@string/nx_widget_desc"
    android:widgetCategory="home_screen" />
`);
put(path.join(resDir, 'values/nx_widget_strings.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="nx_widget_desc">Your next medicine dose</string>
</resources>
`);

// widget receiver in the manifest
manifest = read(manifestPath);
const receiver = `<receiver android:name=".NxWidget" android:exported="false" android:label="Neutrix: next dose">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/nx_widget_info" />
        </receiver>`;
if (!manifest.includes('.NxWidget')) manifest = manifest.replace('</application>', `    ${receiver}\n    </application>`);
// Health Connect: read-only access, its privacy screen (Android shows our privacy policy page), and finding the app
const hcPerms = ['BLOOD_PRESSURE', 'BLOOD_GLUCOSE', 'WEIGHT', 'BODY_TEMPERATURE', 'HEART_RATE', 'STEPS'].map(x => `<uses-permission android:name="android.permission.health.READ_${x}" />`);
hcPerms.forEach(p => { if (!manifest.includes(p)) manifest = manifest.replace('</manifest>', `    ${p}\n</manifest>`); });
if (!manifest.includes('com.google.android.apps.healthdata')) manifest = manifest.replace('</manifest>', '    <queries><package android:name="com.google.android.apps.healthdata" /></queries>\n</manifest>');
if (!manifest.includes('ACTION_SHOW_PERMISSIONS_RATIONALE')) {
    manifest = manifest.replace(/(<activity[^>]*android:name="\.MainActivity"[^>]*>)/, '$1\n            <intent-filter><action android:name="androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" /></intent-filter>');
    manifest = manifest.replace('</application>', `    <activity-alias android:name="ViewPermissionUsageActivity" android:exported="true" android:targetActivity=".MainActivity" android:permission="android.permission.START_VIEW_PERMISSION_USAGE">
            <intent-filter><action android:name="android.intent.action.VIEW_PERMISSION_USAGE" /><category android:name="android.intent.category.HEALTH_PERMISSIONS" /></intent-filter>
        </activity-alias>
    </application>`);
}
// spoken reminders
if (!manifest.includes('.NxSpeak')) manifest = manifest.replace('</application>', '    <receiver android:name=".NxSpeak" android:exported="false" />\n    </application>');
// Distress without internet: send an SMS with the location (asked the first time it is needed)
const smsPerm = '<uses-permission android:name="android.permission.SEND_SMS" />';
if (!manifest.includes(smsPerm)) manifest = manifest.replace('</manifest>', `    ${smsPerm}\n    <uses-feature android:name="android.hardware.telephony" android:required="false" />\n</manifest>`);
must(manifest.includes('.NxWidget'), 'add the widget to the manifest');
const bio = '<uses-permission android:name="android.permission.USE_BIOMETRIC" />';
if (!manifest.includes(bio)) manifest = manifest.replace('</manifest>', `    ${bio}\n</manifest>`);
write(manifestPath, manifest);

// biometric library
gradle = read(gradlePath);
if (!gradle.includes('androidx.biometric:biometric')) gradle = gradle.replace(/dependencies\s*\{/, 'dependencies {\n    implementation "androidx.biometric:biometric:1.1.0"');
// Health Connect client (works with Android SDK 34)
if (!gradle.includes('androidx.health.connect:connect-client')) gradle = gradle.replace(/dependencies\s*\{/, 'dependencies {\n    implementation "androidx.health.connect:connect-client:1.1.0-alpha07"');
must(gradle.includes('androidx.biometric:biometric'), 'add the biometric library');
// The live updater (@capgo/capacitor-updater) asks for androidx.work 2.10, which needs Android SDK 35 to compile.
// This app compiles against SDK 34 (Capacitor 6), so keep androidx.work on 2.9.1, which works the same here.
if (!gradle.includes("force 'androidx.work:work-runtime:2.9.1'")) {
    gradle += `
configurations.all {
    resolutionStrategy {
        force 'androidx.work:work-runtime:2.9.1'
    }
}
`;
}
write(gradlePath, gradle);

// Android 8.0 (SDK 26) or newer: Health Connect needs it (the live updater needs 23)
let vars2 = read('variables.gradle');
vars2 = vars2.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 26');
must(/minSdkVersion = 26/.test(vars2), 'set minSdk 26');
write('variables.gradle', vars2);

// register the plugin in MainActivity
const mainPath = path.join(javaDir, 'MainActivity.java');
let main = fs.readFileSync(mainPath, 'utf8');
if (!main.includes('NxKitPlugin')) {
    main = main.replace(/public class MainActivity extends BridgeActivity\s*\{\s*\}/, `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(NxKitPlugin.class);
        super.onCreate(savedInstanceState);
        // Follow the phone's text size, but at most 15% bigger, so screens don't get cramped
        try {
            int zoom = Math.round(getResources().getConfiguration().fontScale * 100);
            getBridge().getWebView().getSettings().setTextZoom(Math.max(85, Math.min(115, zoom)));
        } catch (Exception e) { }
    }
}`);
}
must(main.includes('registerPlugin(NxKitPlugin.class)'), 'register NxKit in MainActivity');
fs.writeFileSync(mainPath, main);
console.log('patch-android: next-dose widget + fingerprint lock (NxKit) added');

// Distress alarm: a loud siren sound used ONLY for Distress alerts (its own notification channel "distress")
{
    const raw = path.join(root, 'app/src/main/res/raw');
    fs.mkdirSync(raw, { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'distress.wav'), path.join(raw, 'distress.wav'));
    // keep it when resources are shrunk (it is only referenced by name)
    fs.writeFileSync(path.join(raw, 'keep_distress.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@raw/distress" />\n');
    console.log('patch-android: distress alarm sound added');
}
