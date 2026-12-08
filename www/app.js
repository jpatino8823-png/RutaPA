const cfg = window.APP_CONFIG;
const $ = id => document.getElementById(id);
const Cap = window.Capacitor && window.Capacitor.Plugins ? window.Capacitor.Plugins : {};

const TYPES = {
  policia:{e:'👮',n:'Policía'}, accidente:{e:'💥',n:'Accidente'}, trafico:{e:'🚗',n:'Tráfico pesado'},
  peligro:{e:'⚠️',n:'Peligro en la vía'}, radar:{e:'📷',n:'Radar'}, cerrada:{e:'⛔',n:'Vía cerrada'},
  obstaculo:{e:'🪨',n:'Objeto en la vía'}, inundacion:{e:'🌧️',n:'Inundación'}, bache:{e:'🕳️',n:'Hueco en la vía'}
};
const ALERT_RADIUS = 600; // metros
const map = L.map('map', { zoomControl: false }).setView(cfg.CENTER, 14);
const tileDay = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
const tileNight = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '© OSM © CARTO' });
tileDay.addTo(map);

let me = null, meMarker = null, route = null, routeLine = null, destMarker = null;
let reports = {}, reportMarkers = {}, announced = new Set(), stepsDone = new Set();
let trafficOn = true, follow = true;

