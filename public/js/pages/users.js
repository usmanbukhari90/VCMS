import { html, show, $, api, state, pageHead, table, time, badge, recordDialog, editColumn } from '../core.js';
import { icon } from '../icons.js';

const roles = ['Viewer', 'Inspector', 'Analyst', 'Admin'];
const rights = [
  ['See all pages and run reports'],
  ['Work on alerts', 'Inspector', 'Analyst'],
  ['Record port visits', 'Inspector', 'Analyst'],
  ['Record inspections and manage authorities', 'Inspector'],
  ['Manage vessels, companies, owners, zones and ports', 'Analyst'],
  ['Add position data, run detection, calculate risk', 'Analyst'],
  ['Manage users, settings and reference data', 'Admin'],
];
const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const tone = { Admin: '#8c3b1f', Analyst: '#0f5f80', Inspector: '#1d6b52', Viewer: '#647a84' };
const person = (r) => html`<div class="company-cell"><span class="face" style="background:${tone[r.role]}">${initials(r.full_name)}</span><div><b>${r.full_name}</b>${r.user_id === state.user.user_id && ' (you)'}<span class="hint">${r.username}</span></div></div>`;

export default async function users(page, { reload }) {
  const rows = (await api('/users')).map((r) => ({ ...r, account: r.is_active ? 'Active' : 'Inactive' }));
  const count = (role) => rows.filter((r) => r.role === role && r.is_active).length;
  show(page, html`${pageHead('Users', 'New accounts start as Viewer. Change the role here to give someone more rights.')}
    <div class="figures">${[...roles].reverse().map((r) => html`<div><b>${count(r)}</b><span>active ${r.toLowerCase()}${count(r) === 1 ? '' : 's'}</span></div>`)}</div>
    <section class="panel" id="list"></section>
    <section class="panel"><h2>What each role can do</h2><div class="table-wrap" style="margin-top:10px"><table class="matrix"><thead><tr><th><span>Action</span></th>${roles.map((r) => html`<th><span>${r}</span></th>`)}</tr></thead>
      <tbody>${rights.map(([text, ...who]) => html`<tr><td>${text}</td>${roles.map((r) => html`<td>${r === 'Admin' || who.includes(r) || !who.length ? html`<span class="yes">${icon('check')}<span class="sr">Yes</span></span>` : html`<span class="hint">No</span>`}</td>`)}</tr>`)}</tbody></table></div></section>`);
  table($('#list'), {
    rows,
    filter: [{ key: 'role', label: 'Role', options: roles }, { key: 'account', label: 'Account', options: ['Active', 'Inactive'] }],
    columns: [
      { key: 'full_name', label: 'User', cell: person },
      { key: 'role', label: 'Role' },
      { key: 'is_active', label: 'Account', cell: (r) => badge(r.account) },
      { key: 'last_login', label: 'Last sign-in', nowrap: true, cell: (r) => time(r.last_login) || 'Never' },
      editColumn((r) => recordDialog({
        noun: 'user', path: '/users', id: r.user_id, after: reload,
        fields: [
          { name: 'full_name', label: 'Name', value: r.full_name, required: true, full: true },
          { name: 'role', label: 'Role', type: 'select', options: ['Admin', 'Analyst', 'Inspector', 'Viewer'], value: r.role, required: true },
          { name: 'is_active', label: 'Account is active', type: 'checkbox', value: r.is_active },
        ],
      })),
    ],
  });
}
