import { html, show, $, api, state, pageHead, table, time, badge, recordDialog, editColumn } from '../core.js';

export default async function users(page, { reload }) {
  const rows = await api('/users');
  show(page, html`${pageHead('Users', 'New accounts start as Viewer. Change the role here to give someone more rights.')}
    <section class="panel" id="list"></section>
    <section class="panel"><h2>What each role can do</h2><dl class="facts" style="margin-top:10px">
      <dt>Viewer</dt><dd>See all pages and run reports</dd>
      <dt>Inspector</dt><dd>Also record inspections and port visits, and handle alerts</dd>
      <dt>Analyst</dt><dd>Also manage vessels, owners, zones and position data, run detection, and handle alerts</dd>
      <dt>Admin</dt><dd>Everything, including users and settings</dd></dl></section>`);
  table($('#list'), {
    rows,
    filter: { key: 'role', label: 'Role', options: ['Admin', 'Analyst', 'Inspector', 'Viewer'] },
    columns: [
      { key: 'username', label: 'Username', cell: (r) => html`<b>${r.username}</b>${r.user_id === state.user.user_id && ' (you)'}` },
      { key: 'full_name', label: 'Name' },
      { key: 'role', label: 'Role' },
      { key: 'is_active', label: 'Account', cell: (r) => badge(r.is_active ? 'Active' : 'Inactive') },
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