/* ---------- Voz y vibración ---------- */
function speak(t) {
  try { const u = new SpeechSynthesisUtterance(t); u.lang = 'es-PA'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}
function notify(t) {
  $('banner').textContent = t; $('banner').classList.remove('hidden');
  speak(t); if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  clearTimeout(notify.t); notify.t = setTimeout(() => $('banner').classList.add('hidden'), 7000);
}
const dist = (a, b, c, d) => { // metros (haversine)
  const R = 6371000, r = x => x * Math.PI / 180, dLa = r(c - a), dLo = r(d - b);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/* ---------- Ubicación ---------- */
async function startGPS() {
  const onPos = p => {
    me = { lat: p.coords.latitude, lng: p.coords.longitude, speed: (p.coords.speed || 0) * 3.6, heading: p.coords.heading };
    if (!meMarker) meMarker = L.circleMarker([me.lat, me.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#1e88e5', fillOpacity: 1 }).addTo(map);
    meMarker.setLatLng([me.lat, me.lng]);
    if (follow) map.setView([me.lat, me.lng], map.getZoom() < 15 ? 16 : map.getZoom());
    checkAlerts(); checkSteps();
  };
  try {
    if (Cap.Geolocation) {
      const perm = await Cap.Geolocation.requestPermissions();
      if (perm.location === 'denied') notify('Activa el permiso de ubicación en Ajustes → Apps → RutaPA');
      Cap.Geolocation.watchPosition({ enableHighAccuracy: true }, (p, err) => { if (p) onPos(p); });
    } else navigator.geolocation.watchPosition(onPos, console.warn, { enableHighAccuracy: true });
  } catch (e) { notify('No se pudo iniciar el GPS: ' + (e.message || e)); }
}
map.on('dragstart', () => follow = false);

/* ---------- Datos desde GitHub ---------- */
const RAW = `https://raw.githubusercontent.com/${cfg.GITHUB_REPO}/${cfg.BRANCH}/www/`;
const API = `https://api.github.com/repos/${cfg.GITHUB_REPO}`;
const gh = () => ({ Accept: 'application/vnd.github+json', ...(cfg.GITHUB_TOKEN ? { Authorization: 'Bearer ' + cfg.GITHUB_TOKEN } : {}) });
async function getJSON(name) { // primero GitHub (siempre al día), si falla el archivo empaquetado
  try { const r = await fetch(RAW + name + '?t=' + Math.floor(Date.now() / 300000)); if (r.ok) return await r.json(); } catch (e) {}
  return await (await fetch(name)).json();
}

/* ---------- Reportes (Issues de GitHub) ---------- */
const HOURS = { policia: 1, accidente: 2, trafico: 1, peligro: 3, cerrada: 6, obstaculo: 2, inundacion: 4, bache: 72, radar: 72 };
function icon(t) { return L.divIcon({ html: TYPES[t]?.e || '❗', className: 'emoji', iconSize: [32, 32] }); }
function drawReport(r) {
  reports[r.id] = r;
  reportMarkers[r.id]?.remove();
  const m = L.marker([r.lat, r.lng], { icon: icon(r.type) }).addTo(map);
  m.on('click', () => m.bindPopup(`<b>${TYPES[r.type]?.n}</b><br>${r.fixed ? 'Radar fijo' : 'Hace ' + Math.round((Date.now() - r.t) / 60000) + ' min'}` +
    (!r.fixed && cfg.GITHUB_TOKEN ? `<br><button onclick="gone(${r.id})">Ya no está</button>` : '')).openPopup());
  reportMarkers[r.id] = m;
}
async function loadReports() {
  const keep = {};
  try { // radares fijos del repo
    const rd = await getJSON('radares.json');
    (rd.radares || []).forEach((x, i) => { keep['r' + i] = { id: 'r' + i, type: 'radar', lat: x.lat, lng: x.lng, fixed: true }; });
  } catch (e) {}
  try { // reportes de usuarios = issues abiertos con etiqueta "reporte"
    const res = await fetch(`${API}/issues?state=open&labels=reporte&per_page=100`, { headers: gh() });
    if (res.ok) (await res.json()).forEach(is => {
      try {
        const d = JSON.parse(is.body), t = new Date(is.created_at).getTime();
        if (Date.now() - t < (HOURS[d.t] || 2) * 3600e3) keep[is.number] = { id: is.number, type: d.t, lat: d.lat, lng: d.lng, t };
      } catch (e) {}
    });
  } catch (e) {}
  Object.keys(reports).forEach(id => { if (!keep[id]) { reportMarkers[id]?.remove(); delete reports[id]; delete reportMarkers[id]; } });
  Object.values(keep).forEach(drawReport);
}
setInterval(loadReports, 45000);
window.gone = async id => {
  await fetch(`${API}/issues/${id}`, { method: 'PATCH', headers: gh(), body: JSON.stringify({ state: 'closed' }) });
  map.closePopup(); loadReports();
};
function checkAlerts() {
  if (!me) return;
  Object.values(reports).forEach(r => {
    const d = dist(me.lat, me.lng, r.lat, r.lng), k = String(r.id);
    if (d < ALERT_RADIUS && !announced.has(k)) { announced.add(k); notify(`Atención: ${TYPES[r.type]?.n} a ${Math.round(d / 10) * 10} metros`); }
    if (d > ALERT_RADIUS * 2) announced.delete(k);
  });
}
function openReport() {
  if (!cfg.GITHUB_TOKEN) return notify('Para enviar reportes configura GITHUB_TOKEN en config.js');
  if (!me) return notify('Esperando señal GPS…');
  $('sheet').innerHTML = '<h3>¿Qué quieres reportar?</h3><div class="grid">' +
    Object.entries(TYPES).map(([k, v]) => `<button onclick="sendReport('${k}')">${v.e}<small>${v.n}</small></button>`).join('') + '</div>';
  $('sheet').classList.remove('hidden');
}
window.sendReport = async type => {
  $('sheet').classList.add('hidden');
  const res = await fetch(`${API}/issues`, { method: 'POST', headers: gh(), body: JSON.stringify({
    title: 'reporte: ' + type, labels: ['reporte'], body: JSON.stringify({ t: type, lat: me.lat, lng: me.lng }) }) });
  notify(res.ok ? '¡Gracias por reportar!' : 'No se pudo enviar el reporte');
  if (res.ok) loadReports();
};

/* ---------- Tráfico en vivo (TomTom, opcional) ---------- */
let trafficTiles = null;
function setTraffic() {
  trafficTiles?.remove(); trafficTiles = null;
  if (!trafficOn) return;
  if (!cfg.TOMTOM_KEY) return notify('Tráfico: falta la clave TOMTOM_KEY (se agrega como secreto en GitHub)');
  let warned = false;
  trafficTiles = L.tileLayer(`https://api.tomtom.com/traffic/map/4/tile/flow/relative/{z}/{x}/{y}.png?key=${cfg.TOMTOM_KEY}`, { opacity: .85, maxZoom: 18, tileSize: 256 });
  trafficTiles.on('tileerror', () => { if (!warned) { warned = true; notify('TomTom rechazó la clave: revisa que tenga Traffic API activado'); } });
  let ok = false;
  trafficTiles.on('tileload', () => { if (!ok) { ok = true; notify('Capa de tráfico cargada. Acerca el mapa a una avenida grande para ver colores.'); } });
  trafficTiles.addTo(map);
}

/* ---------- Búsqueda y ruta ---------- */
async function search() {
  const q = $('q').value.trim(); if (!q) return;
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=pa&q=${encodeURIComponent(q)}`;
  const res = await (await fetch(u)).json();
  $('results').innerHTML = res.map((r, i) => `<div data-i="${i}">${r.display_name}</div>`).join('') || '<div>Sin resultados</div>';
  $('results').classList.remove('hidden');
  $('results').onclick = e => { const i = e.target.dataset.i; if (i !== undefined) { $('results').classList.add('hidden'); navigate(+res[i].lat, +res[i].lon); } };
}
const MAN = { 'turn left': 'gira a la izquierda', 'turn right': 'gira a la derecha', 'sharp left': 'gira cerrado a la izquierda', 'sharp right': 'gira cerrado a la derecha',
  'slight left': 'sigue ligeramente a la izquierda', 'slight right': 'sigue ligeramente a la derecha', 'straight': 'sigue recto', 'uturn': 'haz un retorno', 'roundabout': 'entra a la rotonda', 'arrive': 'has llegado a tu destino' };
async function navigate(lat, lng) {
  if (!me) return notify('Esperando señal GPS…');
  const u = `https://router.project-osrm.org/route/v1/driving/${me.lng},${me.lat};${lng},${lat}?overview=full&geometries=geojson&steps=true`;
  const j = await (await fetch(u)).json();
  if (!j.routes?.length) return notify('No encontré ruta');
  route = j.routes[0]; stepsDone.clear();
  routeLine?.remove(); destMarker?.remove();
  routeLine = L.geoJSON(route.geometry, { style: { color: '#1e88e5', weight: 7 } }).addTo(map);
  destMarker = L.marker([lat, lng]).addTo(map);
  map.fitBounds(routeLine.getBounds(), { padding: [40, 120] });
  $('info').innerHTML = `<span>${(route.distance / 1000).toFixed(1)} km · ${Math.round(route.duration / 60)} min</span><button id="stop">Salir</button>`;
  $('info').classList.remove('hidden');
  $('stop').onclick = () => { routeLine.remove(); destMarker.remove(); route = null; $('info').classList.add('hidden'); };
  follow = true; speak('Ruta lista. Buen viaje.');
}
function checkSteps() {
  if (!route || !me) return;
  route.legs[0].steps.forEach((s, i) => {
    const [lo, la] = s.maneuver.location;
    if (!stepsDone.has(i) && dist(me.lat, me.lng, la, lo) < 80) {
      stepsDone.add(i);
      const t = s.maneuver.type === 'roundabout' ? 'roundabout' : (s.maneuver.modifier || s.maneuver.type);
      speak(`${MAN[s.maneuver.type === 'arrive' ? 'arrive' : t] || 'continúa'}${s.name ? ' en ' + s.name : ''}`);
    }
  });
}

/* ---------- Buses (Metro Bus) ---------- */
async function openBus() {
  const d = await getJSON('metrobus.json');
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
  const toM = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const next = r => {
    if (!r.primera || !r.ultima || !r.frecuencia_min) return 'Horario sin confirmar';
    const f = toM(r.primera), l = toM(r.ultima);
    if (mins > l) return 'Fuera de servicio';
    const m = mins < f ? f : f + Math.ceil((mins - f) / r.frecuencia_min) * r.frecuencia_min;
    return m > l ? 'Fuera de servicio' : `Próximo: ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} (en ${m - mins} min)`;
  };
  const draw = q => d.rutas.filter(r => (r.codigo + ' ' + r.nombre).toLowerCase().includes(q.toLowerCase())).map(r =>
    `<div class="row"><b>${r.codigo} · ${r.nombre}</b>${r.primera ? `<small>${r.primera} – ${r.ultima} · cada ${r.frecuencia_min} min</small>` : ''}<b>${next(r)}</b></div>`).join('') || '<div class="row">Sin resultados</div>';
  $('sheet').innerHTML = `<h3>🚌 Buscar ruta</h3><div class="warn">${d.aviso || ''}</div><input id="bq" placeholder="Código o lugar (ej. T060, Albrook)"><div id="bl">${draw('')}</div>
    <button class="btn" onclick="document.getElementById('sheet').classList.add('hidden')">Cerrar</button>`;
  $('bq').oninput = e => $('bl').innerHTML = draw(e.target.value);
  $('sheet').classList.remove('hidden');
}

/* ---------- Auto-actualización (GitHub Releases) ---------- */
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };
async function checkUpdate() {
  try {
    const r = await (await fetch(`https://api.github.com/repos/${cfg.GITHUB_REPO}/releases/latest`)).json();
    const v = (r.tag_name || '').replace(/^v/, ''), apk = (r.assets || []).find(a => a.name.endsWith('.apk'));
    if (apk && newer(v, cfg.VERSION)) {
      $('update').innerHTML = `Nueva versión ${v} disponible <button id="upd">Actualizar</button>`;
      $('update').classList.remove('hidden');
      $('upd').onclick = () => Cap.Browser ? Cap.Browser.open({ url: apk.browser_download_url }) : window.open(apk.browser_download_url);
    }
  } catch (e) { console.warn('update check', e); }
}
setInterval(checkUpdate, 6 * 3600e3);

/* ---------- Botones ---------- */
$('go').onclick = search; $('q').onkeydown = e => e.key === 'Enter' && search();
$('bReport').onclick = openReport; $('bBus').onclick = openBus;
$('bTraffic').onclick = () => { trafficOn = !trafficOn; $('bTraffic').classList.toggle('on', trafficOn); setTraffic(); };
$('bNight').onclick = () => { const n = document.body.classList.toggle('night'); n ? (map.removeLayer(tileDay), tileNight.addTo(map)) : (map.removeLayer(tileNight), tileDay.addTo(map)); };
map.on('click', () => { $('sheet').classList.add('hidden'); $('results').classList.add('hidden'); });
if (new Date().getHours() >= 19 || new Date().getHours() < 5) $('bNight').click();

startGPS(); loadReports(); setTraffic(); checkUpdate();

$('ver').textContent = 'v' + cfg.VERSION;
