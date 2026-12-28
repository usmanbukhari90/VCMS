import { html, show, $, api, can, pageHead, table, recordDialog, deleteDialog, editColumn } from '../core.js';
import { flag, shipPhoto, shipType } from '../visuals.js';

export default async function reference(page, { reload }) {
  const [countries, types] = await Promise.all([api('/countries'), api('/vessel-types')]);
  const admin = can();
  show(page, html`${pageHead('Reference data', 'Countries and ship types that the other pages choose from.')}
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
    file: 'countries',
    columns: [{ key: 'name', label: 'Country', cell: (r) => html`<span class="with-flag big-flag">${flag(r.name)}<b>${r.name}</b></span>` }, { key: 'iso_code', label: 'ISO' }, { key: 'vessels', label: 'Vessels', num: true },
      ...(admin ? [editColumn(editCountry, (r) => deleteDialog({ noun: 'country', name: r.name, path: `/countries/${r.country_id}`, after: reload }))] : [])],
  });
  table($('#types'), {
    rows: types,
    file: 'vessel-types',
    columns: [{ key: 'type_name', label: 'Ship type', cell: (r) => html`<div class="ship-cell">${shipPhoto(r.type_name)}<div><b>${shipType(r.type_name)}</b><span class="hint">${r.description}</span></div></div>` }, { key: 'vessels', label: 'Vessels', num: true },
      ...(admin ? [editColumn(editType, (r) => deleteDialog({ noun: 'vessel type', name: r.type_name, path: `/vessel-types/${r.type_id}`, after: reload }))] : [])],
  });
  if (admin) {
    $('#add-country').onclick = () => editCountry();
    $('#add-type').onclick = () => editType();
  }
}
