import { html, show, $, api, can, pageHead, table, time, hours, vesselLink } from '../core.js';
import { createMap, addZones, addEncounters } from '../map.js';
import { detectionButton } from './gaps.js';

export default async function encounters(page, { reload }) {
  const [list, zones] = await Promise.all([api('/encounters'), api('/zones')]);
  const rows = list.map((r) => ({ ...r, tracker: r.signal_off_flag ? 'A tracker was off' : 'Both on' }));
  show(page, html`${pageHead('Encounters', 'Two vessels that stayed close together away from any port. Found by comparing the positions of all vessels with each other.',
    can('Analyst') && html`<button class="btn primary" id="detect">Run detection</button>`)}
    <section class="panel"><div class="map" style="height:340px"></div></section>
    <section class="panel" id="list"></section>`);
  table($('#list'), {
    rows,
    filter: { key: 'tracker', label: 'Trackers', options: ['A tracker was off', 'Both on'] },
    empty: 'No encounters found.',
    columns: [
      { key: 'vessel_a', label: 'Vessel', cell: (r) => vesselLink(r.vessel_a_id, r.vessel_a) },
      { key: 'vessel_b', label: 'Met with', cell: (r) => vesselLink(r.vessel_b_id, r.vessel_b) },
      { key: 'start_time', label: 'From', nowrap: true, cell: (r) => time(r.start_time) },
      { key: 'end_time', label: 'Until', nowrap: true, cell: (r) => time(r.end_time) },
      { key: 'duration_hours', label: 'Together for', num: true, cell: (r) => hours(r.duration_hours) },
      { key: 'tracker', label: 'Trackers', cell: (r) => (r.signal_off_flag ? html`<span class="badge critical"><i></i>${r.tracker}</span>` : r.tracker) },
    ],
  });
  const map = createMap($('.map', page));
  addZones(map, zones);
  addEncounters(map, rows);
  if ($('#detect')) detectionButton(reload);
}
