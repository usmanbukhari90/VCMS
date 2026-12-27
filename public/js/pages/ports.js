import { html, show, $, api, can, pageHead, table, time, hours, position, vesselLink, recordDialog, deleteDialog, editColumn } from '../core.js';

export default async function ports(page, { reload }) {
  const [list, visitRows] = await Promise.all([api('/ports'), api('/port-visits')]);
  const visits = visitRows.map((r) => ({ ...r, state: r.departure_time ? 'Departed' : 'In port' }));
  const editPorts = can('Analyst');
  const editVisits = can('Analyst', 'Inspector');
  show(page, html`${pageHead('Ports and visits', 'Arrivals and departures of every vessel.', html`${editPorts && html`<button class="btn" id="add-port">Add port</button>`}
      ${editVisits && html`<button class="btn primary" id="add-visit">Record visit</button>`}`)}
    <section class="panel"><h2>Port visits</h2><div id="visits" style="margin-top:10px"></div></section>
    <section class="panel"><h2>Ports</h2><div id="ports" style="margin-top:10px"></div></section>`);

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
      ],
    });
  };
  table($('#visits'), {
    rows: visits,
    filter: { key: 'state', label: 'Status', options: ['In port', 'Departed'] },
    columns: [
      { key: 'vessel_name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.vessel_name) },
      { key: 'port_name', label: 'Port' },
      { key: 'arrival_time', label: 'Arrived', nowrap: true, cell: (r) => time(r.arrival_time) },
      { key: 'departure_time', label: 'Departed', nowrap: true, cell: (r) => time(r.departure_time) || 'In port' },
      { key: 'hours', label: 'Stay', num: true, cell: (r) => hours(r.hours) },
      ...(editVisits ? [editColumn(editVisit, (r) => deleteDialog({ noun: 'port visit', name: `${r.vessel_name} in ${r.port_name}`, path: `/port-visits/${r.visit_id}`, after: reload }))] : []),
    ],
  });
  table($('#ports'), {
    rows: list,
    columns: [
      { key: 'name', label: 'Port', cell: (r) => html`<b>${r.name}</b>` },
      { key: 'country', label: 'Country' },
      { key: 'latitude', label: 'Position', nowrap: true, cell: (r) => position(r.latitude, r.longitude) },
      { key: 'in_port', label: 'In port now', num: true },
      { key: 'visits', label: 'Visits', num: true },
      ...(editPorts ? [editColumn(editPort, (r) => deleteDialog({ noun: 'port', name: r.name, path: `/ports/${r.port_id}`, after: reload }))] : []),
    ],
  });
  if (editVisits) $('#add-visit').onclick = () => editVisit();
  if (editPorts) $('#add-port').onclick = () => editPort();
}
