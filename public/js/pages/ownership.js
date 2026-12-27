import { html, show, $, api, can, pageHead, table, day, vesselLink, formDialog, recordDialog, deleteDialog, editColumn, toast } from '../core.js';

const roles = ['Registered Owner', 'Beneficial Owner', 'Operator'];

export default async function ownership(page, { reload }) {
  const rows = (await api('/ownership')).map((r) => ({ ...r, period: r.end_date ? 'Past' : 'Current' }));
  const edit = can('Analyst');
  show(page, html`${pageHead('Ownership', 'Who owned or operated each vessel, and when. A vessel can have only one company per role at a time.',
    edit && html`<button class="btn" id="add">Add record</button><button class="btn primary" id="transfer">Transfer ownership</button>`)}
    <section class="panel" id="list"></section>`);

  const editRecord = async (r = {}) => {
    const { vessels, companies } = await api('/lookups');
    recordDialog({
      noun: 'ownership record', path: '/ownership', id: r.ownership_id, after: reload,
      fields: [
        { name: 'vessel_id', label: 'Vessel', type: 'select', options: vessels, value: r.vessel_id, required: true },
        { name: 'company_id', label: 'Company', type: 'select', options: companies, value: r.company_id, required: true },
        { name: 'role', label: 'Role', type: 'select', options: roles, value: r.role, required: true, full: true },
        { name: 'start_date', label: 'From', type: 'date', value: r.start_date, required: true },
        { name: 'end_date', label: 'Until', type: 'date', value: r.end_date, help: 'Leave empty if still current' },
      ],
    });
  };
  table($('#list'), {
    rows,
    filter: { key: 'period', label: 'Period', options: ['Current', 'Past'], value: 'Current' },
    columns: [
      { key: 'vessel_name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.vessel_name) },
      { key: 'role', label: 'Role' },
      { key: 'company_name', label: 'Company', cell: (r) => html`${r.company_name} ${r.is_shell_suspected ? html`<span class="tag shell">Suspected shell</span>` : ''}` },
      { key: 'start_date', label: 'From', nowrap: true, cell: (r) => day(r.start_date) },
      { key: 'end_date', label: 'Until', nowrap: true, cell: (r) => day(r.end_date) || 'Today' },
      ...(edit ? [editColumn(editRecord, (r) => deleteDialog({ noun: 'ownership record', name: `${r.company_name} as ${r.role} of ${r.vessel_name}`, path: `/ownership/${r.ownership_id}`, after: reload }))] : []),
    ],
  });
  if (!edit) return;
  $('#add').onclick = () => editRecord();
  $('#transfer').onclick = async () => {
    const { vessels, companies } = await api('/lookups');
    formDialog({
      title: 'Transfer ownership',
      about: 'Ends the current record the day before the transfer and starts a new one. Both are saved together or not at all.',
      submit: 'Transfer ownership',
      fields: [
        { name: 'vessel_id', label: 'Vessel', type: 'select', options: vessels, required: true },
        { name: 'role', label: 'Role', type: 'select', options: roles, value: 'Registered Owner', required: true },
        { name: 'company_id', label: 'New company', type: 'select', options: companies, required: true },
        { name: 'transfer_date', label: 'Transfer date', type: 'date', required: true },
      ],
      onSubmit: async (values) => {
        await api('/ownership/transfer', { method: 'POST', body: values });
        toast('Ownership transferred');
        reload();
      },
    });
  };
}
