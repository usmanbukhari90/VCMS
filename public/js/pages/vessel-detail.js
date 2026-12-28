import { html, show, $, api, can, pageHead, table, badge, day, time, hours, deleteDialog } from '../core.js';
import { flag, shipType, companyCell, zoneTag } from '../visuals.js';
import { shipView } from '../ship-card.js';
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
    ${rows.filter((r) => r.role === role).map((r) => html`<li class="${r.is_ultimate_owner ? 'top' : ''}">
      ${companyCell(r.name, html`${flag(r.country)}${r.country}${r.is_ultimate_owner ? ', top of the chain' : ''}`)}</li>`)}</ol>`)
    : html`<p class="empty">No current owner is recorded.</p>`;
};

export default async function vesselDetail(page, { id, reload }) {
  const vessel = await api(`/vessels/${encodeURIComponent(id)}`);
  show(page, html`${pageHead(html`${flag(vessel.flag_country)} ${vessel.name}`, html`<span class="with-flag">${shipType(vessel.type_name)} under the flag of ${vessel.flag_country}</span>`,
    html`<a class="btn primary" href="#/map?ship=${vessel.vessel_id}">Replay its route</a><a class="btn" href="#/vessels">All vessels</a>${can('Analyst') && html`<button class="btn" id="edit">Edit</button><button class="btn danger" id="remove">Delete</button>`}`)}
    <section class="portrait">${shipView(vessel, vessel.status !== 'Active')}
      <dl><div><dt>Risk score</dt><dd class="score">${vessel.risk_score}<small> of 100</small></dd><dd>${badge(vessel.risk_level)}</dd></div>
        <div><dt>Status</dt><dd>${badge(vessel.status)}</dd></div>
        <div><dt>Built</dt><dd>${vessel.build_year ?? 'Unknown'}</dd></div>
        <div><dt>Gross tonnage</dt><dd>${vessel.gross_tonnage === null ? 'Unknown' : Number(vessel.gross_tonnage).toLocaleString('en')}</dd></div>
        <div><dt>IMO number</dt><dd>${vessel.imo_number}</dd></div><div><dt>MMSI</dt><dd>${vessel.mmsi}</dd></div>
        <div class="wide"><dt>Registered owner</dt><dd>${vessel.registered_owner ? companyCell(vessel.registered_owner) : 'Unknown'}</dd></div></dl></section>
    <div class="cols wide-left">
      <section class="panel"><h2>Route</h2><p class="hint">Blue line: tracker on. Dashed red line: tracker off.</p><div class="map" id="map"></div></section>
      <section class="panel"><h2>Ownership chain</h2><p class="hint">From the direct owner up to the top-level parent company.</p><div id="chain"></div></section>
    </div>
    <section class="panel" style="margin-top:16px"><h2>What this ship did</h2><p class="hint">Newest first. Select an event to see it on the map above.</p><div id="story"></div></section>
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
        { key: 'company_name', label: 'Company', cell: (r) => companyCell(r.company_name) },
        { key: 'start_date', label: 'From', nowrap: true, cell: (r) => day(r.start_date) },
        { key: 'end_date', label: 'Until', nowrap: true, cell: (r) => day(r.end_date) || 'Today' },
      ],
    })),
    section(at('map'), async (el) => {
      const [{ createMap, addZones, addPorts, addTrack, addShip, L }, track, zones, ports] = await Promise.all([
        import('../map.js'), api(`/vessels/${vessel.vessel_id}/track`), api('/zones'), api('/ports')]);
      table(at('gaps'), {
        rows: track.gaps,
        search: false,
        pageSize: 6,
        empty: 'No signal gaps recorded.',
        columns: [
          { key: 'gap_start', label: 'Went dark', nowrap: true, cell: (r) => time(r.gap_start) },
          { key: 'duration_hours', label: 'Silent for', num: true, cell: (r) => (r.is_ongoing ? html`<span class="badge dark"><i></i>Still dark</span>` : hours(r.duration_hours)) },
          { key: 'zone_name', label: 'Protected zone', cell: (r) => r.zone_name && zoneTag(r.zone_name, r.zone_type) },
        ],
      });
      if (!el.isConnected) return;
      const map = createMap(el);
      addZones(map, zones);
      addPorts(map, ports);
      addTrack(map, track.pings, track.gaps);
      const last = track.pings[track.pings.length - 1];
      if (last) addShip(map, { ...vessel, ...last, is_dark: track.gaps.some((g) => g.is_ongoing) }, () => {});
      // the same events as on the live map
      const { eventsOf, eventItem, eventPopup, seconds } = await import('../journey.js');
      const [visits, encounters, incursions] = await Promise.all([api('/port-visits'), api('/encounters'), api('/incursions')]);
      const pings = track.pings.map((p) => [seconds(p.ping_time), p.latitude, p.longitude, p.heading]);
      const events = eventsOf(vessel.vessel_id, { visits, encounters, incursions, gaps: track.gaps, ports }, () => pings).reverse();
      if (!el.isConnected) return;
      show(at('story'), events.length ? html`<ol class="events flow">${events.map((e, i) => eventItem(e, i))}</ol>` : html`<p class="empty">Nothing recorded yet.</p>`);
      at('story').onclick = (e) => {
        const event = events[e.target.closest('[data-event]')?.dataset.event];
        if (!event) return;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        map.flyTo([event.lat, event.lon], 7, { duration: 0.7 });
        L.popup({ className: 'story-popup', maxWidth: 290, autoPan: false }).setLatLng([event.lat, event.lon]).setContent(eventPopup(event, vessel.name)).openOn(map);
      };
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
