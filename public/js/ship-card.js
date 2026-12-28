// Window with a ship in 3D and its key facts. Opens when a ship on a map is selected.
import { html, viewDialog, badge, time, position } from './core.js';
import { flag, shipType, companyLogo, vesselOf } from './visuals.js';

export const shipView = (v, stopped = false) => {
  import('./3d/studio.js').catch(console.error);          // three.js is loaded only when a model is shown
  return html`<ship-view type="${v.type_name}" name="${v.name}" ${stopped ? 'stopped' : ''}></ship-view>`;
};
export const shipFacts = (v) => html`<dl class="fact-grid">
  <div><dt>Risk</dt><dd>${v.risk_score} of 100 ${badge(v.risk_level)}</dd></div>
  <div><dt>Tracker</dt><dd>${v.is_dark ? html`<span class="badge dark"><i></i>Off since ${time(v.ping_time)}</span>` : html`<span class="badge good"><i></i>On</span>`}</dd></div>
  <div><dt>Speed</dt><dd>${v.speed_knots ?? 0} knots</dd></div>
  <div><dt>Last position</dt><dd>${position(v.latitude, v.longitude)}</dd></div>
  ${v.registered_owner && html`<div class="wide"><dt>Registered owner</dt><dd class="with-logo">${companyLogo(v.registered_owner)}${v.registered_owner}</dd></div>`}</dl>`;

export function openShip(position) {
  const v = { ...vesselOf(position.vessel_id), ...position };
  viewDialog(html`${shipView(v, !(v.speed_knots > 0.5))}<div class="view-body"><h2>${flag(v.flag_country)} ${v.name}</h2><p class="hint">${shipType(v.type_name)}</p>${shipFacts(v)}
    <div class="actions"><a class="btn primary" href="#/map?ship=${v.vessel_id}">Show its route</a><a class="btn" href="#/vessels/${v.vessel_id}">All details</a></div></div>`, 'ship-dialog');
}
