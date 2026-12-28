// Leaflet map with two looks: satellite picture (NASA Blue Marble) and nautical
// chart (coastlines from Natural Earth). Both are stored on this computer, so the
// map works without internet.
import { html, time, position } from './core.js';
import { icon } from './icons.js';
import { flag, shipFile, zoneSign, zoneColor, zoneMeaning } from './visuals.js';

const L = window.L;
export const colors = { High: '#ff4d4f', Medium: '#ffb020', Low: '#4fd1a5', encounter: '#a81f6b', track: '#39b6ea' };
let atlas = null;

// Names written on the map: [text, latitude, longitude, is sea]
const places = [
  ['Arabian Sea', 16.5, 64.5, true], ['Gulf of Oman', 24.6, 59.3, true], ['Persian Gulf', 27, 51.2, true], ['Gulf of Aden', 12.3, 47.6, true],
  ['Laccadive Sea', 7.6, 75, true], ['Bay of Bengal', 13.5, 86, true], ['Indian Ocean', 3, 68, true],
  ['Pakistan', 28, 65.5], ['India', 21.5, 77], ['Iran', 30.5, 56.5], ['Oman', 20.7, 56.6], ['Yemen', 15.8, 47.6], ['Saudi Arabia', 23, 46], ['Somalia', 7, 47.5], ['Sri Lanka', 7.6, 80.7],
];
const coastal = new Set(['Pakistan', 'India', 'Iran', 'Oman', 'Yemen', 'United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Bahrain', 'Kuwait', 'Iraq', 'Somalia', 'Somaliland', 'Djibouti', 'Sri Lanka', 'Maldives', 'Kenya']);

function drawBackground(map, element) {
  L.imageOverlay('/img/world-satellite.jpg', [[-60, -180], [75, 180]], { pane: 'satellite' }).addTo(map);
  L.imageOverlay('/img/sea-satellite.jpg', [[-14, 28], [38, 102]], { pane: 'satellite' }).addTo(map);
  const lines = [];
  for (let lat = -60; lat <= 75; lat += 5) lines.push([[lat, -180], [lat, 180]]);
  for (let lon = -180; lon <= 180; lon += 5) lines.push([[-60, lon], [75, lon]]);
  L.polyline(lines, { pane: 'grid', renderer: L.canvas({ pane: 'grid' }), interactive: false, color: '#a9c9d6', weight: 0.7 }).addTo(map);
  for (const [name, lat, lon, sea] of places) {
    L.marker([lat, lon], { pane: 'names', interactive: false, keyboard: false, icon: L.divIcon({ className: `place ${sea ? 'sea-name' : ''}`, html: String(html`<span>${name}</span>`), iconSize: [0, 0] }) }).addTo(map);
  }
  atlas ??= fetch('/lib/atlas/countries-10m.json').then((r) => {
    if (!r.ok) throw new Error('Map data missing');
    return r.json();
  }).then((topology) => window.topojson.feature(topology, topology.objects.countries));
  atlas.then((countries) => {
    if (!element.isConnected) return;
    const near = { ...countries, features: countries.features.filter((f) => coastal.has(f.properties.name)) };
    // paler water along the coasts of the chart, a thin coastline on the satellite picture
    const shallow = L.canvas({ pane: 'shallow', padding: 0.3 });
    for (const [weight, color] of [[22, '#d3e8f0'], [9, '#e2f1f5']]) {
      L.geoJSON(near, { pane: 'shallow', interactive: false, renderer: shallow, style: { color, weight, fill: false, lineJoin: 'round' } }).addTo(map);
    }
    L.geoJSON(countries, { pane: 'land', interactive: false, renderer: L.canvas({ pane: 'land', padding: 0.3 }), style: { color: '#b9aa7c', weight: 0.8, fillColor: '#f0e8cf', fillOpacity: 1 } }).addTo(map);
    L.geoJSON(near, { pane: 'coast', interactive: false, renderer: L.canvas({ pane: 'coast', padding: 0.3 }), style: { color: '#fff3cf', weight: 0.9, opacity: 0.55, fill: false } }).addTo(map);
  }).catch(() => { atlas = null; });
}

