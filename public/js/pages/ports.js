import { html, show, $, api, can, pageHead, table, time, hours, position, recordDialog, deleteDialog, editColumn } from '../core.js';
import { country, flag, shipCell, shipPhoto, vesselOf } from '../visuals.js';
import { createMap, addPorts } from '../map.js';
import { openPort, portPicture } from '../port-card.js';

export default async function ports(page, { reload }) {
  const [list, visitRows] = await Promise.all([api('/ports'), api('/port-visits')]);
  const visits = visitRows.map((r) => ({ ...r, state: r.departure_time ? 'Departed' : 'In port', country: list.find((p) => p.port_id === r.port_id)?.country }));
  const editPorts = can('Analyst');
  const editVisits = can('Analyst', 'Inspector');
  show(page, html`${pageHead('Ports and visits', 'Arrivals and departures of every vessel.', html`${editPorts && html`<button class="btn" id="add-port">Add port</button>`}
      ${editVisits && html`<button class="btn primary" id="add-visit">Record visit</button>`}`)}
    <section class="panel"><h2>Ports</h2><p class="hint">Select a port to see it and the ships in it.</p><div id="ports"></div></section>
    <section class="panel"><h2>On the map</h2><p class="hint">Select an anchor to open the port.</p><div class="map" style="height:380px"></div></section>
    <section class="panel"><h2>Port visits</h2><div id="visits" style="margin-top:10px"></div></section>`);

  const editVisit = async (r = {}) => {
    const { vessels, ports: portList } = await api('/lookups');
    recordDialog({
      noun: 'port visit', path: '/port-visits', id: r.visit_id, after: reload,
      fields: [
        { name: 'vessel_id', label: 'Vessel', type: 'select', options: vessels, value: r.vessel_id, required: true },
        { name: 'port_id', label: 'Port', type: 'select', options: portList, value: r.port_id, required: true },
        { name: 'arrival_time', label: 'Arrival (UTC)', type: 'datetime-local', value: r.arrival_time, required: true },
        { name: 'departure_time', label: 'Departure (UTC)', type: 'datetime-local', value: r.departure_time, help: 'Leave empty while in port' },
      ],
    });
  };
  const editPort = async (r = {}) => {
    const { countries } = await api('/lookups');
    recordDialog({
      noun: 'port', path: '/ports', id: r.port_id, after: reload,
      fields: [
        { name: 'name', label: 'Name', value: r.name, required: true },
        { name: 'country_id', label: 'Country', type: 'select', options: countries, value: r.country_id, required: true },
        { name: 'latitude', label: 'Latitude', type: 'number', value: r.latitude, required: true },
        { name: 'longitude', label: 'Longitude', type: 'number', value: r.longitude, required: true },
        { name: 'description', label: 'About the port', type: 'textarea', value: r.description, full: true, help: 'A few lines, up to 600 characters' },
      ],
    });
  };
  table($('#visits'), {
    rows: visits,
    file: 'port-visits',
    filter: [{ key: 'state', label: 'Status', options: ['In port', 'Departed'] }, { key: 'port_name', label: 'Port', options: list.map((p) => p.name) }, { key: 'country', label: 'Country', options: [...new Set(list.map((p) => p.country))].sort() }],
    columns: [
      { key: 'vessel_name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.vessel_name) },
      { key: 'port_name', label: 'Port', cell: (r) => html`<button type="button" class="linkish" data-action="port">${r.port_name}</button><br><span class="hint">${country(r.country)}</span>`, actions: { port: openPort } },
      { key: 'arrival_time', label: 'Arrived', nowrap: true, cell: (r) => time(r.arrival_time) },
      { key: 'departure_time', label: 'Departed', nowrap: true, cell: (r) => time(r.departure_time) || html`<span class="badge good"><i></i>In port</span>` },
      { key: 'hours', label: 'Stay', num: true, cell: (r) => hours(r.hours) },
      ...(editVisits ? [editColumn(editVisit, (r) => deleteDialog({ noun: 'port visit', name: `${r.vessel_name} in ${r.port_name}`, path: `/port-visits/${r.visit_id}`, after: reload }))] : []),
    ],
  });
  table($('#ports'), {
    rows: list,
    pageSize: 12,
    file: 'ports',
    onRow: openPort,
    filter: { key: 'country', label: 'Country', options: [...new Set(list.map((p) => p.country))].sort() },
    card: (r) => {
      const here = visits.filter((v) => v.port_id === r.port_id && v.state === 'In port');
      return html`${portPicture(r.name)}<div class="body"><h3><button type="button" class="plain" data-action="open">${flag(r.country)} ${r.name}</button></h3><span class="hint">${r.country}</span></div>
        <div class="foot">${here.length ? html`<span class="moored">${here.slice(0, 4).map((v) => html`<span title="${v.vessel_name}">${shipPhoto(vesselOf(v.vessel_id)?.type_name)}</span>`)}</span><span>${here.length} in port</span>` : html`<span>No ship in port</span>`}<span>${r.visits} ${r.visits === 1 ? 'visit' : 'visits'}</span></div>`;
    },
    columns: [
      { key: 'name', label: 'Port', cell: (r) => html`<b>${r.name}</b>`, actions: { open: openPort } },
      { key: 'country', label: 'Country', cell: (r) => country(r.country) },
      { key: 'latitude', label: 'Position', nowrap: true, cell: (r) => position(r.latitude, r.longitude) },
      { key: 'in_port', label: 'In port now', num: true },
      { key: 'visits', label: 'Visits', num: true },
      ...(editPorts ? [editColumn(editPort, (r) => deleteDialog({ noun: 'port', name: r.name, path: `/ports/${r.port_id}`, after: reload }))] : []),
    ],
  });
  if (editVisits) $('#add-visit').onclick = () => editVisit();
  if (editPorts) $('#add-port').onclick = () => editPort();
  addPorts(createMap($('.map', page), { scrollWheelZoom: false, zoom: 4.5, center: [11, 60] }), list);
}
