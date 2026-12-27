import { html, show, $, api, can, pageHead, table, recordDialog, editColumn } from '../core.js';

export default async function settings(page, { reload }) {
  const rows = await api('/settings');
  show(page, html`${pageHead('Settings', 'Limits used by the detection and scoring procedures. A change applies to new pings and to the next detection or score calculation. Existing records stay as they are.')}
    <section class="panel" id="list"></section>`);
  table($('#list'), {
    rows,
    search: false,
    columns: [
      { key: 'description', label: 'Setting' },
      { key: 'setting_key', label: 'Name in the database', cell: (r) => html`<code>${r.setting_key}</code>` },
      { key: 'setting_value', label: 'Value', num: true },
      ...(can() ? [editColumn((r) => recordDialog({
        noun: 'setting', path: '/settings', id: r.setting_key, after: reload,
        fields: [{ name: 'setting_value', label: r.description, type: 'number', value: r.setting_value, required: true, full: true }],
      }))] : []),
    ],
  });
}
