# RutaPA – navegación tipo Waze (Panamá), todo desde GitHub

Sin base de datos. GitHub guarda todo:
- **Código y APK**: repositorio + Releases (auto-actualización).
- **Rutas/horarios de buses**: `www/metrobus.json` (edítalo en GitHub y la app lo lee sin reinstalar).
- **Radares fijos**: `www/radares.json`.
- **Reportes de usuarios** (policía, accidente, etc.): Issues con la etiqueta `reporte`.

## Configurar (`www/config.js`)
- `GITHUB_REPO`: `usuario/repositorio` (público).
- `GITHUB_TOKEN` (opcional, para ENVIAR reportes): GitHub → Settings → Developer settings → Fine-grained tokens → solo este repo, permiso *Issues: Read and write*. Queda dentro del APK: usa un token con ese único permiso.
- `TOMTOM_KEY` (opcional): tráfico en vivo, gratis en developer.tomtom.com.

## Claves (NO las escribas en config.js)
En GitHub: repo → Settings → Secrets and variables → Actions → New repository secret.
- `REPORTES_TOKEN`: el token fino (Issues: Read and write).
- `TOMTOM_KEY` (opcional).
Se inyectan al compilar. Después sube un tag nuevo para generar el APK con ellas.

## Publicar (automático)
Cada `git push` a la rama `main` compila y publica solo un Release nuevo (v1.0.1, v1.0.2, ...). No hace falta crear etiquetas.
La app instalada detecta el Release nuevo y ofrece actualizar.
