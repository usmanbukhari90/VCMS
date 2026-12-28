import { html, show, $, api, state, can, pageHead, badge, meter, time } from '../core.js';
import { icon } from '../icons.js';
import { flag, shipPhoto, vesselOf } from '../visuals.js';
import { riskBars, gapColumns } from '../charts.js';

const stat = (page, picture, value, name, detail = '', tone = '') => html`<a href="#/${page}" class="${tone}">${icon(picture)}
  <div><b>${value}</b><span>${name}${detail && html`<br>${detail}`}</span></div></a>`;

export default async function dashboard(page) {
  const [{ totals, risk, gapsPerDay, alerts }, visits] = await Promise.all([api('/dashboard'), api('/port-visits').catch(() => [])]);
  const inPort = new Set(visits.filter((v) => !v.departure_time).map((v) => v.vessel_id)).size;
  show(page, html`${pageHead(`Welcome, ${state.user.full_name}`, totals.data_until ? `This is the fleet as of ${time(totals.data_until)} UTC, the time of the last position received.` : 'No position data yet.',
    html`<a class="btn primary" href="#/map">${icon('map')}Open the live map</a><a class="btn" href="#/reports">${icon('reports')}Reports</a>${can('Inspector') && html`<a class="btn" href="#/inspections">${icon('inspections')}Inspections</a>`}`)}
    <div class="stats">
      ${stat('alerts', 'alerts', totals.open_alerts, 'open alerts', `${totals.critical_alerts} critical`, 'urgent')}
      ${stat('risk', 'risk', totals.high_risk, 'high-risk vessels', '', 'urgent')}
      ${stat('gaps', 'gaps', totals.dark_now, 'dark right now', '', 'watch')}
      ${stat('encounters', 'encounters', totals.dark_meetings, 'meetings with a tracker off', '', 'watch')}
      ${stat('vessels', 'vessels', totals.vessels, 'vessels monitored', `${inPort} in port, ${Math.max(0, totals.vessels - inPort)} elsewhere`)}</div>
    <div class="cols wide-left">
      <section class="panel"><h2>Where the ships are</h2><p class="hint">Select a ship to see it in 3D, or an anchor to see the port.</p><div class="map feature" id="map"></div><div id="legend"></div></section>
      <section class="panel"><h2>Needs attention</h2><p class="hint">Unresolved alerts, most severe first. <a href="#/alerts">See all</a></p>
        ${alerts.length ? alerts.map((a) => html`<a class="attention" href="#/vessels/${a.vessel_id}">${shipPhoto(vesselOf(a.vessel_id)?.type_name)}
          <span><b>${flag(vesselOf(a.vessel_id)?.flag_country)} ${a.vessel_name}</b><small>${a.alert_type}${a.zone_name ? ` in ${a.zone_name}` : ''}${a.other_vessel ? ` with ${a.other_vessel}` : ''}</small><small>${time(a.created_at)}</small></span>${badge(a.severity)}</a>`)
          : html`<p class="empty">All alerts are resolved.</p>`}</section></div>
    ${risk.length > 0 && html`<section class="panel" style="margin-top:16px"><h2>Watch these ships</h2><p class="hint">The highest risk scores at the moment.</p>
      <div class="mini-ships watch-list">${risk.slice(0, 5).map((r) => html`<a href="#/vessels/${r.vessel_id}">${shipPhoto(vesselOf(r.vessel_id)?.type_name)}<b>${flag(vesselOf(r.vessel_id)?.flag_country)} ${r.name}</b><small>${vesselOf(r.vessel_id)?.type_name}</small>${meter(r.score, r.risk_level)}</a>`)}</div></section>`}
    <div class="cols"><section class="panel"><h2>What the risk is made of</h2><p class="hint">Out of 100. Select a vessel to open it.</p><div id="risk"></div></section>
      <section class="panel"><h2>Signal gaps per day</h2><p class="hint">By the day the vessel went dark.</p><div id="gaps"></div></section></div>`);

  if (risk.length) riskBars($('#risk'), risk);
  else show($('#risk'), html`<p class="empty">No scores yet. Calculate them on the Risk scores page.</p>`);
  if (totals.data_until) gapColumns($('#gaps'), gapsPerDay, totals.data_until);
  else show($('#gaps'), html`<p class="empty">No position data yet.</p>`);

  try {
    const [{ createMap, addZones, addPorts, addShip, mapLegend }, data] = await Promise.all([import('../map.js'), api('/map')]);
    if (!page.isConnected) return;
    const map = createMap($('#map'), { scrollWheelZoom: false });
    addZones(map, data.zones);
    addPorts(map, data.ports);
    data.vessels.forEach((v) => addShip(map, v));
    show($('#legend'), mapLegend);
  } catch (error) {
    if (page.isConnected) show($('#map'), html`<p class="empty">${error.message}</p>`);
  }
}