// Buttons: satellite or chart, and the whole region again
const Looks = L.Control.extend({
  options: { position: 'topright' },
  onAdd(map) {
    const box = L.DomUtil.create('div', 'map-looks');
    box.innerHTML = String(html`<button type="button" data-look="satellite">Satellite</button><button type="button" data-look="chart">Chart</button><button type="button" data-home>Whole region</button>`);
    const set = (look) => {
      map.getContainer().classList.toggle('satellite', look === 'satellite');
      box.querySelectorAll('[data-look]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.look === look));
      try { localStorage.setItem('map-look', look); } catch { /* private window */ }
    };
    let saved = null;
    try { saved = localStorage.getItem('map-look'); } catch { /* private window */ }
    set(saved === 'chart' ? 'chart' : 'satellite');
    L.DomEvent.disableClickPropagation(box);
    box.onclick = (e) => {
      if (e.target.dataset.look) set(e.target.dataset.look);
      if ('home' in e.target.dataset) map.flyTo(map.home.center, map.home.zoom, { duration: 0.6 });
    };
    return box;
  },
});

export function createMap(element, options = {}) {
  const map = L.map(element, {
    center: [17, 63.5], zoom: 5, minZoom: 3, maxZoom: 11, zoomSnap: 0.5, attributionControl: true,
    maxBounds: [[-60, -180], [75, 180]], ...options,
  });
  map.attributionControl.setPrefix('').addAttribution('Satellite picture: NASA Blue Marble. Coastlines: Natural Earth');
  map.home = { center: map.getCenter(), zoom: map.getZoom() };
  for (const [name, order] of [['satellite', 205], ['grid', 210], ['shallow', 230], ['land', 250], ['coast', 255], ['names', 260]]) {
    map.createPane(name).style.zIndex = order;
    map.getPane(name).style.pointerEvents = 'none';
  }
  drawBackground(map, element);
  map.addControl(new Looks());
  L.control.scale({ imperial: false }).addTo(map);
  // symbols grow when the map is closer
  const scale = () => element.style.setProperty('--zoom', Math.min(2, Math.max(0.62, 0.62 + (map.getZoom() - 4) * 0.21)).toFixed(2));
  map.on('zoomend', scale);
  scale();
  // the panel may still be settling when the map is created
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(element);
  return map;
}

const sign = (content, className, size) => L.divIcon({ html: String(content), className: `map-sign ${className}`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

// Zone: striped box in the colour of its type, with its sign in the middle
export function addZones(map, zones, { onSelect } = {}) {
  return L.layerGroup(zones.flatMap((z) => {
    const color = zoneColor(z.zone_type);
    const { title, rule } = zoneMeaning(z.zone_type);
    const text = String(html`<b>${z.name}</b><br>${z.zone_type}: ${title.toLowerCase()}<br>${rule}<br>A tracker may be silent for ${z.max_silence_hours} h`);
    const parts = [
      L.rectangle([[z.min_lat, z.min_lon], [z.max_lat, z.max_lon]], { color, weight: 2, dashArray: '7 4', fillColor: color, fillOpacity: 0.32 }),
      L.marker([(z.min_lat + z.max_lat) / 2, (z.min_lon + z.max_lon) / 2], { icon: sign(zoneSign(z.zone_type), 'zone', 30), alt: z.name, zIndexOffset: -500 }),
    ];
    return parts.map((p) => (onSelect ? p.on('click', () => onSelect(z)) : p).bindTooltip(text, { sticky: p instanceof L.Rectangle }));
  })).addTo(map);
}

export function addPorts(map, ports, { onSelect } = {}) {
  return L.layerGroup(ports.map((p) => L.marker([p.latitude, p.longitude], { icon: sign(icon('ports'), 'port', 20), alt: `Port of ${p.name}`, zIndexOffset: -200 })
    .bindTooltip(String(html`${flag(p.country)} Port of <b>${p.name}</b>${p.country && html`, ${p.country}`}`))
    .on('click', () => (onSelect ? onSelect(p) : import('./port-card.js').then((m) => m.openPort(p)))))).addTo(map);
}

// Encounter: two ships side by side, red with a crossed-out signal if a tracker was off
const pair = html`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 6c3 3 3.5 6 3.5 8v9q0 2-1.5 2H9q-1.5 0-1.5-2v-9c0-2 .5-5 3.5-8zM21 26c-3-3-3.5-6-3.5-8V9q0-2 1.5-2h4q1.5 0 1.5 2v9c0 2-.5 5-3.5 8z" fill="#fff"/></svg>`;
export const encounterSign = (off) => html`<span class="encounter-sign ${off ? 'off' : ''}">${pair}</span>`;
export function addEncounters(map, encounters, { onSelect } = {}) {
  return L.layerGroup(encounters.map((e) => {
    const marker = L.marker([e.latitude, e.longitude], { icon: sign(encounterSign(e.signal_off_flag), 'encounter', 28), alt: `${e.vessel_a} met ${e.vessel_b}` })
      .bindTooltip(String(html`<b>${e.vessel_a}</b> met <b>${e.vessel_b}</b><br>${time(e.start_time)}, for ${e.duration_hours} h
        <br>${e.signal_off_flag ? 'A tracker was off during the meeting' : 'Both trackers were on'}`));
    return onSelect ? marker.on('click', () => onSelect(e)) : marker;
  })).addTo(map);
}

// ---- Ships: the 3D model seen from above, pointing where the ship is heading ----
const shipPicture = (v) => html`<div class="ship ${v.is_dark ? 'off' : ''} ${v.speed_knots > 0.5 && !v.is_dark ? 'sailing' : ''} ${v.selected ? 'selected' : ''}" style="--risk:${colors[v.risk_level] || colors.Low}">
  <span class="ring"></span><div class="hull" style="transform:rotate(${(Number(v.heading) || 0) - 90}deg)"><i class="wake"></i><img src="${shipFile(v.type_name, 'top')}" alt=""></div>
  ${v.is_dark ? html`<span class="mark off">${icon('gaps')}</span>` : v.risk_level === 'High' ? html`<span class="mark">!</span>` : ''}</div>`;
export const shipText = (v) => String(html`${flag(v.flag_country)} <b>${v.name}</b><br>${v.type_name}, ${v.flag_country}<br>Risk ${v.risk_score} (${v.risk_level})
  <br>${v.is_dark ? 'Tracker off since' : 'Last seen'} ${time(v.ping_time)}<br>${position(v.latitude, v.longitude)}`);
export const shipIcon = (v) => sign(shipPicture(v), 'ship-marker', 44);

export function addShip(layer, vessel, onSelect) {
  return L.marker([vessel.latitude, vessel.longitude], { icon: shipIcon(vessel), alt: vessel.name, zIndexOffset: 500, riseOnHover: true })
    .bindTooltip(shipText(vessel))
    .on('click', () => (onSelect ? onSelect(vessel) : import('./ship-card.js').then((m) => m.openShip(vessel))))
    .addTo(layer);
}

// Legend of all symbols
export const mapLegend = html`<div class="legend map-legend">
  ${[['High', 'High risk'], ['Medium', 'Medium risk'], ['Low', 'Low risk']].map(([level, text]) => html`<span class="key"><i class="risk-key" style="--risk:${colors[level]}">${level === 'High' ? '!' : ''}</i>${text}</span>`)}
  <span class="key"><i class="risk-key dark"></i>Tracker off</span>
  ${['Military Zone', 'Marine Reserve', 'Exclusion Zone', 'Fishing Restricted'].map((type) => html`<span class="key">${zoneSign(type)}${type}</span>`)}
  <span class="key"><i class="port-key">${icon('ports')}</i>Port</span>
  <span class="key">${encounterSign(false)}Two ships met</span><span class="key">${encounterSign(true)}Met with a tracker off</span></div>`;

// Sailed route. Every silent stretch is a dashed red line.
export function addTrack(map, pings, gaps, { fit = true, color = colors.track, weight = 3 } = {}) {
  const silentAfter = new Set(gaps.map((g) => g.gap_start));
  const layer = L.featureGroup().addTo(map);
  let part = [];
  const flush = () => {
    if (part.length > 1) {
      L.polyline(part, { color: '#06222e', weight: weight + 2.5, opacity: 0.45, interactive: false }).addTo(layer);
      L.polyline(part, { color, weight, interactive: false }).addTo(layer);
    }
    part = [];
  };
  for (const ping of pings) {
    part.push([ping.latitude, ping.longitude]);
    if (silentAfter.has(ping.ping_time)) flush();
  }
  flush();
  for (const gap of gaps) {
    if (gap.end_lat === null) continue;
    L.polyline([[gap.start_lat, gap.start_lon], [gap.end_lat, gap.end_lon]], { color: colors.High, weight: weight + 1, dashArray: '3 8' })
      .bindTooltip(String(html`Tracker off for ${gap.duration_hours} h<br>From ${time(gap.gap_start)}${gap.zone_name && html`<br>${gap.zone_name}`}`), { sticky: true }).addTo(layer);
  }
  if (fit && pings.length) map.fitBounds(layer.getBounds(), { padding: [40, 40], maxZoom: 9 });
  return layer;
}
export { L };
