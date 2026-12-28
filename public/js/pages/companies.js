import { html, show, $, api, can, pageHead, table, day, badge, recordDialog, deleteDialog } from '../core.js';
import { country, flag, companyLogo, shipPhoto, vesselOf } from '../visuals.js';

const shell = html`<span class="tag shell">Suspected shell</span>`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Family of a company, drawn as an organisation chart from parent_company_id
function chart(all, company, current) {
  const children = all.filter((c) => c.parent_company_id === company.company_id);
  return html`<li><button type="button" data-company="${company.company_id}" class="${company === current ? 'here' : ''} ${company.is_shell_suspected ? 'suspect' : ''}">${companyLogo(company.name)}<b>${company.name}</b>
    <small>${flag(company.country)} ${count(company.vessels, 'ship', 'ships')}</small></button>
    ${children.length > 0 && html`<ul>${children.map((c) => chart(all, c, current))}</ul>`}</li>`;
}

export default async function companies(page, { id, reload }) {
  const [rows, controllers, ownership] = await Promise.all([api('/companies'), api('/controllers'), api('/ownership')]);
  const edit = can('Analyst');
  const find = (key) => rows.find((c) => c.company_id === Number(key));
  let current = find(id) || find(controllers[0]?.controller_id) || rows[0];

  show(page, html`${pageHead('Companies', 'Who owns and operates the ships, and who stands behind them.', edit && html`<button class="btn primary" id="add">Add company</button>`)}
    <div class="company-layout"><section class="panel" id="list"></section><section class="panel profile" id="profile" aria-live="polite"></section></div>
    <section class="panel" style="margin-top:16px"><h2>Who controls ships through other companies</h2>
      <p class="hint">These companies are at the top of a chain and hold more than one ship through different companies.</p>
      <div class="controllers">${controllers.length ? controllers.map((c) => html`<article>
        <button type="button" data-company="${c.controller_id}">${companyLogo(c.controller)}<span><b>${c.controller}</b><small>${flag(c.country)} ${c.country}</small></span></button>
        <p>${count(c.vessels_controlled, 'ship', 'ships')} through ${count(c.companies_used, 'company', 'companies')}${c.suspected_shells ? html`. <b class="bad-text">${count(c.suspected_shells, 'is a suspected shell', 'are suspected shells')}.</b>` : '.'}</p>
        <div class="mini-ships">${c.vessels.split(', ').map((name) => html`<a href="#/vessels/${vesselOf(name)?.vessel_id}">${shipPhoto(vesselOf(name)?.type_name)}<small>${name}</small></a>`)}</div></article>`)
    : html`<p class="empty">No company controls several ships this way.</p>`}</div></section>`);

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
        { name: 'description', label: 'What the company does', type: 'textarea', value: r.description, full: true, help: 'A few lines, up to 600 characters' },
      ],
    });
  };
  table($('#list'), {
    rows,
    pageSize: 9,
    file: 'companies',
    filter: { key: 'country', label: 'Country', options: [...new Set(rows.map((r) => r.country))].sort() },
    onRow: (r) => select(r),
    columns: [
      { key: 'name', label: 'Company', cell: (r) => html`<div class="company-cell" data-row="${r.company_id}">${companyLogo(r.name)}<div><b>${r.name}</b><span class="hint">${flag(r.country)}${r.country}</span>${r.is_shell_suspected ? shell : ''}</div></div>` },
      { key: 'vessels', label: 'Ships', num: true },
    ],
  });

  function select(company, scroll = false) {
    current = company;
    history.replaceState(null, '', `#/companies/${company.company_id}`);
    const parent = find(company.parent_company_id);
    let top = company;
    while (find(top.parent_company_id)) top = find(top.parent_company_id);
    const daughters = rows.filter((c) => c.parent_company_id === company.company_id);
    const held = ownership.filter((o) => o.company_id === company.company_id);
    const now = held.filter((o) => !o.end_date);
    const before = held.filter((o) => o.end_date);
    const ships = [...new Set(now.map((o) => o.vessel_id))];
    show($('#profile'), html`<header>${companyLogo(company.name)}<div><h2>${company.name}</h2><p>${country(company.country)} ${company.is_shell_suspected ? shell : ''}</p></div>
      ${edit && html`<div class="actions"><button class="btn small" id="edit">Edit</button><button class="btn small danger" id="remove">Delete</button></div>`}</header>
      <p class="about">${company.description || 'No description has been written for this company yet.'}</p>
      ${company.is_shell_suspected ? html`<p class="note">A shell company exists mainly on paper. It is often used to hide who really owns a ship.</p>` : ''}
      <dl class="fact-grid"><div><dt>Founded</dt><dd>${day(company.incorporation_date) || 'Unknown'}</dd></div>
        <div><dt>Position</dt><dd>${parent ? `Belongs to ${parent.name}` : daughters.length ? 'Top of its group' : 'Independent'}</dd></div>
        <div><dt>Daughter companies</dt><dd>${daughters.length}</dd></div><div><dt>Ships held in the past</dt><dd>${before.length ? before.map((o) => o.vessel_name).join(', ') : 'None'}</dd></div></dl>
      <h3>Ships today</h3>${ships.length ? html`<div class="mini-ships big">${ships.map((key) => {
        const v = vesselOf(key);
        return html`<a href="#/vessels/${key}">${shipPhoto(v?.type_name)}<b>${flag(v?.flag_country)} ${v?.name}</b><small>${now.filter((o) => o.vessel_id === key).map((o) => o.role).join(', ')}</small>${v && badge(v.risk_level)}</a>`;
      })}</div>` : html`<p class="hint">${company.name} holds no ship directly.${daughters.length ? ' Its daughter companies do.' : ''}</p>`}
      ${(parent || daughters.length > 0) && html`<h3>Company family</h3><div class="org-wrap"><ul class="org">${chart(rows, top, company)}</ul></div>`}`);
    page.querySelectorAll('#list tr').forEach((tr) => tr.classList.toggle('chosen', Boolean(tr.querySelector(`[data-row="${company.company_id}"]`))));
    if (edit) {
      $('#edit').onclick = () => editCompany(company);
      $('#remove').onclick = () => deleteDialog({ noun: 'company', name: company.name, path: `/companies/${company.company_id}`, after: () => { history.replaceState(null, '', '#/companies'); reload(); } });
    }
    if (scroll || innerWidth < 1050) $('#profile').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  page.addEventListener('click', (e) => {
    const button = e.target.closest('[data-company]');
    if (button) select(find(button.dataset.company), !button.closest('.org'));
  });
  if (edit) $('#add').onclick = () => editCompany();
  if (current && (id || innerWidth >= 1050)) select(current);
}
