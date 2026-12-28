import { html, show, $, api, can, pageHead, table, time, hours, position } from '../core.js';
import { shipCell, shipPhoto, flag, vesselOf } from '../visuals.js';
import { createMap, addZones, addPorts, addEncounters, encounterSign, L } from '../map.js';
import { detectionButton, figure } from './gaps.js';

const km = (a, b, c, d) => L.latLng(a, b).distanceTo([c, d]) / 1000;

export default async function encounters(page, { reload }) {
  const [list, zones, ports, owners] = await Promise.all([api('/encounters'), api('/zones'), api('/ports'), api('/controllers').catch(() => [])]);
  const sameHands = (a, b) => owners.find((o) => { const names = o.vessels.split(', '); return names.includes(a) && names.includes(b); });
  const rows = list.map((r) => {
    const port = ports.map((p) => ({ ...p, km: km(r.latitude, r.longitude, p.latitude, p.longitude) })).sort((a, b) => a.km - b.km)[0];
    return { ...r, tracker: r.signal_off_flag ? 'A tracker was off' : 'Both on', owner: sameHands(r.vessel_a, r.vessel_b)?.controller, near: port ? `${Math.round(port.km)} km from ${port.name}` : '' };
  });
  show(page, html`${pageHead('Encounters', 'Two ships that stayed close together at sea, away from any port. This is how fish, fuel or other goods can change ships without being checked.',
    can('Analyst') && html`<button class="btn primary" id="detect">Run detection</button>`)}
    <div class="figures">${figure(rows.length, 'meetings at sea')}${figure(rows.filter((r) => r.signal_off_flag).length, 'with a tracker off')}
      ${figure(rows.filter((r) => r.owner).length, 'between ships of the same owner')}${figure(hours(rows.length ? Math.max(...rows.map((r) => r.duration_hours)) : 0), 'longest meeting')}</div>
    <section class="panel"><h2>Where they met</h2><p class="hint">Select a meeting on the map or below.</p><div class="map" style="height:420px"></div></section>
    <section class="panel" id="list"></section>`);

  const map = createMap($('.map', page), { scrollWheelZoom: false });
  addZones(map, zones);
  addPorts(map, ports);
  const focus = (r) => {
    map.flyTo([r.latitude, r.longitude], 8, { duration: 0.7 });
    const side = (id, name) => html`<div>${shipPhoto(vesselOf(id)?.type_name)}<a href="#/vessels/${id}">${name}</a></div>`;
    L.popup({ className: 'story-popup', maxWidth: 330, autoPan: false }).setLatLng([r.latitude, r.longitude]).setContent(String(html`<div class="duo small">${side(r.vessel_a_id, r.vessel_a)}${side(r.vessel_b_id, r.vessel_b)}</div>
      <b>${r.duration_hours} hours together</b><br>${time(r.start_time)}<br>${r.near}<br>${r.signal_off_flag ? 'A tracker was off during the meeting.' : 'Both trackers were on.'}`)).openOn(map);
  };
  addEncounters(map, rows, { onSelect: focus });
  const ship = (id, name) => html`<div>${shipPhoto(vesselOf(id)?.type_name)}<a href="#/vessels/${id}"><b>${flag(vesselOf(id)?.flag_country)} ${name}</b></a><small>${vesselOf(id)?.type_name}</small></div>`;
  table($('#list'), {
    rows,
    pageSize: 9,
    file: 'encounters',
    onRow: (r) => { focus(r); $('.map', page).scrollIntoView({ behavior: 'smooth', block: 'center' }); },
    filter: { key: 'tracker', label: 'Trackers', options: ['A tracker was off', 'Both on'] },
    empty: 'No encounters found.',
    card: (r) => html`<div class="duo ${r.signal_off_flag ? 'off' : ''}">${ship(r.vessel_a_id, r.vessel_a)}<i>${encounterSign(r.signal_off_flag)}</i>${ship(r.vessel_b_id, r.vessel_b)}</div>
      <div class="body"><h3>${r.duration_hours} hours together</h3><span class="hint">${time(r.start_time)} to ${time(r.end_time)}</span><span class="hint">${r.near}</span>
        ${r.owner && html`<p class="note">Both ships belong to the same hidden owner: ${r.owner}.</p>`}</div>
      <div class="foot">${r.signal_off_flag ? html`<span class="badge critical"><i></i>${r.tracker}</span>` : html`<span class="badge good"><i></i>Both trackers on</span>`}</div>`,
    columns: [
      { key: 'vessel_a', label: 'Vessel', cell: (r) => shipCell(r.vessel_a_id, r.vessel_a) },
      { key: 'vessel_b', label: 'Met with', cell: (r) => shipCell(r.vessel_b_id, r.vessel_b) },
      { key: 'start_time', label: 'From', nowrap: true, cell: (r) => time(r.start_time) },
      { key: 'duration_hours', label: 'Together for', num: true, cell: (r) => hours(r.duration_hours) },
      { key: 'near', label: 'Place', cell: (r) => html`${r.near}<br><span class="hint">${position(r.latitude, r.longitude)}</span>` },
      { key: 'tracker', label: 'Trackers', cell: (r) => (r.signal_off_flag ? html`<span class="badge critical"><i></i>${r.tracker}</span>` : r.tracker) },
    ],
  });
  if ($('#detect')) detectionButton(reload);
}
