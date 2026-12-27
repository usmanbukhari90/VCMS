import { html, show, $, api, can, pageHead, table, recordDialog, deleteDialog, editColumn } from '../core.js';

export default async function reference(page, { reload }) {
  const [countries, types] = await Promise.all([api('/countries'), api('/vessel-types')]);
  const admin = can();
  show(page, html`${pageHead('Reference data', 'Lists used by the other forms.')}
    <div class="cols"><section class="panel"><div class="page-head"><h2>Countries</h2>${admin && html`<button class="btn small" id="add-country">Add country</button>`}</div><div id="countries"></div></section>
    <section class="panel"><div class="page-head"><h2>Vessel types</h2>${admin && html`<button class="btn small" id="add-type">Add vessel type</button>`}</div><div id="types"></div></section></div>`);

  const editCountry = (r = {}) => recordDialog({
    noun: 'country', path: '/countries', id: r.country_id, after: reload,
    fields: [
      { name: 'name', label: 'Name', value: r.name, required: true },
      { name: 'iso_code', label: 'ISO code', value: r.iso_code, required: true, help: 'Two capital letters, for example PK' },
    ],
  });
  const editType = (r = {}) => recordDialog({
    noun: 'vessel type', path: '/vessel-types', id: r.type_id, after: reload,
    fields: [
      { name: 'type_name', label: 'Name', value: r.type_name, required: true, full: true },
      { name: 'description', label: 'Description', value: r.description, full: true },
    ],
  });
  table($('#countries'), {
    rows: countries,
    columns: [{ key: 'name', label: 'Name' }, { key: 'iso_code', label: 'ISO' }, { key: 'vessels', label: 'Vessels', num: true },
      ...(admin ? [editColumn(editCountry, (r) => deleteDialog({ noun: 'country', name: r.name, path: `/countries/${r.country_id}`, after: reload }))] : [])],
  });
  table($('#types'), {
    rows: types,
    columns: [{ key: 'type_name', label: 'Name', cell: (r) => html`<b>${r.type_name}</b><br><span class="hint">${r.description}</span>` }, { key: 'vessels', label: 'Vessels', num: true },
      ...(admin ? [editColumn(editType, (r) => deleteDialog({ noun: 'vessel type', name: r.type_name, path: `/vessel-types/${r.type_id}`, after: reload }))] : [])],
  });
  if (admin) {
    $('#add-country').onclick = () => editCountry();
    $('#add-type').onclick = () => editType();
  }
}
