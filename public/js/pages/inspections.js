import { html, show, $, api, can, pageHead, table, badge, day, formDialog, recordDialog, deleteDialog, editColumn, toast } from '../core.js';
import { country, shipCell, shipPhoto, flag, vesselOf } from '../visuals.js';
import { shareBar } from '../charts.js';

const outcomes = ['Passed', 'Minor Deficiencies', 'Failed', 'Detained'];

export default async function inspections(page, { reload }) {
  const [rows, authorities, next] = await Promise.all([api('/inspections'), api('/authorities'), api('/reports/inspect-first').catch(() => ({ rows: [] }))]);
  const due = next.rows.map((r) => ({ ...r, ship: vesselOf(Object.values(r).find((v) => typeof v === 'string' && vesselOf(v))) })).filter((r) => r.ship).slice(0, 6);
  const lastOf = (id) => rows.find((r) => r.vessel_id === id);
  const edit = can('Inspector');
  show(page, html`${pageHead('Inspections', 'Results of checks carried out in port or at sea. Saving one also updates the vessel status, its risk score and its alerts.',
    edit && html`<button class="btn primary" id="add">Record inspection</button>`)}
    <div class="cols wide-left" style="margin:0 0 16px"><section class="panel"><h2>Inspect these ships next</h2><p class="hint">Medium or high risk, and not inspected in the last 60 days.</p>
      ${due.length ? html`<div class="mini-ships big">${due.map(({ ship }) => html`<div class="due"><a href="#/vessels/${ship.vessel_id}">${shipPhoto(ship.type_name)}<b>${flag(ship.flag_country)} ${ship.name}</b>
        <small>${lastOf(ship.vessel_id) ? `Last inspected ${day(lastOf(ship.vessel_id).inspection_date)}` : 'Never inspected'}</small>${badge(ship.risk_level)}</a>${edit && html`<button class="btn small" data-inspect="${ship.vessel_id}">Record inspection</button>`}</div>`)}</div>` : html`<p class="empty">Every risky ship was inspected recently.</p>`}</section>
      <section class="panel"><h2>Results so far</h2><p class="hint">${rows.length} inspections.</p><div id="results"></div></section></div>
    <section class="panel" id="list"></section>
    <section class="panel"><div class="page-head"><h2>Authorities</h2>${edit && html`<button class="btn small" id="add-authority">Add authority</button>`}</div><div id="authorities"></div></section>`);

  shareBar($('#results'), [['Passed', 'var(--good)'], ['Minor Deficiencies', 'var(--warning)'], ['Failed', 'var(--serious)'], ['Detained', 'var(--critical)']].map(([label, color]) => ({ label, color, value: rows.filter((r) => r.outcome === label).length })));
  table($('#list'), {
    rows,
    file: 'inspections',
    filter: [{ key: 'outcome', label: 'Outcome', options: outcomes }, { key: 'authority_name', label: 'Authority', options: authorities.map((a) => a.name) }],
    columns: [
      { key: 'inspection_date', label: 'Date', nowrap: true, cell: (r) => day(r.inspection_date) },
      { key: 'vessel_name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.vessel_name) },
      { key: 'authority_name', label: 'Authority', cell: (r) => html`<span class="with-flag">${flag(authorities.find((a) => a.authority_id === r.authority_id)?.country)}${r.authority_name}</span>` },
      { key: 'port_name', label: 'Place', cell: (r) => r.port_name || 'At sea' },
      { key: 'outcome', label: 'Outcome', cell: (r) => badge(r.outcome) },
      { key: 'notes', label: 'Notes' },
    ],
  });
  const editAuthority = async (r = {}) => {
    const { countries } = await api('/lookups');
    recordDialog({
      noun: 'authority', path: '/authorities', id: r.authority_id, after: reload,
      fields: [
        { name: 'name', label: 'Name', value: r.name, required: true, full: true },
        { name: 'country_id', label: 'Country', type: 'select', options: countries, value: r.country_id, required: true },
      ],
    });
  };
  table($('#authorities'), {
    rows: authorities,
    columns: [{ key: 'name', label: 'Authority' }, { key: 'country', label: 'Country', cell: (r) => country(r.country) }, { key: 'inspections', label: 'Inspections', num: true },
      ...(edit ? [editColumn(editAuthority, (r) => deleteDialog({ noun: 'authority', name: r.name, path: `/authorities/${r.authority_id}`, after: reload }))] : [])],
  });
  if (!edit) return;
  $('#add-authority').onclick = () => editAuthority();
  const inspect = async (vessel) => {
    const { vessels, authorities: list, ports } = await api('/lookups');
    formDialog({
      title: 'Record inspection',
      submit: 'Record inspection',
      fields: [
        { name: 'vessel_id', label: 'Vessel', type: 'select', options: vessels, value: vessel, required: true },
        { name: 'inspection_date', label: 'Date', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
        { name: 'authority_id', label: 'Authority', type: 'select', options: list, required: true, full: true },
        { name: 'port_id', label: 'Port', type: 'select', options: ports, help: 'None if inspected at sea' },
        { name: 'outcome', label: 'Outcome', type: 'select', options: outcomes, required: true },
        { name: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
      onSubmit: async (values) => {
        await api('/inspections', { method: 'POST', body: values });
        toast('Inspection recorded and risk score updated');
        reload();
      },
    });
  };
  $('#add').onclick = () => inspect();
  page.addEventListener('click', (e) => { if (e.target.dataset.inspect) inspect(e.target.dataset.inspect); });
}
