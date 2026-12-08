# Applies Neutrix settings to the Android project that `flutter create` generates (run in CI from flutter_app/).
import pathlib, re, sys

root = pathlib.Path('android/app')
man = root / 'src/main/AndroidManifest.xml'
s = man.read_text()
s = re.sub(r'android:label="[^"]*"', 'android:label="Neutrix Flutter"', s, count=1)
perms = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    # Distress: keep sending the live location while the app is in the background (a visible notification shows it)
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.USE_BIOMETRIC" />',
    # Medicine reminders at the exact minute
    '<uses-permission android:name="android.permission.USE_EXACT_ALARM" />',
    # Distress without internet: an SMS with the location (asked the first time it is needed)
    '<uses-permission android:name="android.permission.SEND_SMS" />',
    '<uses-feature android:name="android.hardware.telephony" android:required="false" />',
    '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32" />',
    # Health Connect: read BP, sugar, weight, temperature, pulse and steps (Recovery Tracker)
    '<uses-permission android:name="android.permission.health.READ_BLOOD_PRESSURE" />',
    '<uses-permission android:name="android.permission.health.READ_BLOOD_GLUCOSE" />',
    '<uses-permission android:name="android.permission.health.READ_WEIGHT" />',
    '<uses-permission android:name="android.permission.health.READ_BODY_TEMPERATURE" />',
    '<uses-permission android:name="android.permission.health.READ_HEART_RATE" />',
    '<uses-permission android:name="android.permission.health.READ_STEPS" />',
]
for p in perms:
    if p not in s:
        s = s.replace('<application', p + '\n    <application', 1)
queries = '''<queries>
        <intent><action android:name="android.intent.action.DIAL" /><data android:scheme="tel" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>
        <intent><action android:name="android.intent.action.PROCESS_TEXT" /><data android:mimeType="text/plain" /></intent>
        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
        <package android:name="com.google.android.apps.healthdata" />
    </queries>'''
s = re.sub(r'<queries>[\s\S]*?</queries>', queries, s, count=1) if '<queries>' in s else s.replace('</manifest>', '    ' + queries + '\n</manifest>')
# Medicine reminders: scheduled notifications that survive a phone restart (flutter_local_notifications)
receivers = '''<receiver android:exported="false" android:name="com.dexterous.flutterlocalnotifications.ScheduledNotificationReceiver" />
        <receiver android:exported="false" android:name="com.dexterous.flutterlocalnotifications.ScheduledNotificationBootReceiver">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED"/>
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED"/>
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <action android:name="com.htc.intent.action.QUICKBOOT_POWERON"/>
            </intent-filter>
        </receiver>
    </application>'''
if 'ScheduledNotificationReceiver' not in s:
    s = s.replace('</application>', receivers, 1)
# buttons on notifications ("Snooze 15 min" works without opening the app)
if '.NxSpeak' not in s:
    s = s.replace('</application>', '<receiver android:exported="false" android:name=".NxSpeak" />\n    </application>', 1)
if 'ActionBroadcastReceiver' not in s:
    s = s.replace('</application>', '<receiver android:exported="false" android:name="com.dexterous.flutterlocalnotifications.ActionBroadcastReceiver" />\n    </application>', 1)
# Health Connect: the "why Neutrix reads this" screen (privacy policy) Android shows from its permission page
if 'ACTION_SHOW_PERMISSIONS_RATIONALE' not in s:
    s = s.replace('</application>', '''<activity-alias android:name="ViewPermissionUsageActivity" android:exported="true"
            android:targetActivity=".MainActivity" android:permission="android.permission.START_VIEW_PERMISSION_USAGE">
            <intent-filter>
                <action android:name="android.intent.action.VIEW_PERMISSION_USAGE" />
                <category android:name="android.intent.category.HEALTH_PERMISSIONS" />
            </intent-filter>
        </activity-alias>
    </application>''', 1)
    s = re.sub(r'(<activity[^>]*android:name="\.MainActivity"[\s\S]*?>)', r'\1\n            <intent-filter><action android:name="androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" /></intent-filter>', s, count=1)
# Home-screen widget "Next dose"
widget = '''<receiver android:name=".NextDoseWidget" android:exported="true" android:label="Next dose">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/next_dose_widget_info" />
        </receiver>
    </application>'''
