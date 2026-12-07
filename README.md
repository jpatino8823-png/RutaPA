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

## Publicar
```
git init && git add . && git commit -m "RutaPA"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/rutapa.git
git push -u origin main
git tag v1.0.0 && git push origin v1.0.0
```
El workflow publica `RutaPA-1.0.0.apk` en Releases. Para actualizar: sube un tag nuevo (`v1.0.1`).
