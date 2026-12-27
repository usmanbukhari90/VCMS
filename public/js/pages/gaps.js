import { html, show, $, api, can, pageHead, table, time, hours, position, vesselLink, busy, toast } from '../core.js';

export function detectionButton(reload) {
  $('#detect').onclick = (e) => busy(e.target, async () => {
    const result = await api('/detection/run', { method: 'POST' });
    toast(`Detection finished: ${result.new_gaps} new gaps, ${result.new_encounters} new encounters`);
    reload();
  });
}

export default async function gaps(page, { reload }) {
  const rows = (await api('/gaps')).map((r) => ({ ...r, place: r.zone_id ? 'In a protected zone' : 'Elsewhere' }));
  show(page, html`${pageHead('Signal gaps', 'Periods when a tracker was silent for longer than allowed. A database trigger checks every new position. Run detection to also find vessels that are silent right now.',
    can('Analyst') && html`<button class="btn primary" id="detect">Run detection</button>`)}
    <section class="panel" id="list"></section>`);
  table($('#list'), {
    rows,
    filter: { key: 'place', label: 'Place', options: ['In a protected zone', 'Elsewhere'] },
    empty: 'No signal gaps recorded.',
    columns: [
      { key: 'vessel_name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.vessel_name) },
      { key: 'gap_start', label: 'Went dark', nowrap: true, cell: (r) => html`${time(r.gap_start)}<br><span class="hint">${position(r.start_lat, r.start_lon)}</span>` },
      { key: 'gap_end', label: 'Came back', nowrap: true, cell: (r) => (r.is_ongoing ? html`<span class="badge dark"><i></i>Still dark</span>` : html`${time(r.gap_end)}<br><span class="hint">${position(r.end_lat, r.end_lon)}</span>`) },
      { key: 'duration_hours', label: 'Silent for', num: true, cell: (r) => hours(r.duration_hours) },
      { key: 'zone_name', label: 'Protected zone', cell: (r) => r.zone_name && html`<span class="tag zone">${r.zone_name}</span>` },
    ],
  });
  if ($('#detect')) detectionButton(reload);
}
