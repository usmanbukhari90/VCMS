import { html, show, $, api, can, pageHead, table, time, hours, position, busy, toast } from '../core.js';
import { shipCell, zoneTag, vesselOf } from '../visuals.js';
import { createMap, addZones, addPorts, colors, L } from '../map.js';
import { gapTimeline } from '../charts.js';

export function detectionButton(reload) {
  $('#detect').onclick = (e) => busy(e.target, async () => {
    const result = await api('/detection/run', { method: 'POST' });
    toast(`Detection finished: ${result.new_gaps} new gaps, ${result.new_encounters} new encounters`);
    reload();
  });
}
export const figure = (value, text) => html`<div><b>${value}</b><span>${text}</span></div>`;

export default async function gaps(page, { reload }) {
  const [list, zones, ports, { totals }] = await Promise.all([api('/gaps'), api('/zones'), api('/ports'), api('/dashboard')]);
  const until = totals.data_until;
  const soFar = (r) => r.duration_hours ?? Math.round((Date.parse(until.replace(' ', 'T')) - Date.parse(r.gap_start.replace(' ', 'T'))) / 36e5);
  const rows = list.map((r) => ({ ...r, place: r.zone_id ? 'In a protected zone' : 'Elsewhere', silent: soFar(r), state: r.is_ongoing ? 'Still dark' : 'Came back' }));
  const longest = Math.max(1, ...rows.map((r) => r.silent));
  const repeat = new Map();
  rows.forEach((r) => repeat.set(r.vessel_id, (repeat.get(r.vessel_id) || 0) + 1));
  const often = [...repeat].sort((a, b) => b[1] - a[1])[0];

  show(page, html`${pageHead('Signal gaps', 'Times when a ship\'s tracker was silent for longer than allowed. A database trigger checks every new position. Run detection to also find ships that are silent right now.',
    can('Analyst') && html`<button class="btn primary" id="detect">Run detection</button>`)}
    <div class="figures">${figure(rows.filter((r) => r.is_ongoing).length, 'still dark now')}${figure(rows.length, 'gaps recorded')}
      ${figure(rows.filter((r) => r.zone_id).length, 'touched a protected zone')}${figure(rows.length ? `${longest} h` : '0 h', 'longest silence')}
      ${often && figure(`${often[1]} times`, `${vesselOf(often[0])?.name}, most often`)}</div>
    ${rows.length > 0 && html`<div class="cols"><section class="panel"><h2>Where they vanished</h2><p class="hint" id="caption">From the last signal (red) to where the ship came back (green). Select a gap below to zoom in.</p><div class="map" id="map"></div></section>
      <section class="panel"><h2>Who was silent, and when</h2><p class="hint">One row per ship. Point at a bar for details, select it to see it on the map.</p><div id="timeline"></div></section></div>`}
    <section class="panel" style="margin-top:16px" id="list"></section>`);

  let focus = () => {};
  table($('#list'), {
    rows,
    file: 'signal-gaps',
    onRow: (r) => focus(r, true),
    filter: [{ key: 'place', label: 'Place', options: ['In a protected zone', 'Elsewhere'] }, { key: 'state', label: 'Now', options: ['Still dark', 'Came back'] }],
    empty: 'No signal gaps recorded.',
    columns: [
      { key: 'vessel_name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.vessel_name) },
      { key: 'gap_start', label: 'Went dark', nowrap: true, cell: (r) => html`${time(r.gap_start)}<br><span class="hint">${position(r.start_lat, r.start_lon)}</span>` },
      { key: 'gap_end', label: 'Came back', nowrap: true, cell: (r) => (r.is_ongoing ? html`<span class="badge dark"><i></i>Still dark</span>` : html`${time(r.gap_end)}<br><span class="hint">${position(r.end_lat, r.end_lon)}</span>`) },
      { key: 'silent', label: 'Silent for', cell: (r) => html`<span class="length"><i style="width:${(r.silent / longest) * 90}px"></i>${hours(r.silent)}${r.is_ongoing ? ' so far' : ''}</span>` },
      { key: 'zone_name', label: 'Protected zone', cell: (r) => r.zone_name && zoneTag(r.zone_name, r.zone_type) },
    ],
  });
  if ($('#detect')) detectionButton(reload);
  if (!rows.length) return;

  const map = createMap($('#map'), { zoom: 4.5, scrollWheelZoom: false });
  addZones(map, zones);
  addPorts(map, ports);
  const dot = (lat, lon, color, text) => L.circleMarker([lat, lon], { radius: 6, weight: 2, color: '#fff', fillColor: color, fillOpacity: 1 }).bindTooltip(text).addTo(map);
  for (const r of rows) {
    const text = String(html`<b>${r.vessel_name}</b><br>Silent for ${r.silent} h from ${time(r.gap_start)}`);
    if (r.end_lat !== null) {
      L.polyline([[r.start_lat, r.start_lon], [r.end_lat, r.end_lon]], { color: colors.High, weight: 4, dashArray: '3 8' }).bindTooltip(text, { sticky: true }).on('click', () => focus(r)).addTo(map);
      dot(r.end_lat, r.end_lon, '#2fbf87', text).on('click', () => focus(r));
    }
    dot(r.start_lat, r.start_lon, '#d92f31', text).on('click', () => focus(r));
  }
  focus = (r, scroll) => {
    const points = [[r.start_lat, r.start_lon], ...(r.end_lat === null ? [] : [[r.end_lat, r.end_lon]])];
    map.flyToBounds(L.latLngBounds(points).pad(0.6), { maxZoom: 8, duration: 0.7 });
    L.popup({ className: 'story-popup', autoPan: false }).setLatLng(points[0]).setContent(String(html`<b>${r.vessel_name}</b><br>Last signal ${time(r.gap_start)}<br>${r.is_ongoing ? `Silent for ${r.silent} hours and still dark` : `Back after ${r.silent} hours`}${r.zone_name && html`<br>Zone: ${r.zone_name}`}<br><a href="#/map?ship=${r.vessel_id}">Replay its route</a>`)).openOn(map);
    if (scroll) $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  gapTimeline($('#timeline'), rows, until, (r) => focus(r));
}
