// Leaflet map drawn like a nautical chart. Coastlines come from a file on this
// computer (world-atlas, Natural Earth data), so the map works without internet.
import { html, time, position } from './core.js';

const L = window.L;
export const colors = {
  High: '#dc3c3d', Medium: '#d98a00', Low: '#12303d', zone: '#a81f6b', track: '#0f5f80',
};
let atlas = null;

// Names written on the map: [text, latitude, longitude, is sea]
const places = [
  ['Arabian Sea', 16.5, 64.5, true], ['Gulf of Oman', 24.6, 59.3, true], ['Persian Gulf', 27, 51.2, true], ['Gulf of Aden', 12.3, 47.6, true],
  ['Laccadive Sea', 7.6, 75, true], ['Bay of Bengal', 13.5, 86, true], ['Indian Ocean', 3, 68, true],
  ['Pakistan', 28, 65.5], ['India', 21.5, 77], ['Iran', 30.5, 56.5], ['Oman', 20.7, 56.6], ['Yemen', 15.8, 47.6], ['Saudi Arabia', 23, 46], ['Somalia', 7, 47.5], ['Sri Lanka', 7.6, 80.7],
];

const coastal = new Set(['Pakistan', 'India', 'Iran', 'Oman', 'Yemen', 'United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Bahrain', 'Kuwait', 'Iraq', 'Somalia', 'Somaliland', 'Djibouti', 'Sri Lanka', 'Maldives']);

function drawGrid(map) {
  const lines = [];
  for (let lat = -60; lat <= 75; lat += 5) lines.push([[lat, -180], [lat, 180]]);
  for (let lon = -180; lon <= 180; lon += 5) lines.push([[-60, lon], [75, lon]]);
  L.polyline(lines, { pane: 'grid', renderer: L.canvas({ pane: 'grid' }), interactive: false, color: '#a9c9d6', weight: 0.7 }).addTo(map);
  for (const [name, lat, lon, sea] of places) {
    L.marker([lat, lon], { pane: 'names', interactive: false, keyboard: false, icon: L.divIcon({ className: `place ${sea ? 'sea-name' : ''}`, html: String(html`<span>${name}</span>`), iconSize: [0, 0] }) }).addTo(map);
  }
}

export function createMap(element, options = {}) {
  const map = L.map(element, {
    center: [18.5, 63.5], zoom: 5, minZoom: 3, maxZoom: 11, zoomSnap: 0.5, preferCanvas: true, attributionControl: false,
    maxBounds: [[-60, -180], [75, 180]], ...options,
  });
  for (const [name, order] of [['grid', 210], ['shallow', 230], ['land', 250], ['names', 260]]) {
    map.createPane(name).style.zIndex = order;
    map.getPane(name).style.pointerEvents = 'none';
  }
  drawGrid(map);
  L.control.scale({ imperial: false }).addTo(map);
  const shallow = L.canvas({ pane: 'shallow', padding: 0.3 });
  atlas ??= fetch('/lib/atlas/countries-10m.json').then((r) => {
    if (!r.ok) throw new Error('Map data missing');
    return r.json();
  }).then((topology) => window.topojson.feature(topology, topology.objects.countries));
  atlas.then((countries) => {
    if (!element.isConnected) return;
    // paler water along the coasts of this region
    const near = { ...countries, features: countries.features.filter((f) => coastal.has(f.properties.name)) };
    for (const [weight, color] of [[22, '#d3e8f0'], [9, '#e2f1f5']]) {
      L.geoJSON(near, { pane: 'shallow', interactive: false, renderer: shallow, style: { color, weight, fill: false, lineJoin: 'round' } }).addTo(map);
    }
    L.geoJSON(countries, {
      pane: 'land', interactive: false, renderer: L.canvas({ pane: 'land', padding: 0.3 }),
      style: { color: '#b9aa7c', weight: 0.8, fillColor: '#f0e8cf', fillOpacity: 1 },
    }).addTo(map);
  }).catch(() => { atlas = null; });
  // the panel may still be settling when the map is created
  requestAnimationFrame(() => map.invalidateSize());
  return map;
}

export function addZones(map, zones, { labels = true } = {}) {
  return L.layerGroup(zones.map((z) => {
    const box = L.rectangle([[z.min_lat, z.min_lon], [z.max_lat, z.max_lon]], {
      color: colors.zone, weight: 1.5, dashArray: '6 4', fillColor: colors.zone, fillOpacity: 0.09,
    });
    const text = html`<b>${z.name}</b><br>${z.zone_type}<br>Silence allowed: ${z.max_silence_hours} h`;
    return box.bindTooltip(String(text), { sticky: true });
  })).addTo(map);
}

