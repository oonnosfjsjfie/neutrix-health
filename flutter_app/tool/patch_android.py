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
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.USE_BIOMETRIC" />',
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
# Home-screen widget "Next dose"
widget = '''<receiver android:name=".NextDoseWidget" android:exported="true" android:label="Next dose">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/next_dose_widget_info" />
        </receiver>
    </application>'''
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
kt.write_text(f'package {pkg}\n\nimport io.flutter.embedding.android.FlutterFragmentActivity\n\nclass MainActivity : FlutterFragmentActivity()\n')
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
g2 = re.sub(r'minSdk\s*=\s*[^\n]+', 'minSdk = 23', g)
g2 = re.sub(r'minSdkVersion\s+[^\n]+', 'minSdkVersion 23', g2)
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
    g2 += '\ndependencies {\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")\n}\n'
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
gradle.write_text(g2)
print('patch_android: label, permissions, queries, minSdk 23, lint ->', gradle.name)
