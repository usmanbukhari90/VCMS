import { html, show, $, api, pageHead, badge, time, vesselLink } from '../core.js';
import { icon } from '../icons.js';
import { riskBars, gapColumns } from '../charts.js';

const stat = (page, picture, value, name, detail = '', tone = '') => html`<a href="#/${page}" class="${tone}">${icon(picture)}
  <div><b>${value}</b><span>${name}${detail && html`<br>${detail}`}</span></div></a>`;

export default async function dashboard(page) {
  const { totals, risk, gapsPerDay, alerts } = await api('/dashboard');
  show(page, html`${pageHead('Dashboard', totals.data_until ? `Position data until ${time(totals.data_until)} UTC.` : 'No position data yet.')}
    <div class="stats">
      ${stat('alerts', 'alerts', totals.open_alerts, 'open alerts', `${totals.critical_alerts} critical`, 'urgent')}
      ${stat('risk', 'risk', totals.high_risk, 'high-risk vessels', '', 'urgent')}
      ${stat('gaps', 'gaps', totals.dark_now, 'dark right now', '', 'watch')}
      ${stat('encounters', 'encounters', totals.dark_meetings, 'meetings with a tracker off', '', 'watch')}
      ${stat('vessels', 'vessels', totals.vessels, 'vessels monitored')}</div>
    <div class="cols wide-left">
      <section class="panel"><h2>Where the ships are</h2><p class="hint">Red ships are high risk, dashed boxes are protected zones. <a href="#/map">Open the live map</a></p><div class="map feature" id="map"></div></section>
      <section class="panel"><h2>Needs attention</h2><p class="hint">Unresolved alerts, most severe first. <a href="#/alerts">See all</a></p>
        ${alerts.length ? alerts.map((a) => html`<div class="feed-item">
          <div><b>${vesselLink(a.vessel_id, a.vessel_name)}</b>${badge(a.severity)}</div>
          <span class="hint">${a.alert_type}${a.zone_name ? ` in ${a.zone_name}` : ''}${a.other_vessel ? ` with ${a.other_vessel}` : ''}, ${time(a.created_at)}</span></div>`)
          : html`<p class="empty">All alerts are resolved.</p>`}</section></div>
    <div class="cols"><section class="panel"><h2>Highest risk scores</h2><p class="hint">Out of 100. Select a vessel to open it.</p><div id="risk"></div></section>
      <section class="panel"><h2>Signal gaps per day</h2><p class="hint">By the day the vessel went dark.</p><div id="gaps"></div></section></div>`);

  if (risk.length) riskBars($('#risk'), risk);
  else show($('#risk'), html`<p class="empty">No scores yet. Calculate them on the Risk scores page.</p>`);
  if (totals.data_until) gapColumns($('#gaps'), gapsPerDay, totals.data_until);
  else show($('#gaps'), html`<p class="empty">No position data yet.</p>`);

  try {
    const [{ createMap, addZones, addPorts, addShip }, data] = await Promise.all([import('../map.js'), api('/map')]);
    if (!page.isConnected) return;
    const map = createMap($('#map'), { scrollWheelZoom: false, zoom: 4.5 });
    addZones(map, data.zones);
    addPorts(map, data.ports);
    data.vessels.forEach((v) => addShip(map, v));
  } catch (error) {
    if (page.isConnected) show($('#map'), html`<p class="empty">${error.message}</p>`);
  }
}
