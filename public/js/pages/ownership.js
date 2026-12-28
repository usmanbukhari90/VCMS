import { html, show, $, api, can, pageHead, table, day, badge, formDialog, recordDialog, deleteDialog, editColumn, toast } from '../core.js';
import { shipCell, shipPhoto, shipType, companyCell, companyLogo, flag, vesselOf } from '../visuals.js';

const roles = ['Registered Owner', 'Beneficial Owner', 'Operator'];

export default async function ownership(page, { reload }) {
  const rows = (await api('/ownership')).map((r) => ({ ...r, period: r.end_date ? 'Past' : 'Current' }));
  const edit = can('Analyst');
  show(page, html`${pageHead('Ownership', 'Who owned or operated each vessel, and when. A vessel can have only one company per role at a time.',
    edit && html`<button class="btn" id="add">Add record</button><button class="btn primary" id="transfer">Transfer ownership</button>`)}
    <section class="panel"><h2>Ship by ship</h2><p class="hint">Each ship with the companies that hold it today, and how many owned it before.</p><div id="ships"></div></section>
    <section class="panel"><h2>All records</h2><div id="list" style="margin-top:10px"></div></section>`);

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
  // one row per ship, built from its records
  const ships = [...new Set(rows.map((r) => r.vessel_id))].map((id) => {
    const own = rows.filter((r) => r.vessel_id === id);
    const now = own.filter((r) => !r.end_date);
    const past = own.filter((r) => r.end_date).sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
    const v = vesselOf(id) || {};
    return { ...v, vessel_id: id, name: own[0].vessel_name, now, past, companies: own.map((r) => r.company_name).join(' '),
      suspicion: now.some((r) => r.is_shell_suspected) ? 'Shell company involved' : past.length > 1 ? 'Changed hands often' : 'Nothing unusual' };
  }).sort((a, b) => b.risk_score - a.risk_score);
  table($('#ships'), {
    rows: ships,
    pageSize: 6,
    filter: { key: 'suspicion', label: 'Ownership', options: ['Shell company involved', 'Changed hands often', 'Nothing unusual'] },
    card: (r) => html`<div class="sea-stage">${shipPhoto(r.type_name)}</div><div class="body">
      <div class="row"><h3><a href="#/vessels/${r.vessel_id}">${flag(r.flag_country)} ${r.name}</a></h3>${badge(r.risk_level)}</div>${shipType(r.type_name)}
      <ul class="holders">${r.now.map((o) => html`<li><small>${o.role} since ${day(o.start_date)}</small>${companyCell(o.company_name)}</li>`)}${!r.now.length && html`<li class="hint">No current owner is recorded.</li>`}</ul></div>
      <div class="foot">${r.past.length ? html`<span>Before:</span><span class="past-logos">${r.past.map((o) => html`<span title="${o.company_name}, ${day(o.start_date)} to ${day(o.end_date)}">${companyLogo(o.company_name)}</span>`)}</span>` : html`<span>No earlier owners</span>`}
        <span>${r.suspicion !== 'Nothing unusual' ? html`<span class="badge high"><i></i>${r.suspicion}</span>` : ''}</span></div>`,
    columns: [
      { key: 'name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.name) },
      { key: 'companies', label: 'Held by', cell: (r) => r.now.map((o) => companyCell(o.company_name, o.role)) },
      { key: 'suspicion', label: 'Ownership' },
    ],
  });
  table($('#list'), {
    rows,
    file: 'ownership',
    filter: [{ key: 'period', label: 'Period', options: ['Current', 'Past'], value: 'Current' }, { key: 'role', label: 'Role', options: roles }],
    columns: [
      { key: 'vessel_name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.vessel_name) },
      { key: 'role', label: 'Role' },
      { key: 'company_name', label: 'Company', cell: (r) => companyCell(r.company_name) },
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
