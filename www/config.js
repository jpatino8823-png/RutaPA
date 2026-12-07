// ⚠️ EDITA ESTOS VALORES
window.APP_CONFIG = {
  VERSION: '__VERSION__',            // lo pone GitHub Actions al compilar
  GITHUB_REPO: 'TU_USUARIO/rutapa',  // usuario/repositorio (público)
  BRANCH: 'main',
  // Token fino de GitHub (solo este repo, permiso "Issues: Read and write").
  // Sirve para que los usuarios puedan ENVIAR reportes. Sin token la app solo LEE reportes.
  GITHUB_TOKEN: '',
  // Capa de tráfico en vivo (opcional, gratis en developer.tomtom.com)
  TOMTOM_KEY: '',
  CENTER: [8.9824, -79.5199]
};
