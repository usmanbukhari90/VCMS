import { html, show, $, api, can, pageHead, table, day, vesselLink, recordDialog, deleteDialog, editColumn } from '../core.js';
import { createMap, addZones, L } from '../map.js';

export default async function zones(page, { reload }) {
  const [rows, incursions] = await Promise.all([api('/zones'), api('/incursions')]);
  const edit = can('Analyst');
  show(page, html`${pageHead('Protected zones', 'Each zone is a box on the map with its own limit for silent trackers.', edit && html`<button class="btn primary" id="add">Add zone</button>`)}
    <section class="panel"><div class="map" style="height:380px"></div>${edit && html`<p class="hint" style="margin-top:8px">To draw a new zone, hold Shift and drag a box on the map.</p>`}</section>
    <section class="panel" id="list"></section>
    <section class="panel"><h2>Vessels seen inside zones</h2><p class="hint">A violation is any presence in an exclusion or military zone, or a fishing vessel slower than 5 knots in a reserve.</p><div id="incursions"></div></section>`);

  const editZone = (r = {}) => recordDialog({
    noun: 'zone', path: '/zones', id: r.zone_id, after: reload,
    fields: [
      { name: 'name', label: 'Name', value: r.name, required: true, full: true },
      { name: 'zone_type', label: 'Type', type: 'select', options: ['Marine Reserve', 'Exclusion Zone', 'Fishing Restricted', 'Military Zone'], value: r.zone_type, required: true },
      { name: 'max_silence_hours', label: 'Silence allowed (hours)', type: 'number', value: r.max_silence_hours ?? 2, required: true },
      { name: 'min_lat', label: 'South edge (latitude)', type: 'number', value: r.min_lat, required: true },
      { name: 'max_lat', label: 'North edge (latitude)', type: 'number', value: r.max_lat, required: true },
      { name: 'min_lon', label: 'West edge (longitude)', type: 'number', value: r.min_lon, required: true },
      { name: 'max_lon', label: 'East edge (longitude)', type: 'number', value: r.max_lon, required: true },
    ],
  });
  table($('#list'), {
    rows,
    columns: [
      { key: 'name', label: 'Zone', cell: (r) => html`<b>${r.name}</b>` },
      { key: 'zone_type', label: 'Type' },
      { key: 'min_lat', label: 'Latitude', nowrap: true, cell: (r) => `${r.min_lat} to ${r.max_lat}` },
      { key: 'min_lon', label: 'Longitude', nowrap: true, cell: (r) => `${r.min_lon} to ${r.max_lon}` },
      { key: 'max_silence_hours', label: 'Silence allowed', num: true, cell: (r) => `${r.max_silence_hours} h` },
      { key: 'gaps', label: 'Signal gaps', num: true },
      ...(edit ? [editColumn(editZone, (r) => deleteDialog({ noun: 'zone', name: r.name, path: `/zones/${r.zone_id}`, after: reload }))] : []),
    ],
  });
  table($('#incursions'), {
    rows: incursions,
    pageSize: 10,
    empty: 'No vessel was seen inside a zone.',
    columns: [
      { key: 'incursion_date', label: 'Day', nowrap: true, cell: (r) => day(r.incursion_date) },
      { key: 'vessel_name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.vessel_name) },
      { key: 'zone_name', label: 'Zone', cell: (r) => html`<span class="tag zone">${r.zone_name}</span>` },
      { key: 'min_speed', label: 'Slowest speed', num: true, cell: (r) => (r.min_speed === null ? '' : `${r.min_speed} kn`) },
      { key: 'is_violation', label: 'Violation', cell: (r) => (Number(r.is_violation) ? html`<span class="badge high"><i></i>Yes</span>` : 'No') },
    ],
  });

  const map = createMap($('.map', page), { boxZoom: false });
  addZones(map, rows);
  if (!edit) return;
  $('#add').onclick = () => editZone();
  let start = null;
  let box = null;
  map.on('mousedown', (e) => {
    if (!e.originalEvent.shiftKey) return;
    map.dragging.disable();
    start = e.latlng;
    box = L.rectangle([start, start], { color: '#a81f6b', weight: 2 }).addTo(map);
  });
  map.on('mousemove', (e) => { if (start) box.setBounds([start, e.latlng]); });
  map.on('mouseup', () => {
    if (!start) return;
    const b = box.getBounds();
    start = null;
    box.remove();
    map.dragging.enable();
    if (b.getNorth() - b.getSouth() < 0.01 || b.getEast() - b.getWest() < 0.01) return;
    const round = (v) => Number(v.toFixed(3));
    editZone({ min_lat: round(b.getSouth()), max_lat: round(b.getNorth()), min_lon: round(b.getWest()), max_lon: round(b.getEast()) });
  });
}
