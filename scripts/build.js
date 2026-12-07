const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '..', 'www', 'lib');
fs.mkdirSync(out, { recursive: true });
const nm = path.join(__dirname, '..', 'node_modules');
fs.copyFileSync(path.join(nm, 'leaflet/dist/leaflet.js'), path.join(out, 'leaflet.js'));
fs.copyFileSync(path.join(nm, 'leaflet/dist/leaflet.css'), path.join(out, 'leaflet.css'));
fs.cpSync(path.join(nm, 'leaflet/dist/images'), path.join(out, 'images'), { recursive: true });
console.log('Librerías copiadas a www/lib');
