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
]
for p in perms:
    if p not in s:
        s = s.replace('<application', p + '\n    <application', 1)
queries = '''<queries>
        <intent><action android:name="android.intent.action.DIAL" /><data android:scheme="tel" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>
        <intent><action android:name="android.intent.action.PROCESS_TEXT" /><data android:mimeType="text/plain" /></intent>
    </queries>'''
s = re.sub(r'<queries>[\s\S]*?</queries>', queries, s, count=1) if '<queries>' in s else s.replace('</manifest>', '    ' + queries + '\n</manifest>')
man.write_text(s)

gradle = root / 'build.gradle.kts'
if not gradle.exists():
    gradle = root / 'build.gradle'
g = gradle.read_text()
g2 = re.sub(r'minSdk\s*=\s*[^\n]+', 'minSdk = 23', g)
g2 = re.sub(r'minSdkVersion\s+[^\n]+', 'minSdkVersion 23', g2)
if g2 == g:
    sys.exit('patch_android: could not set minSdk in ' + str(gradle))
gradle.write_text(g2)
print('patch_android: label, permissions, queries, minSdk 23 ->', gradle.name)
