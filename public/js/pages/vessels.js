import { html, show, $, api, can, pageHead, table, badge, meter, recordDialog } from '../core.js';
import { shipDrawing } from '../ships.js';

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
  show(page, html`${pageHead('Vessels', 'Open a vessel to see its route, owners, signal gaps and risk history.',
    can('Analyst') && html`<button class="btn primary" id="add">Add vessel</button>`)}
    <section class="panel" id="list"></section>`);
  table($('#list'), {
    rows,
    onRow: (r) => { location.hash = `#/vessels/${r.vessel_id}`; },
    filter: { key: 'risk_level', label: 'Risk', options: ['High', 'Medium', 'Low'] },
    columns: [
      { key: 'name', label: 'Vessel', cell: (r) => html`<div class="ship-cell"><span>${shipDrawing(r.type_name)}</span><div><a href="#/vessels/${r.vessel_id}"><b>${r.name}</b></a><br><span class="hint">IMO ${r.imo_number}, MMSI ${r.mmsi}</span></div></div>` },
      { key: 'type_name', label: 'Type' },
      { key: 'flag_country', label: 'Flag' },
      { key: 'registered_owner', label: 'Registered owner', cell: (r) => r.registered_owner || 'Unknown' },
      { key: 'status', label: 'Status', cell: (r) => badge(r.status) },
      { key: 'active_alerts', label: 'Active alerts', num: true },
      { key: 'risk_score', label: 'Risk', nowrap: true, cell: (r) => html`${meter(r.risk_score, r.risk_level)} <span class="hint">${r.risk_level}</span>` },
    ],
  });
  if ($('#add')) $('#add').onclick = () => vesselDialog(null, reload);
}
