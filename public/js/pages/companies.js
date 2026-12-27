import { html, show, $, api, can, pageHead, table, day, recordDialog, deleteDialog, editColumn } from '../core.js';

// Parent / subsidiary tree, built from parent_company_id
function tree(companies, parent = null) {
  const children = companies.filter((c) => c.parent_company_id === parent);
  return children.length ? html`<ul class="${parent === null ? 'tree' : ''}">${children.map((c) => html`<li><div><b>${c.name}</b>
    <span class="hint">${c.country}${c.vessels ? `, ${c.vessels} ${c.vessels === 1 ? 'vessel' : 'vessels'}` : ''}</span>
    ${c.is_shell_suspected ? html`<span class="tag shell">Suspected shell</span>` : ''}</div>${tree(companies, c.company_id)}</li>`)}</ul>` : '';
}

export default async function companies(page, { reload }) {
  const [rows, controllers] = await Promise.all([api('/companies'), api('/controllers')]);
  const edit = can('Analyst');
  show(page, html`${pageHead('Companies', 'Owners and operators, and the parent companies behind them.', edit && html`<button class="btn primary" id="add">Add company</button>`)}
    <div class="cols" style="margin-top:0"><section class="panel"><h2>Who really controls several ships</h2>
      <p class="hint">Top-level companies that hold more than one vessel through different companies.</p>
      ${controllers.length ? controllers.map((c) => html`<div class="feed-item"><h3>${c.controller}</h3>
        <p>${c.vessels_controlled} vessels through ${c.companies_used} companies${c.suspected_shells ? html`, <b>${c.suspected_shells} of them suspected shells</b>` : ''}</p>
        <p class="hint">Vessels: ${c.vessels}</p><p class="hint">Through: ${c.through_companies}</p></div>`)
        : html`<p class="empty">No company controls several vessels this way.</p>`}</section>
      <section class="panel"><h2>Ownership structure</h2><p class="hint">Each branch belongs to the company above it.</p>${tree(rows)}</section></div>
    <section class="panel" style="margin-top:16px"><h2>All companies</h2><div id="list" style="margin-top:10px"></div></section>`);

  const editCompany = async (r = {}) => {
    const { countries } = await api('/lookups');
    recordDialog({
      noun: 'company', path: '/companies', id: r.company_id, after: reload,
      fields: [
        { name: 'name', label: 'Name', value: r.name, required: true, full: true },
        { name: 'registered_country_id', label: 'Registered in', type: 'select', options: countries, value: r.registered_country_id, required: true },
        { name: 'parent_company_id', label: 'Parent company', type: 'select', value: r.parent_company_id,
          options: rows.filter((c) => c.company_id !== r.company_id).map((c) => ({ id: c.company_id, name: c.name })), help: 'None for a top-level company' },
        { name: 'incorporation_date', label: 'Incorporated on', type: 'date', value: r.incorporation_date },
        { name: 'is_shell_suspected', label: 'Suspected shell company', type: 'checkbox', value: r.is_shell_suspected },
      ],
    });
  };
  table($('#list'), {
    rows,
    columns: [
      { key: 'name', label: 'Company', cell: (r) => html`<b>${r.name}</b> ${r.is_shell_suspected ? html`<span class="tag shell">Suspected shell</span>` : ''}` },
      { key: 'country', label: 'Registered in' },
      { key: 'parent_name', label: 'Parent company', cell: (r) => r.parent_name || 'None (top level)' },
      { key: 'incorporation_date', label: 'Incorporated', nowrap: true, cell: (r) => day(r.incorporation_date) },
      { key: 'vessels', label: 'Vessels', num: true },
      ...(edit ? [editColumn(editCompany, (r) => deleteDialog({ noun: 'company', name: r.name, path: `/companies/${r.company_id}`, after: reload }))] : []),
    ],
  });
  if (edit) $('#add').onclick = () => editCompany();
}
