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

@CapacitorPlugin(name = "NxKit")
public class NxKitPlugin extends Plugin {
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
must(manifest.includes('.NxWidget'), 'add the widget to the manifest');
const bio = '<uses-permission android:name="android.permission.USE_BIOMETRIC" />';
if (!manifest.includes(bio)) manifest = manifest.replace('</manifest>', `    ${bio}\n</manifest>`);
write(manifestPath, manifest);

// biometric library
gradle = read(gradlePath);
if (!gradle.includes('androidx.biometric:biometric')) gradle = gradle.replace(/dependencies\s*\{/, 'dependencies {\n    implementation "androidx.biometric:biometric:1.1.0"');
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

// The live updater needs Android 6.0 (SDK 23) or newer (almost every phone in use)
let vars2 = read('variables.gradle');
vars2 = vars2.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 23');
must(/minSdkVersion = 23/.test(vars2), 'set minSdk 23');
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