# LaunchActivity opens first (plain Android, no Flutter). If Neutrix closed by itself last time it shows the error with
# Share report; otherwise it starts MainActivity straight away.
if 'LaunchActivity' not in s:
    s = re.sub(r'<intent-filter>\s*<action android:name="android.intent.action.MAIN"\s*/>\s*<category android:name="android.intent.category.LAUNCHER"\s*/>\s*</intent-filter>', '', s, count=1)
    s = s.replace('</application>', '''<activity android:name=".LaunchActivity" android:exported="true" android:theme="@style/LaunchTheme" android:noHistory="false">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
            </intent-filter>
        </activity>
    </application>''', 1)
    print('patch_android: LaunchActivity is the launcher', 'category.LAUNCHER' in s)
if 'NextDoseWidget' not in s:
    s = s.replace('</application>', widget, 1)
man.write_text(s)

res = root / 'src/main/res'
(res / 'xml').mkdir(parents=True, exist_ok=True)
(res / 'layout').mkdir(parents=True, exist_ok=True)
(res / 'drawable').mkdir(parents=True, exist_ok=True)
(res / 'xml/next_dose_widget_info.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="180dp" android:minHeight="70dp" android:targetCellWidth="3" android:targetCellHeight="1"
    android:resizeMode="horizontal|vertical" android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/next_dose_widget" android:widgetCategory="home_screen"
    android:description="@string/next_dose_desc" />
''')
(res / 'drawable/next_dose_bg.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#0D2026" /><corners android:radius="22dp" /><stroke android:width="1dp" android:color="#4FE0C1" />
</shape>
''')
(res / 'layout/next_dose_widget.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:id="@+id/nd_root"
    android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="vertical"
    android:gravity="center_vertical" android:padding="14dp" android:background="@drawable/next_dose_bg">
    <TextView android:id="@+id/nd_title" android:layout_width="wrap_content" android:layout_height="wrap_content"
        android:text="Neutrix" android:textColor="#FFB547" android:textSize="13sp" android:textStyle="bold" android:maxLines="1" />
    <TextView android:id="@+id/nd_body" android:layout_width="wrap_content" android:layout_height="wrap_content"
        android:layout_marginTop="2dp" android:text="Open the app" android:textColor="#EAF6F4" android:textSize="15sp" android:maxLines="2" />
</LinearLayout>
''')
# the bundled pages are served at http://127.0.0.1 inside the app (3D View, exercise coach)
(res / 'xml/network_security_config.xml').write_text('''<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <domain-config cleartextTrafficPermitted="true"><domain includeSubdomains="false">127.0.0.1</domain><domain includeSubdomains="false">localhost</domain></domain-config>
</network-security-config>
''')
mt = man.read_text()
if 'networkSecurityConfig' not in mt:
    mt = mt.replace('<application', '<application android:networkSecurityConfig="@xml/network_security_config"', 1)
    man.write_text(mt)
vals = res / 'values'
vals.mkdir(parents=True, exist_ok=True)
(vals / 'neutrix_strings.xml').write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="next_dose_desc">Your next medicine dose</string></resources>\n')

kt = next(root.glob('src/main/kotlin/**/MainActivity.kt'))
pkg = re.search(r'^package\s+([\w.]+)', kt.read_text(), re.M).group(1)
# FragmentActivity is needed for the fingerprint prompt (local_auth)
# If the app ever closes by itself, Android's error is saved to nx_crash.txt; the app shows it next time (lib/core/crash.dart)
kt.write_text(f'''package {pkg}

import android.os.Bundle
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import org.json.JSONObject

class MainActivity : FlutterFragmentActivity() {{
    // "nx/native": spoken reminders (NxSpeak) and Distress SMS without internet
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {{
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "nx/native").setMethodCallHandler {{ call, result ->
            try {{
                when (call.method) {{
                    "speakAt" -> {{
                        val items = (call.argument<List<Map<String, Any?>>>("items") ?: emptyList()).map {{ JSONObject(it) }}
                        if (call.argument<Boolean>("keep") == true) NxSpeak.add(this, items) else NxSpeak.schedule(this, items)
                        result.success(true)
                    }}
                    "sendSms" -> {{
                        if (androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.SEND_SMS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {{
                            result.success("noperm")
                        }} else {{
                            val sm = if (android.os.Build.VERSION.SDK_INT >= 31) getSystemService(android.telephony.SmsManager::class.java) else @Suppress("DEPRECATION") android.telephony.SmsManager.getDefault()
                            val parts = sm.divideMessage(call.argument<String>("text") ?: "")
                            var sent = 0
                            for (raw in call.argument<List<String>>("numbers") ?: emptyList()) {{
                                val n = raw.replace(Regex("[^0-9+]"), "")
                                if (n.length < 6) continue
                                sm.sendMultipartTextMessage(n, null, parts, null, null)
                                sent++
                            }}
                            result.success(if (sent > 0) "sent" else "nonumber")
                        }}
                    }}
                    else -> result.notImplemented()
                }}
            }} catch (e: Throwable) {{ result.success("error") }}
        }}
    }}

    override fun onCreate(savedInstanceState: Bundle?) {{
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler {{ thread, error ->
            try {{
                java.io.File(filesDir, "nx_crash.txt").writeText(
                    "Android " + android.os.Build.VERSION.RELEASE + " / " + android.os.Build.MODEL + "\\n" +
                    android.util.Log.getStackTraceString(error).take(8000))
            }} catch (_: Throwable) {{}}
            previous?.uncaughtException(thread, error)
        }}
        super.onCreate(savedInstanceState)
    }}
}}
''')
(kt.parent / 'NxSpeak.kt').write_text(f'''package {pkg}

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.util.Locale

// Spoken medicine reminders: at each time the phone's own voice says the reminder (not in silent / vibrate mode)
class NxSpeak : BroadcastReceiver() {{
    companion object {{
        private const val PREFS = "nx_speak"
        private const val BASE = 9100
        private fun pi(c: Context, n: Int, it: JSONObject?): PendingIntent {{
            val i = Intent(c, NxSpeak::class.java).setAction("nx.speak." + n)
            if (it != null) i.putExtra("text", it.optString("text")).putExtra("lang", it.optString("lang", "en-IN")).putExtra("fallback", it.optString("fallback"))
            return PendingIntent.getBroadcast(c, BASE + n, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }}
        private fun set(c: Context, n: Int, it: JSONObject) {{
            val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val at = it.optLong("at", 0)
            if (at <= System.currentTimeMillis()) return
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, n, it))
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, n, it))
        }}
        fun schedule(c: Context, items: List<JSONObject>) {{
            val p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            for (n in 0 until p.getInt("count", 0)) am.cancel(pi(c, n, null))
            val count = minOf(items.size, 60)
            for (n in 0 until count) set(c, n, items[n])
            p.edit().putInt("count", count).apply()
        }}
        fun add(c: Context, items: List<JSONObject>) {{ items.forEachIndexed {{ n, it -> set(c, 70 + n, it) }} }}
    }}

    override fun onReceive(c: Context, i: Intent) {{
        val text = i.getStringExtra("text") ?: return
        if (text.isEmpty()) return
        val fallback = i.getStringExtra("fallback")
        val lang = i.getStringExtra("lang") ?: "en-IN"
        val audio = c.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
        val done = goAsync()
        val h = Handler(Looper.getMainLooper())
        var tts: TextToSpeech? = null
        val finish = Runnable {{ try {{ tts?.shutdown() }} catch (_: Throwable) {{}}; try {{ done.finish() }} catch (_: Throwable) {{}} }}
        h.postDelayed(finish, 25000)
        tts = TextToSpeech(c.applicationContext) {{ status ->
            val t = tts
            if (t == null || status != TextToSpeech.SUCCESS) {{ h.removeCallbacks(finish); h.post(finish); return@TextToSpeech }}
            val loc = Locale.forLanguageTag(lang)
            val has = t.isLanguageAvailable(loc) >= TextToSpeech.LANG_AVAILABLE
            t.language = if (has) loc else Locale("en", "IN")
            t.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            t.setSpeechRate(0.9f)
            t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {{
                override fun onStart(id: String?) {{}}
                override fun onDone(id: String?) {{ h.removeCallbacks(finish); h.postDelayed(finish, 300) }}
                @Deprecated("old Android") override fun onError(id: String?) {{ h.removeCallbacks(finish); h.post(finish) }}
            }})
            t.speak(if (has || fallback.isNullOrEmpty()) text else fallback, TextToSpeech.QUEUE_FLUSH, null, "nx")
        }}
    }}
}}
''')
(kt.parent / 'LaunchActivity.kt').write_text(f'''package {pkg}

