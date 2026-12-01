# Puts the website's pages inside the Flutter app (assets/web), with the 3D library (three.js) and the exercise
# coach's body tracker (MediaPipe + its model) bundled, so 3D View and the coach work offline.
# Run in CI from flutter_app/ before `flutter pub get` (needs npm and the internet on the build machine).
import os, pathlib, re, shutil, subprocess, tarfile, tempfile, urllib.request

web = pathlib.Path('assets/web')
shutil.rmtree(web, ignore_errors=True)
shutil.copytree('../frontend', web)
(web / 'sw.js').unlink(missing_ok=True)          # no service worker inside the app (it would keep old pages)
# Which website build is inside (the same number the live updates use), so the app only downloads newer pages
try:
    sha = subprocess.run(['git', 'log', '-1', '--format=%h', '--', '../frontend'], capture_output=True, text=True).stdout.strip()
except Exception:
    sha = ''
(web / 'nx-build.json').write_text('{"sha":"%s"}' % sha)
print('bundle_web: pages build', sha or '(unknown)')

tmp = pathlib.Path(tempfile.mkdtemp())
subprocess.run(['npm', 'pack', 'three@0.160.0', '@mediapipe/tasks-vision@0.10.14', '--silent'], cwd=tmp, check=True)
def unpack(pattern):
    tgz = next(tmp.glob(pattern))
    out = tmp / tgz.stem
    with tarfile.open(tgz) as t:
        t.extractall(out)
    return out / 'package'
three = unpack('three-*.tgz')
vision = unpack('mediapipe-tasks-vision-*.tgz')
(web / 'vendor/three').mkdir(parents=True, exist_ok=True)
shutil.copy(three / 'build/three.module.js', web / 'vendor/three/three.module.js')
mp = web / 'vendor/mediapipe'
mp.mkdir(parents=True, exist_ok=True)
shutil.copy(vision / 'vision_bundle.mjs', mp / 'vision_bundle.mjs')
shutil.copytree(vision / 'wasm', mp / 'wasm')
urllib.request.urlretrieve('https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
                           mp / 'pose_landmarker_lite.task')

# Flutter lists asset folders one by one (not recursive)
dirs = sorted({str(p.parent.as_posix()) + '/' for p in web.rglob('*') if p.is_file()})
spec = pathlib.Path('pubspec.yaml').read_text()
lines = ''.join(f'    - {d}\n' for d in dirs)
spec = spec.replace('    - assets/care_data.json\n', '    - assets/care_data.json\n' + lines, 1)
pathlib.Path('pubspec.yaml').write_text(spec)
size = sum(p.stat().st_size for p in web.rglob('*') if p.is_file())
print(f'bundle_web: {len(dirs)} folders, {size / 1048576:.1f} MB')
