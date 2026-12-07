import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './style.css';
import { createClient } from '@supabase/supabase-js';
import { Geolocation } from '@capacitor/geolocation';
import { registerPlugin, Capacitor } from '@capacitor/core';

const SB_URL = import.meta.env.VITE_SUPABASE_URL;
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const REPO = import.meta.env.VITE_GITHUB_REPO; // "usuario/repo"
const sb = SB_URL ? createClient(SB_URL, SB_KEY) : null;
const AppUpdate = registerPlugin('AppUpdate');
const $ = s => document.querySelector(s);
let deviceId = localStorage.getItem('dev');
if (!deviceId) { deviceId = crypto.randomUUID(); localStorage.setItem('dev', deviceId); }

const toast = t => { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; setTimeout(() => e.style.display = 'none', 2500); };
const speak = t => { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} };
const dist = (a, b) => { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const fmt = m => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';

// ---------- Mapa ----------
const map = L.map('map', { zoomControl: false }).setView([8.9824, -79.5199], 14);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
let pos = null, meMarker, follow = true;
map.on('dragstart', () => follow = false);
$('#loc').onclick = () => { follow = true; if (pos) map.setView(pos, 17); };
map.on('contextmenu', e => goTo([e.latlng.lat, e.latlng.lng])); // mantener pulsado = destino

async function startGPS() {
  try { await Geolocation.requestPermissions(); } catch (e) {}
  Geolocation.watchPosition({ enableHighAccuracy: true }, p => {
    if (!p) return;
    pos = [p.coords.latitude, p.coords.longitude];
    if (!meMarker) meMarker = L.marker(pos, { icon: L.divIcon({ className: 'me', iconSize: [22, 22] }) }).addTo(map);
    meMarker.setLatLng(pos);
    if (follow) map.setView(pos, Math.max(map.getZoom(), 16));
    $('#speed').textContent = p.coords.speed ? Math.round(p.coords.speed * 3.6) : 0;
    onMove();
  });
}

// ---------- Rutas (OSRM) ----------
const MOD = { left: 'a la izquierda', right: 'a la derecha', 'slight left': 'ligeramente a la izquierda', 'slight right': 'ligeramente a la derecha', 'sharp left': 'cerrado a la izquierda', 'sharp right': 'cerrado a la derecha' };
function stepText(s) {
  const m = s.maneuver, n = s.name ? ` por ${s.name}` : '';
  if (m.type === 'arrive') return 'Has llegado a tu destino';
  if (m.type === 'roundabout' || m.type === 'rotary') return `Entra en la rotonda y toma la salida${n}`;
  if (m.modifier === 'uturn') return 'Haz un cambio de sentido';
  if (m.type === 'continue' || m.modifier === 'straight') return `Continúa recto${n}`;
  return `Gira ${MOD[m.modifier] || ''}${n}`;
}
let line, coords = [], steps = [], si = 1, dest = null, lastReroute = 0;

async function geocode(q) {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
  const j = await r.json(); return j[0] && [+j[0].lat, +j[0].lon];
}
async function goTo(d) {
  if (!pos) return toast('Esperando GPS…');
  dest = d;
  try {
    const u = `https://router.project-osrm.org/route/v1/driving/${pos[1]},${pos[0]};${d[1]},${d[0]}?overview=full&geometries=geojson&steps=true`;
    const j = await (await fetch(u)).json();
    if (!j.routes?.length) return toast('No se encontró ruta');
    const r = j.routes[0];
    coords = r.geometry.coordinates.map(c => [c[1], c[0]]);
    if (line) line.remove();
    line = L.polyline(coords, { color: '#1a73e8', weight: 7 }).addTo(map);
    steps = r.legs[0].steps; si = Math.min(1, steps.length - 1);
    $('#nav').hidden = false; follow = true;
    speak(`Ruta lista. ${fmt(r.distance)}, ${Math.round(r.duration / 60)} minutos.`);
    onMove();
  } catch (e) { toast('Error calculando ruta'); }
}
function stopRoute() { dest = null; steps = []; coords = []; if (line) line.remove(); $('#nav').hidden = true; }
$('#stop').onclick = stopRoute;
$('#go').onclick = async () => { const q = $('#q').value.trim(); if (!q) return; const d = await geocode(q); d ? goTo(d) : toast('Lugar no encontrado'); };

function onMove() {
  checkNearReports();
  if (!dest || !steps.length || !pos) return;
  const s = steps[si], d = dist(pos, [s.maneuver.location[1], s.maneuver.location[0]]);
  $('#turn').textContent = `${fmt(d)} · ${stepText(s)}`;
  let rest = d; for (let i = si + 1; i < steps.length; i++) rest += steps[i].distance;
  $('#info').textContent = `Restante: ${fmt(rest)}`;
  if (d < 30) { speak(stepText(s)); if (s.maneuver.type === 'arrive') { stopRoute(); return; } si = Math.min(si + 1, steps.length - 1); }
  else if (d < 250 && !s._said) { s._said = true; speak(`En ${Math.round(d / 10) * 10} metros, ${stepText(s)}`); }
  // fuera de ruta -> recalcular
  const off = Math.min(...coords.filter((_, i) => i % 3 === 0).map(c => dist(pos, c)));
  if (off > 100 && Date.now() - lastReroute > 10000) { lastReroute = Date.now(); toast('Recalculando…'); goTo(dest); }
}

// ---------- Reportes (Supabase) ----------
const TYPES = { police: ['🚓', 'Policía'], accident: ['💥', 'Accidente'], traffic: ['🚦', 'Tráfico'], hazard: ['⚠️', 'Peligro'], closed: ['⛔', 'Vía cerrada'] };
const markers = new Map(), announced = new Set();
Object.entries(TYPES).forEach(([k, [ic, nm]]) => {
  const b = document.createElement('button'); b.innerHTML = `<span>${ic}</span>${nm}`; b.onclick = () => sendReport(k); $('#bar').appendChild(b);
});
async function sendReport(type) {
  if (!sb) return toast('Supabase no configurado');
  if (!pos) return toast('Esperando GPS…');
  const { error } = await sb.from('reports').insert({ type, lat: pos[0], lng: pos[1], device_id: deviceId });
  toast(error ? 'Error al reportar' : '¡Gracias por reportar!');
}
function upsertReport(r) {
  if (r.gone >= 3 || Date.now() - new Date(r.created_at) > 2 * 3600e3) return removeReport(r.id);
  if (markers.has(r.id)) return;
  const m = L.marker([r.lat, r.lng], { icon: L.divIcon({ className: 'rep', html: TYPES[r.type][0], iconSize: [34, 34] }) }).addTo(map);
  m.bindPopup(() => { const mins = Math.round((Date.now() - new Date(r.created_at)) / 60000);
    const d = document.createElement('div'); d.innerHTML = `<b>${TYPES[r.type][1]}</b><br>hace ${mins} min<br>`;
    const b = document.createElement('button'); b.textContent = 'Ya no está'; b.onclick = async () => { await sb.rpc('report_gone', { rid: r.id }); m.closePopup(); toast('Gracias'); };
    d.appendChild(b); return d; });
  m._r = r; markers.set(r.id, m);
}
function removeReport(id) { const m = markers.get(id); if (m) { m.remove(); markers.delete(id); } }
function checkNearReports() {
  if (!pos) return;
  markers.forEach((m, id) => { if (!announced.has(id) && dist(pos, [m._r.lat, m._r.lng]) < 300) { announced.add(id); speak(`${TYPES[m._r.type][1]} reportado adelante`); } });
}
async function loadReports() {
  if (!sb) return;
  const since = new Date(Date.now() - 2 * 3600e3).toISOString();
  const { data } = await sb.from('reports').select('*').gt('created_at', since).lt('gone', 3).limit(500);
  markers.forEach((m, id) => { if (!data?.some(r => r.id === id)) removeReport(id); });
  (data || []).forEach(upsertReport);
}
if (sb) sb.channel('reports').on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, p => {
  if (p.eventType === 'DELETE') removeReport(p.old.id); else upsertReport(p.new);
}).subscribe();
setInterval(loadReports, 60000);

// ---------- Auto-actualización (GitHub Releases) ----------
let updating = false;
async function checkUpdate() {
  if (updating || !Capacitor.isNativePlatform() || !REPO) return;
  try {
    const cur = await AppUpdate.getVersion();
    const r = await (await fetch(`https://api.github.com/repos/${REPO}/releases/latest`)).json();
    const latest = parseInt(String(r.tag_name).replace(/\D/g, ''), 10);
    const apk = r.assets?.find(a => a.name.endsWith('.apk'));
    if (!apk || !(latest > cur.code)) return;
    updating = true;
    const box = $('#update'); box.hidden = false; box.textContent = 'Descargando actualización…';
    AppUpdate.addListener('progress', p => box.textContent = `Descargando actualización… ${p.percent}%`);
    await AppUpdate.downloadAndInstall({ url: apk.browser_download_url });
    box.textContent = 'Confirma la instalación para actualizar';
  } catch (e) {
    if (String(e.message || e).includes('permission')) toast('Permite "instalar apps desconocidas" para NaviGo y vuelve');
    $('#update').hidden = true;
  }
  updating = false;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
setInterval(checkUpdate, 30 * 60000);

startGPS(); loadReports(); checkUpdate();
