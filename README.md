# NaviGo (tipo Waze)

Navegación con mapa, GPS, rutas con voz, reportes en tiempo real (Supabase) y auto-actualización desde GitHub Releases.

## Pasos
1. **Supabase**: crea un proyecto y ejecuta `supabase/schema.sql` en el SQL Editor.
2. **Keystore** (una sola vez; guárdalo bien: sin la misma firma la app no se puede actualizar):
   `keytool -genkeypair -keystore navigo.jks -alias navigo -keyalg RSA -keysize 2048 -validity 36500 -storepass TU_CLAVE -keypass TU_CLAVE -dname "CN=NaviGo"`
   luego `base64 -w0 navigo.jks` (en Windows: `certutil -encode navigo.jks out.txt`).
3. **GitHub** (repo público): sube TODO este contenido a la raíz, rama `main`.
   En Settings → Secrets → Actions crea: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`.
4. El workflow compila y publica `NaviGo.apk` en Releases. Instálalo en el celular.
5. Cada `push` a `main` crea un release nuevo; la app lo detecta al abrir, al volver a primer plano y cada 30 min, lo descarga y abre el instalador de Android.

Uso: mantén pulsado en el mapa o escribe una dirección para trazar ruta; botones inferiores para reportar.
