import { html, show, $, api, can, pageHead, table, badge, day, vesselLink, formDialog, recordDialog, deleteDialog, editColumn, toast } from '../core.js';

const outcomes = ['Passed', 'Minor Deficiencies', 'Failed', 'Detained'];

export default async function inspections(page, { reload }) {
  const [rows, authorities] = await Promise.all([api('/inspections'), api('/authorities')]);
  const edit = can('Inspector');
  show(page, html`${pageHead('Inspections', 'Results of checks carried out in port or at sea. Saving one also updates the vessel status, its risk score and its alerts.',
    edit && html`<button class="btn primary" id="add">Record inspection</button>`)}
    <section class="panel" id="list"></section>
    <section class="panel"><div class="page-head"><h2>Authorities</h2>${edit && html`<button class="btn small" id="add-authority">Add authority</button>`}</div><div id="authorities"></div></section>`);

  table($('#list'), {
    rows,
    filter: { key: 'outcome', label: 'Outcome', options: outcomes },
    columns: [
      { key: 'inspection_date', label: 'Date', nowrap: true, cell: (r) => day(r.inspection_date) },
      { key: 'vessel_name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.vessel_name) },
      { key: 'authority_name', label: 'Authority' },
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
    columns: [{ key: 'name', label: 'Authority' }, { key: 'country', label: 'Country' }, { key: 'inspections', label: 'Inspections', num: true },
      ...(edit ? [editColumn(editAuthority, (r) => deleteDialog({ noun: 'authority', name: r.name, path: `/authorities/${r.authority_id}`, after: reload }))] : [])],
  });
  if (!edit) return;
  $('#add-authority').onclick = () => editAuthority();
  $('#add').onclick = async () => {
    const { vessels, authorities: list, ports } = await api('/lookups');
    formDialog({
      title: 'Record inspection',
      submit: 'Record inspection',
      fields: [
        { name: 'vessel_id', label: 'Vessel', type: 'select', options: vessels, required: true },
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
}