import android.app.Activity
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

// Opens first, before Flutter. If Neutrix closed by itself last time, shows what Android recorded (Java error saved by
// MainActivity, or Android's own exit record for native crashes) with "Share report". Otherwise opens MainActivity.
class LaunchActivity : Activity() {{
    override fun onCreate(savedInstanceState: Bundle?) {{
        super.onCreate(savedInstanceState)
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler {{ thread, error ->
            try {{ java.io.File(filesDir, "nx_crash.txt").writeText("Android " + Build.VERSION.RELEASE + " / " + Build.MODEL + "\\n" + android.util.Log.getStackTraceString(error).take(8000)) }} catch (_: Throwable) {{}}
            previous?.uncaughtException(thread, error)
        }}
        val report = findReport()
        if (report.isEmpty()) {{ openApp(); return }}
        show(report)
    }}

    private fun findReport(): String {{
        val file = java.io.File(filesDir, "nx_crash.txt")
        var out = try {{ if (file.exists()) file.readText() else "" }} catch (_: Throwable) {{ "" }}
        if (Build.VERSION.SDK_INT >= 30) {{
            try {{
                val prefs = getSharedPreferences("nx_crash", MODE_PRIVATE)
                val seen = prefs.getLong("seen", 0L)
                val am = getSystemService(ActivityManager::class.java)
                val e = am.getHistoricalProcessExitReasons(packageName, 0, 5).firstOrNull()
                val bad = listOf(ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE, ApplicationExitInfo.REASON_INITIALIZATION_FAILURE, ApplicationExitInfo.REASON_ANR)
                if (e != null && e.timestamp > seen && e.reason in bad) {{
                    val kind = when (e.reason) {{ ApplicationExitInfo.REASON_CRASH -> "crash"; ApplicationExitInfo.REASON_CRASH_NATIVE -> "native crash"; ApplicationExitInfo.REASON_ANR -> "not responding"; else -> "start-up failure" }}
                    val sb = StringBuilder("Android " + Build.VERSION.RELEASE + " / " + Build.MODEL + "\\nExit: " + kind + " (" + e.reason + ")\\n" + (e.description ?: "") + "\\n")
                    try {{
                        e.traceInputStream?.use {{ ins ->
                            // native crash records are binary; keep the readable parts (abort message, function names)
                            val bytes = ins.readBytes()
                            val run = StringBuilder()
                            for (b in bytes) {{
                                val c = b.toInt() and 0xff
                                if (c in 32..126) run.append(c.toChar()) else {{ if (run.length >= 6) sb.append(run).append('\\n'); run.setLength(0) }}
                                if (sb.length > 9000) break
                            }}
                        }}
                    }} catch (_: Throwable) {{}}
                    if (out.isEmpty()) out = sb.toString().take(9000) else out += "\\n\\n" + sb.toString().take(4000)
                }}
            }} catch (_: Throwable) {{}}
        }}
        return out
    }}

