#!/usr/bin/env bash
# Se ejecuta DESDE LA RAÍZ del repo, después de `npx cap add android`
set -euo pipefail
RUN="${1:-1}"
JAVA_DIR=android/app/src/main/java/com/navigo/app
[ -d android/app/src/main ] || { echo "No existe android/app/src/main (¿corriste 'npx cap add android'?)"; exit 1; }
mkdir -p "$JAVA_DIR" android/app/src/main/res/xml
cp native/android/*.java "$JAVA_DIR"/
cp native/android/update_file_paths.xml android/app/src/main/res/xml/
python3 - <<'PY'
p='android/app/src/main/AndroidManifest.xml'
s=open(p).read()
if 'updatefileprovider' not in s:
    s=s.replace('</application>','''    <provider android:name=".UpdateFileProvider" android:authorities="${applicationId}.updatefileprovider" android:exported="false" android:grantUriPermissions="true">
            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/update_file_paths" />
        </provider>
    </application>''')
    s=s.replace('</manifest>','    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n</manifest>')
    open(p,'w').write(s)
PY
sed -i -E "s/versionCode [0-9]+/versionCode $RUN/; s/versionName \"[^\"]*\"/versionName \"1.0.$RUN\"/" android/app/build.gradle
grep -E "versionCode|versionName" android/app/build.gradle
