import { html, show, $, api, can, pageHead, table, badge, meter, recordDialog } from '../core.js';
import { country, shipCell, shipPhoto, shipType, flag, companyLogo, companyCell } from '../visuals.js';

export async function vesselDialog(vessel, after) {
  const { types, countries } = await api('/lookups');
  recordDialog({
    noun: 'vessel', path: '/vessels', id: vessel?.vessel_id, after,
    fields: [
      { name: 'name', label: 'Name', value: vessel?.name, required: true, full: true },
      { name: 'imo_number', label: 'IMO number', value: vessel?.imo_number, required: true, help: '7 digits, unique' },
      { name: 'mmsi', label: 'MMSI', value: vessel?.mmsi, required: true, help: '9 digits, unique' },
      { name: 'type_id', label: 'Vessel type', type: 'select', options: types, value: vessel?.type_id, required: true },
      { name: 'flag_country_id', label: 'Flag country', type: 'select', options: countries, value: vessel?.flag_country_id, required: true },
      { name: 'gross_tonnage', label: 'Gross tonnage', type: 'number', value: vessel?.gross_tonnage },
      { name: 'build_year', label: 'Build year', type: 'number', step: 1, value: vessel?.build_year },
      { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive', 'Detained', 'Decommissioned'], value: vessel?.status || 'Active', required: true },
    ],
  });
}

export default async function vessels(page, { reload }) {
  const rows = await api('/vessels');
  const values = (key) => [...new Set(rows.map((r) => r[key]))].sort();
  const figure = (value, text) => html`<div><b>${value}</b><span>${text}</span></div>`;
  show(page, html`${pageHead('Vessels', 'Open a ship to see it in 3D, with its route, owners, silent periods and risk history.',
    can('Analyst') && html`<button class="btn primary" id="add">Add vessel</button>`)}
    <div class="figures">${figure(rows.length, 'ships in the register')}${figure(values('flag_country').length, 'flags')}
      ${figure(rows.filter((r) => r.risk_level === 'High').length, 'at high risk')}${figure(rows.filter((r) => r.active_alerts > 0).length, 'with unresolved alerts')}
      ${figure(rows.filter((r) => r.status !== 'Active').length, 'not active')}</div>
    <section class="panel" id="list"></section>`);
  table($('#list'), {
    rows,
    pageSize: 16,
    file: 'vessels',
    onRow: (r) => { location.hash = `#/vessels/${r.vessel_id}`; },
    filter: [{ key: 'risk_level', label: 'Risk', options: ['High', 'Medium', 'Low'] }, { key: 'type_name', label: 'Type', options: values('type_name') },
      { key: 'flag_country', label: 'Flag', options: values('flag_country') }],
    card: (r) => html`<div class="sea-stage">${shipPhoto(r.type_name)}</div>
      <div class="body"><div class="row"><h3><a href="#/vessels/${r.vessel_id}">${r.name}</a></h3>${badge(r.risk_level)}</div>
        <div class="row">${shipType(r.type_name)}<span class="with-flag">${flag(r.flag_country)}${r.flag_country}</span></div>
        <div class="with-logo">${r.registered_owner ? html`${companyLogo(r.registered_owner)}<span class="hint">${r.registered_owner}</span>` : html`<span class="hint">Owner unknown</span>`}</div></div>
      <div class="foot">${meter(r.risk_score, r.risk_level)}<span>${r.active_alerts ? `${r.active_alerts} ${r.active_alerts === 1 ? 'alert' : 'alerts'}` : 'No alerts'}</span>${badge(r.status)}</div>`,
    columns: [
      { key: 'name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.name) },
      { key: 'type_name', label: 'Type', nowrap: true, cell: (r) => shipType(r.type_name) },
      { key: 'flag_country', label: 'Flag', nowrap: true, cell: (r) => country(r.flag_country) },
      { key: 'imo_number', label: 'IMO' },
      { key: 'registered_owner', label: 'Registered owner', cell: (r) => (r.registered_owner ? companyCell(r.registered_owner) : 'Unknown') },
      { key: 'status', label: 'Status', cell: (r) => badge(r.status) },
      { key: 'active_alerts', label: 'Alerts', num: true },
      { key: 'risk_score', label: 'Risk', nowrap: true, cell: (r) => html`${meter(r.risk_score, r.risk_level)} <span class="hint">${r.risk_level}</span>` },
    ],
  });
  if ($('#add')) $('#add').onclick = () => vesselDialog(null, reload);
}