    private fun markSeen() {{
        try {{ java.io.File(filesDir, "nx_crash.txt").delete() }} catch (_: Throwable) {{}}
        try {{ getSharedPreferences("nx_crash", MODE_PRIVATE).edit().putLong("seen", System.currentTimeMillis()).apply() }} catch (_: Throwable) {{}}
    }}

    private fun openApp() {{
        val i = Intent(this, MainActivity::class.java)
        i.action = intent?.action
        i.data = intent?.data
        intent?.extras?.let {{ i.putExtras(it) }}
        startActivity(i)
        finish()
        overridePendingTransition(0, 0)
    }}

    private fun show(report: String) {{
        val pad = (16 * resources.displayMetrics.density).toInt()
        val col = LinearLayout(this).apply {{ orientation = LinearLayout.VERTICAL; setPadding(pad, pad * 3, pad, pad); setBackgroundColor(Color.WHITE) }}
        col.addView(TextView(this).apply {{ text = "Neutrix closed last time"; textSize = 22f; setTextColor(Color.BLACK) }})
        col.addView(TextView(this).apply {{ text = "Please share this report so it can be fixed. It has no health data, only the app error."; textSize = 15f; setTextColor(Color.DKGRAY); setPadding(0, pad / 2, 0, pad) }})
        col.addView(Button(this).apply {{
            text = "Share report"
            setOnClickListener {{
                val send = Intent(Intent.ACTION_SEND).apply {{ type = "text/plain"; putExtra(Intent.EXTRA_SUBJECT, "Neutrix crash report"); putExtra(Intent.EXTRA_TEXT, "Neutrix Flutter crash report\\n\\n" + report) }}
                startActivity(Intent.createChooser(send, "Share report"))
            }}
        }})
        col.addView(Button(this).apply {{ text = "Open Neutrix"; setOnClickListener {{ markSeen(); openApp() }} }})
        col.addView(TextView(this).apply {{ text = report; textSize = 11f; setTextColor(Color.BLACK); setTextIsSelectable(true); setPadding(0, pad, 0, 0) }})
        setContentView(ScrollView(this).apply {{ setBackgroundColor(Color.WHITE); addView(col) }})
    }}
}}
''')
for old_kt in kt.parent.glob('CrashActivity.kt'):
    old_kt.unlink()

# Release builds shrink the code (R8). The notification plugin saves scheduled reminders with Gson, which needs
# these rules, otherwise Android throws "Missing type parameter" and the app closes when reminders are scheduled.
(root / 'proguard-rules.pro').write_text('''-keep class com.dexterous.** { *; }
# path_provider (and other plugins) now call Flutter and Android classes through JNI from Dart. R8 can't see those
# calls and removed io.flutter.util.PathUtils, so the app closed at once when it opened. Keep them.
-keep class io.flutter.** { *; }
-keep class com.github.dart_lang.jni.** { *; }
-keep class io.flutter.plugins.** { *; }
-keep class dev.flutter.** { *; }
-dontwarn io.flutter.embedding.**
-keepattributes Signature
-keepattributes *Annotation*
-keepattributes InnerClasses,EnclosingMethod
-dontwarn sun.misc.**
-keep class com.google.gson.** { *; }
-keep class * extends com.google.gson.TypeAdapter
-keep class * implements com.google.gson.TypeAdapterFactory
-keep class * implements com.google.gson.JsonSerializer
-keep class * implements com.google.gson.JsonDeserializer
-keep,allowobfuscation,allowshrinking class com.google.gson.reflect.TypeToken
-keep,allowobfuscation,allowshrinking class * extends com.google.gson.reflect.TypeToken
-keep class es.antonborri.home_widget.** { *; }
-keep class io.flutter.plugins.localauth.** { *; }
-keep class androidx.biometric.** { *; }
''')

# The fingerprint prompt (local_auth) needs an AppCompat theme, otherwise it can close the app when it opens
for sty, parent in ((res / 'values/styles.xml', 'Theme.AppCompat.Light.NoActionBar'), (res / 'values-night/styles.xml', 'Theme.AppCompat.NoActionBar')):
    if sty.exists():
        t = sty.read_text()
        t = re.sub(r'parent="@android:style/Theme\.(Light\.)?NoTitleBar"', f'parent="{parent}"', t)
        t = re.sub(r'parent="@android:style/Theme\.Black\.NoTitleBar"', f'parent="{parent}"', t)
        sty.write_text(t)
        print('patch_android: AppCompat theme ->', sty.parent.name, parent in t)
(kt.parent / 'NextDoseWidget.kt').write_text(f'''package {pkg}

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.SharedPreferences
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetLaunchIntent
import es.antonborri.home_widget.HomeWidgetProvider

