import { html, show, $, api, can, pageHead, table, day, recordDialog, deleteDialog, editColumn } from '../core.js';
import { shipCell, zoneSign, zoneTag, zoneTypes, zoneMeaning } from '../visuals.js';
import { createMap, addZones, addPorts, L } from '../map.js';

export default async function zones(page, { reload }) {
  const [rows, seen, ports] = await Promise.all([api('/zones'), api('/incursions'), api('/ports')]);
  const incursions = seen.map((r) => ({ ...r, result: Number(r.is_violation) ? 'Violation' : 'Allowed' }));
  const broken = (id) => incursions.filter((r) => r.zone_id === id && r.result === 'Violation').length;
  const edit = can('Analyst');
  show(page, html`${pageHead('Protected zones', 'Each zone is a box on the map with its own limit for silent trackers.', edit && html`<button class="btn primary" id="add">Add zone</button>`)}
    <div class="sign-guide">${zoneTypes.map((type) => html`<div>${zoneSign(type)}<span><b>${type}</b><small>${zoneMeaning(type).title}. ${zoneMeaning(type).rule}</small></span></div>`)}</div>
    <section class="panel"><div class="map" style="height:440px"></div>${edit && html`<p class="hint" style="margin-top:8px">To draw a new zone, hold Shift and drag a box on the map.</p>`}</section>
    <section class="panel" id="list"></section>
    <section class="panel"><h2>Vessels seen inside zones</h2><p class="hint">One line per ship, zone and day. A fishing ship slower than 5 knots is most likely fishing.</p><div id="incursions"></div></section>`);

  const editZone = (r = {}) => recordDialog({
    noun: 'zone', path: '/zones', id: r.zone_id, after: reload,
    fields: [
      { name: 'name', label: 'Name', value: r.name, required: true, full: true },
      { name: 'zone_type', label: 'Type', type: 'select', options: zoneTypes, value: r.zone_type, required: true },
      { name: 'max_silence_hours', label: 'Silence allowed (hours)', type: 'number', value: r.max_silence_hours ?? 2, required: true },
      { name: 'min_lat', label: 'South edge (latitude)', type: 'number', value: r.min_lat, required: true },
      { name: 'max_lat', label: 'North edge (latitude)', type: 'number', value: r.max_lat, required: true },
      { name: 'min_lon', label: 'West edge (longitude)', type: 'number', value: r.min_lon, required: true },
      { name: 'max_lon', label: 'East edge (longitude)', type: 'number', value: r.max_lon, required: true },
    ],
  });
  let focus = () => {};
  table($('#list'), {
    rows,
    pageSize: 12,
    file: 'zones',
    onRow: (r) => { focus(r); $('.map', page).scrollIntoView({ behavior: 'smooth', block: 'center' }); },
    filter: { key: 'zone_type', label: 'Type', options: zoneTypes },
    card: (r) => html`<div class="body zone-card">${zoneSign(r.zone_type)}<div><h3>${r.name}</h3><span class="hint">${r.zone_type}</span></div></div>
      <div class="body"><span>A tracker may be silent for <b>${r.max_silence_hours} h</b></span><span>${broken(r.zone_id) ? html`<span class="badge high"><i></i>${broken(r.zone_id)} ${broken(r.zone_id) === 1 ? 'day' : 'days'} with a violation</span>` : html`<span class="badge good"><i></i>No violations</span>`}</span></div>
      <div class="foot"><span>${r.gaps} signal ${r.gaps === 1 ? 'gap' : 'gaps'}</span>${edit && html`<div class="row-actions"><button class="btn small" data-action="edit">Edit</button><button class="btn small danger" data-action="remove">Delete</button></div>`}</div>`,
    columns: [
      { key: 'name', label: 'Zone', cell: (r) => zoneTag(html`<b>${r.name}</b>`, r.zone_type) },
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
    file: 'zone-visits',
    filter: [{ key: 'result', label: 'Result', options: ['Violation', 'Allowed'], value: incursions.some((r) => r.result === 'Violation') ? 'Violation' : '' }, { key: 'zone_type', label: 'Type', options: zoneTypes }],
    empty: 'No vessel was seen inside a zone.',
    columns: [
      { key: 'incursion_date', label: 'Day', nowrap: true, cell: (r) => day(r.incursion_date) },
      { key: 'vessel_name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.vessel_name) },
      { key: 'zone_name', label: 'Zone', cell: (r) => zoneTag(r.zone_name, r.zone_type) },
      { key: 'min_speed', label: 'Slowest speed', num: true, cell: (r) => (r.min_speed === null ? '' : `${r.min_speed} kn`) },
      { key: 'result', label: 'Result', cell: (r) => (r.result === 'Violation' ? html`<span class="badge high"><i></i>Violation</span>` : 'Allowed') },
    ],
  });

  const map = createMap($('.map', page), { boxZoom: false, scrollWheelZoom: false });
  addPorts(map, ports);
  focus = (z) => map.flyToBounds([[z.min_lat, z.min_lon], [z.max_lat, z.max_lon]], { maxZoom: 8.5, padding: [60, 60], duration: 0.8 });
  addZones(map, rows, { onSelect: focus });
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
