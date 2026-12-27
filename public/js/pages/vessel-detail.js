import { html, show, $, api, can, pageHead, table, badge, day, time, hours, deleteDialog } from '../core.js';
import { shipDrawing } from '../ships.js';
import { vesselDialog } from './vessels.js';

// Sections built on another member's module are loaded separately, so one
// missing part does not break the whole page.
async function section(element, work) {
  try {
    await work(element);
  } catch (error) {
    show(element, html`<p class="empty">${error.message}</p>`);
  }
}

const chainList = (rows) => {
  const roles = [...new Set(rows.map((r) => r.role))];
  return roles.length ? roles.map((role) => html`<h3 style="margin:14px 0 8px">${role}</h3><ol class="chain">
    ${rows.filter((r) => r.role === role).map((r) => html`<li class="${r.is_ultimate_owner ? 'top' : ''}"><b>${r.name}</b>
      ${r.is_shell_suspected ? html`<span class="tag shell">Suspected shell</span>` : ''}<br>
      <span class="hint">${r.country}${r.is_ultimate_owner ? ', top of the chain' : ''}</span></li>`)}</ol>`)
    : html`<p class="empty">No current owner is recorded.</p>`;
};

export default async function vesselDetail(page, { id, reload }) {
  const vessel = await api(`/vessels/${encodeURIComponent(id)}`);
  show(page, html`${pageHead(vessel.name, `${vessel.type_name} under the flag of ${vessel.flag_country}`,
    html`<a class="btn" href="#/vessels">All vessels</a>${can('Analyst') && html`<button class="btn" id="edit">Edit</button><button class="btn danger" id="remove">Delete</button>`}`)}
    <section class="portrait"><div class="scene">${shipDrawing(vessel.type_name)}<div class="waves"></div></div>
      <dl><div><dt>Risk score</dt><dd class="score">${vessel.risk_score}<small> of 100</small></dd><dd>${badge(vessel.risk_level)}</dd></div>
        <div><dt>Status</dt><dd>${badge(vessel.status)}</dd></div>
        <div><dt>Built</dt><dd>${vessel.build_year ?? 'Unknown'}</dd></div>
        <div><dt>Gross tonnage</dt><dd>${vessel.gross_tonnage === null ? 'Unknown' : Number(vessel.gross_tonnage).toLocaleString('en')}</dd></div>
        <div><dt>IMO number</dt><dd>${vessel.imo_number}</dd></div><div><dt>MMSI</dt><dd>${vessel.mmsi}</dd></div></dl></section>
    <div class="cols wide-left">
      <section class="panel"><h2>Route</h2><p class="hint">Solid line: tracker on. Dashed red line: tracker off.</p><div class="map" id="map"></div></section>
      <section class="panel"><h2>Ownership chain</h2><p class="hint">From the direct owner up to the top-level parent company.</p><div id="chain"></div></section>
    </div>
    <div class="cols">
      <section class="panel"><h2>Risk history</h2><p class="hint">Point at a dot to see how the score is made up.</p><div id="risk"></div></section>
      <section class="panel"><h2>Signal gaps</h2><div id="gaps"></div></section>
      <section class="panel"><h2>Alerts</h2><div id="alerts"></div></section>
      <section class="panel"><h2>Inspections</h2><div id="inspections"></div></section>
    </div>
    <section class="panel" style="margin-top:16px"><h2>Ownership history</h2><div id="history"></div></section>`);

  if ($('#edit')) {
    $('#edit').onclick = () => vesselDialog(vessel, reload);
    $('#remove').onclick = () => deleteDialog({
      noun: 'vessel', name: vessel.name, path: `/vessels/${vessel.vessel_id}`, after: () => { location.hash = '#/vessels'; },
    });
  }

  const at = (name) => $(`#${name}`, page);
  await Promise.all([
    section(at('chain'), async (el) => show(el, chainList(await api(`/vessels/${vessel.vessel_id}/ownership-chain`)))),
    section(at('history'), async (el) => table(el, {
      rows: await api(`/vessels/${vessel.vessel_id}/ownership`),
      search: false,
      columns: [
        { key: 'role', label: 'Role' },
        { key: 'company_name', label: 'Company', cell: (r) => html`${r.company_name} ${r.is_shell_suspected ? html`<span class="tag shell">Suspected shell</span>` : ''}` },
        { key: 'start_date', label: 'From', nowrap: true, cell: (r) => day(r.start_date) },
        { key: 'end_date', label: 'Until', nowrap: true, cell: (r) => day(r.end_date) || 'Today' },
      ],
    })),
    section(at('map'), async (el) => {
      const [{ createMap, addZones, addPorts, addTrack }, track, zones, ports] = await Promise.all([
        import('../map.js'), api(`/vessels/${vessel.vessel_id}/track`), api('/zones'), api('/ports')]);
      table(at('gaps'), {
        rows: track.gaps,
        search: false,
        pageSize: 6,
        empty: 'No signal gaps recorded.',
        columns: [
          { key: 'gap_start', label: 'Went dark', nowrap: true, cell: (r) => time(r.gap_start) },
          { key: 'duration_hours', label: 'Silent for', num: true, cell: (r) => (r.is_ongoing ? html`<span class="badge dark"><i></i>Still dark</span>` : hours(r.duration_hours)) },
          { key: 'zone_name', label: 'Protected zone', cell: (r) => r.zone_name && html`<span class="tag zone">${r.zone_name}</span>` },
        ],
      });
      if (!el.isConnected) return;
      const map = createMap(el);
      addZones(map, zones);
      addPorts(map, ports);
      addTrack(map, track.pings, track.gaps);
    }),
    section(at('risk'), async (el) => {
      const [{ riskLine }, scores, settings] = await Promise.all([import('../charts.js'), api(`/vessels/${vessel.vessel_id}/risk`), api('/settings')]);
      const value = (key) => settings.find((s) => s.setting_key === key).setting_value;
      riskLine(el, scores, { medium: value('medium_risk_score'), high: value('high_risk_score') });
    }),
    section(at('alerts'), async (el) => table(el, {
      rows: await api(`/alerts?vessel=${vessel.vessel_id}`),
      search: false,
      pageSize: 6,
      empty: 'No alerts for this vessel.',
      columns: [
        { key: 'created_at', label: 'Raised', nowrap: true, cell: (r) => day(r.created_at) },
        { key: 'alert_type', label: 'Alert' },
        { key: 'severity', label: 'Severity', cell: (r) => badge(r.severity) },
        { key: 'status', label: 'Status' },
      ],
    })),
    section(at('inspections'), async (el) => table(el, {
      rows: await api(`/inspections?vessel=${vessel.vessel_id}`),
      search: false,
      pageSize: 6,
      empty: 'Never inspected.',
      columns: [
        { key: 'inspection_date', label: 'Date', nowrap: true, cell: (r) => day(r.inspection_date) },
        { key: 'outcome', label: 'Outcome', cell: (r) => badge(r.outcome) },
        { key: 'notes', label: 'Notes' },
      ],
    })),
  ]);
}