class NextDoseWidget : HomeWidgetProvider() {{
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray, widgetData: SharedPreferences) {{
        for (id in appWidgetIds) {{
            val v = RemoteViews(context.packageName, R.layout.next_dose_widget)
            v.setTextViewText(R.id.nd_title, widgetData.getString("title", "Neutrix"))
            v.setTextViewText(R.id.nd_body, widgetData.getString("body", "Open the app"))
            v.setOnClickPendingIntent(R.id.nd_root, HomeWidgetLaunchIntent.getActivity(context, MainActivity::class.java))
            appWidgetManager.updateAppWidget(id, v)
        }}
    }}
}}
''')
print('patch_android: widget, fingerprint activity ->', pkg)

gradle = root / 'build.gradle.kts'
if not gradle.exists():
    gradle = root / 'build.gradle'
g = gradle.read_text()
g2 = re.sub(r'minSdk\s*=\s*[^\n]+', 'minSdk = 26', g)
g2 = re.sub(r'minSdkVersion\s+[^\n]+', 'minSdkVersion 26', g2)
if g2 == g:
    sys.exit('patch_android: could not set minSdk in ' + str(gradle))
# Android's release code checker (lint) crashes inside some plugins; it isn't needed to build the app
if gradle.suffix == '.kts' and 'checkReleaseBuilds' not in g2:
    g2 = g2.replace('android {', 'android {\n    lint {\n        checkReleaseBuilds = false\n        abortOnError = false\n    }', 1)
# flutter_local_notifications needs Java 8+ library support on older phones
if gradle.suffix == '.kts' and 'isCoreLibraryDesugaringEnabled' not in g2:
    if 'compileOptions {' not in g2:
        sys.exit('patch_android: no compileOptions block for desugaring')
    g2 = g2.replace('compileOptions {', 'compileOptions {\n        isCoreLibraryDesugaringEnabled = true', 1)
    g2 += '\ndependencies {\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")\n    implementation("androidx.appcompat:appcompat:1.7.0")\n}\n'
# Sign with the Neutrix key (same as the main app), so the fingerprint never changes (needed for Google sign-in)
import os
if os.environ.get('NEUTRIX_KEYSTORE_FILE') and gradle.suffix == '.kts' and 'create("neutrix")' not in g2:
    sign = '''    signingConfigs {
        create("neutrix") {
            storeFile = file(System.getenv("NEUTRIX_KEYSTORE_FILE"))
            storePassword = System.getenv("NEUTRIX_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("NEUTRIX_KEY_ALIAS") ?: "neutrix"
            keyPassword = System.getenv("NEUTRIX_KEYSTORE_PASSWORD")
        }
    }

    buildTypes {'''
    g2 = g2.replace('    buildTypes {', sign, 1)
    g2 = g2.replace('signingConfig = signingConfigs.getByName("debug")', 'signingConfig = signingConfigs.getByName("neutrix")')
    if 'getByName("neutrix")' not in g2:
        sys.exit('patch_android: could not set the Neutrix signing key')
    print('patch_android: signing with the Neutrix key')
# No code shrinking at all in release builds. Shrinking (R8) removed classes that plugins reach only through JNI or
# reflection, and the app closed the moment it opened. The app is a little bigger, but nothing can go missing.
if gradle.suffix == '.kts' and 'isMinifyEnabled' not in g2:
    g2 = re.sub(r'(getByName\("release"\)\s*\{|release\s*\{)', lambda m: m.group(0) + '\n            isMinifyEnabled = false\n            isShrinkResources = false', g2, count=1)
    print('patch_android: code shrinking off', 'isMinifyEnabled = false' in g2)
# use proguard-rules.pro in release builds (kept in case shrinking is turned back on)
if gradle.suffix == '.kts' and 'proguard-rules.pro' not in g2:
    g2 = re.sub(r'(getByName\("release"\)\s*\{|release\s*\{)', lambda m: m.group(0) + '\n            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")', g2, count=1)
    print('patch_android: R8 keep rules', 'proguard-rules.pro' in g2)
gradle.write_text(g2)
print('patch_android: label, permissions, queries, minSdk 26, lint ->', gradle.name)

# Distress alarm: a loud siren used ONLY for Distress alerts (notification channel "distress")
import shutil
raw = root / 'src/main/res/raw'
raw.mkdir(parents=True, exist_ok=True)
shutil.copy(pathlib.Path(__file__).parent / 'distress.wav', raw / 'distress.wav')
(raw / 'keep_distress.xml').write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@raw/distress" />\n')
print('distress alarm sound added')