export function addPorts(map, ports) {
  return L.layerGroup(ports.map((p) => L.circleMarker([p.latitude, p.longitude], {
    radius: 4, color: '#12303d', weight: 1.5, fillColor: '#fff', fillOpacity: 1,
  }).bindTooltip(String(html`Port of <b>${p.name}</b>`)))).addTo(map);
}

export function addEncounters(map, encounters) {
  return L.layerGroup(encounters.map((e) => L.circleMarker([e.latitude, e.longitude], {
    radius: 9, weight: 2, color: colors.zone, fillColor: colors.zone, fillOpacity: e.signal_off_flag ? 0.45 : 0,
  }).bindTooltip(String(html`<b>${e.vessel_a}</b> met <b>${e.vessel_b}</b><br>${time(e.start_time)}, ${e.duration_hours} h
    <br>${e.signal_off_flag ? 'A tracker was off' : 'Both trackers on'}`)))).addTo(map);
}

// Hull seen from above, pointing where the ship is heading. Dashed outline = tracker off.
function shipShape(risk, dark, heading = 0) {
  const color = colors[risk] || colors.Low;
  return html`<svg class="ship ${dark ? 'off' : ''}" width="30" height="30" viewBox="0 0 30 30" style="transform:rotate(${Number(heading) || 0}deg)">
    <path d="M15 2c4 4.5 5 8 5 12v11q0 2-2 2h-6q-2 0-2-2V14c0-4 1-7.5 5-12z" fill="${dark ? '#fff' : color}" stroke="${dark ? color : '#fff'}" stroke-width="${dark ? 2 : 1.5}" ${dark ? 'stroke-dasharray=3' : ''}/>
    ${!dark && html`<path d="M12.5 20h5v4h-5zM15 7v8" fill="#ffffffd9" stroke="#ffffff99" stroke-width="1"/>`}</svg>`;
}
export function shipIcon({ heading, risk_level: risk, is_dark: dark }) {
  return L.divIcon({ html: String(shipShape(risk, dark, heading)), className: '', iconSize: [30, 30], iconAnchor: [15, 15] });
}

// The same hull for the legends
export const shipKey = (risk, dark = false) => html`<span class="ship-key">${shipShape(risk, dark)}</span>`;

export function addShip(layer, vessel) {
  return L.marker([vessel.latitude, vessel.longitude], { icon: shipIcon(vessel), title: vessel.name, alt: vessel.name })
    .bindTooltip(String(html`<b>${vessel.name}</b><br>${vessel.type_name}, ${vessel.flag_country}<br>Risk ${vessel.risk_score} (${vessel.risk_level})
      <br>${vessel.is_dark ? 'Tracker off since' : 'Last seen'} ${time(vessel.ping_time)}<br>${position(vessel.latitude, vessel.longitude)}`))
    .on('click', () => { location.hash = `#/vessels/${vessel.vessel_id}`; })
    .addTo(layer);
}

// Sailed route, with every silent stretch drawn as a dashed line
export function addTrack(map, pings, gaps) {
  const silentAfter = new Set(gaps.map((g) => g.gap_start));
  const layer = L.featureGroup().addTo(map);
  let part = [];
  const flush = () => {
    if (part.length > 1) L.polyline(part, { color: colors.track, weight: 2 }).addTo(layer);
    part = [];
  };
  for (const ping of pings) {
    part.push([ping.latitude, ping.longitude]);
    if (silentAfter.has(ping.ping_time)) flush();
  }
  flush();
  for (const gap of gaps) {
    const text = html`Tracker off for ${gap.duration_hours ? `${gap.duration_hours} h` : 'an unknown time, still silent'}
      <br>From ${time(gap.gap_start)}${gap.zone_name && html`<br>${gap.zone_name}`}`;
    const dots = { radius: 5, color: colors.High, weight: 2, fillColor: '#fff', fillOpacity: 1 };
    if (gap.end_lat !== null) {
      L.polyline([[gap.start_lat, gap.start_lon], [gap.end_lat, gap.end_lon]], { color: colors.High, weight: 3, dashArray: '4 6' })
        .bindTooltip(String(text)).addTo(layer);
      L.circleMarker([gap.end_lat, gap.end_lon], dots).bindTooltip(String(text)).addTo(layer);
    }
    L.circleMarker([gap.start_lat, gap.start_lon], dots).bindTooltip(String(text)).addTo(layer);
  }
  if (pings.length) map.fitBounds(layer.getBounds(), { padding: [30, 30], maxZoom: 9 });
  return layer;
}
export { L };
