// Shared helpers: safe HTML, API calls, tables, dialogs and messages.

export const state = { user: null };

// ---- Safe HTML ----
// html`...` escapes every inserted value, so data from the database can never
// run as code in the page. Nested html`...` parts and arrays are kept as they are.
class Html {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}
const escapeText = (value) => String(value ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const render = (value) => (value instanceof Html ? value.text
  : Array.isArray(value) ? value.map(render).join('')
    : value === false || value === null || value === undefined ? '' : escapeText(value));
export function html(strings, ...values) {
  return new Html(strings.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));
}
export function show(element, content) {
  element.innerHTML = render(content);
  return element;
}
export const $ = (selector, root = document) => root.querySelector(selector);

// ---- API ----
export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('The server is not answering. Is "npm start" still running?');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && state.user) {
      state.user = null;
      window.dispatchEvent(new Event('signed-out'));
    }
    const error = new Error(data.error || 'The request failed.');
    error.status = response.status;
    throw error;
  }
  return data;
}
export const can = (...roles) => state.user?.role === 'Admin' || roles.includes(state.user?.role);

// ---- Formatting (all times are UTC) ----
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function day(value) {
  if (!value) return '';
  const [y, m, d] = value.slice(0, 10).split('-');
  return `${Number(d)} ${months[m - 1]} ${y}`;
}
export const time = (value) => (value ? `${day(value)}, ${value.slice(11, 16)}` : '');
export const hours = (value) => (value === null || value === undefined ? '' : `${Number(value)} h`);
export const position = (lat, lon) => (lat === null || lat === undefined ? ''
  : `${Math.abs(lat).toFixed(2)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(2)}°${lon < 0 ? 'W' : 'E'}`);

const badgeClass = {
  Critical: 'critical', High: 'high', Medium: 'medium', Low: '',
  Passed: 'good', 'Minor Deficiencies': 'medium', Failed: 'high', Detained: 'critical',
  Active: 'good', Open: 'high', 'Under Review': 'medium', Resolved: 'good',
};
export const badge = (label) => html`<span class="badge ${badgeClass[label] ?? ''}"><i></i>${label}</span>`;
// Score as a number and a short bar in the colour of its risk level
export const meter = (score, level) => html`<span class="meter ${String(level).toLowerCase()}"><b>${score}</b><span><i style="width:${Math.min(100, Number(score) || 0)}%"></i></span></span>`;
export const vesselLink = (id, name) => html`<a href="#/vessels/${id}">${name}</a>`;

export function toast(message, bad = false) {
  const element = document.createElement('div');
  element.className = `toast${bad ? ' bad' : ''}`;
  element.textContent = message;
  $('#toasts').append(element);
  setTimeout(() => element.remove(), bad ? 7000 : 4000);
}

// ---- Page heading ----
export const logo = html`<svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="12" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M13 4l5 16-5-4-5 4z" fill="currentColor"/></svg>`;
export const pageHead = (title, about, actions = '') => html`
  <div class="page-head"><div><h1>${title}</h1>${about && html`<p>${about}</p>`}</div>
  <div class="actions">${actions}</div></div>`;

// ---- Table with search, filter, sorting and pages ----
// columns: { key, label, cell(row), num, nowrap, sort(row) }
// filter:  { key, label, options, value } or a list of them
// card:    function that draws one row as a card; adds a Cards / Table switch
// file:    name of the CSV file; adds a Download button
export function table(target, { columns, rows, onRow, filter, card, cards = true, file, search = true, pageSize = 15, empty = 'Nothing to show yet.' }) {
  const filters = [filter].flat().filter(Boolean);
  const choices = filters.map((f) => f.value || '');
  let asCards = Boolean(card && cards);
  let sortKey = null;
  let descending = false;
  let page = 0;
  let text = '';

  show(target, html`
    ${(search || filters.length > 0 || card || file) && html`<div class="table-tools">
      ${search && html`<input type="search" placeholder="Search this table" aria-label="Search this table">`}
      ${filters.map((f, i) => html`<select data-filter="${i}" aria-label="${f.label}"><option value="">${f.label}: all</option>
        ${f.options.map((o) => html`<option ${o === choices[i] ? 'selected' : ''}>${o}</option>`)}</select>`)}
      <span class="count"></span>
      ${card && html`<span class="switch-view"><button type="button" data-view="cards" aria-pressed="${asCards}">Cards</button><button type="button" data-view="table" aria-pressed="${!asCards}">Table</button></span>`}
      ${file && html`<button type="button" class="btn small" data-csv>Download CSV</button>`}</div>`}
    ${card && html`<div class="cards" ${asCards ? '' : 'hidden'}></div>`}
    <div class="table-wrap" ${asCards ? 'hidden' : ''}><table><thead><tr>${columns.map((c) => html`
      <th class="${c.num ? 'num' : ''}">${c.key ? html`<button type="button" data-sort="${c.key}">${c.label}<span aria-hidden="true"></span></button>`
        : html`<span>${c.label}</span>`}</th>`)}</tr></thead><tbody></tbody></table></div>
    <div class="pager" hidden><button class="btn small" data-page="-1">Previous</button><span></span><button class="btn small" data-page="1">Next</button></div>`);

  const searchable = rows.map((row) => Object.values(row).join(' ').toLowerCase());
  const valueOf = (row) => {
    const column = columns.find((c) => c.key === sortKey);
    return column.sort ? column.sort(row) : row[sortKey];
  };
  let visible = [];

  function draw() {
    visible = rows.filter((row, i) => (!text || searchable[i].includes(text)) && filters.every((f, k) => !choices[k] || String(row[f.key]) === choices[k]));
    if (sortKey) {
      visible.sort((a, b) => {
        const [x, y] = [valueOf(a), valueOf(b)];
        if (x === y) return 0;
        if (x === null || x === undefined) return 1;        // empty values always last
        if (y === null || y === undefined) return -1;
        const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true });
        return descending ? -order : order;
      });
    }
    const pages = Math.max(1, Math.ceil(visible.length / pageSize));
    page = Math.min(page, pages - 1);
    const slice = visible.slice(page * pageSize, (page + 1) * pageSize);
    if (card) {
      show($('.cards', target), slice.length ? slice.map((row, i) => html`<article class="card-item ${onRow ? 'click' : ''}" data-i="${page * pageSize + i}">${card(row)}</article>`)
        : html`<p class="empty">${rows.length ? 'No match for this search.' : empty}</p>`);
    }
    show($('tbody', target), slice.length ? slice.map((row, i) => html`
      <tr class="${onRow ? 'click' : ''}" data-i="${page * pageSize + i}">${columns.map((c) => html`
        <td class="${c.num ? 'num' : ''} ${c.nowrap ? 'nowrap' : ''}">${c.cell ? c.cell(row) : row[c.key]}</td>`)}</tr>`)
      : html`<tr><td colspan="${columns.length}" class="empty">${rows.length ? 'No match for this search.' : empty}</td></tr>`);
    const count = $('.count', target);
    if (count) count.textContent = `${visible.length} ${visible.length === 1 ? 'record' : 'records'}`;
    const pager = $('.pager', target);
    pager.hidden = pages < 2;
    $('span', pager).textContent = `Page ${page + 1} of ${pages}`;
    $('[data-page="-1"]', pager).disabled = page === 0;
    $('[data-page="1"]', pager).disabled = page === pages - 1;
  }

  $('input[type=search]', target)?.addEventListener('input', (e) => { text = e.target.value.trim().toLowerCase(); page = 0; draw(); });
  $('.table-tools', target)?.addEventListener('change', (e) => {
    if (e.target.dataset.filter) { choices[e.target.dataset.filter] = e.target.value; page = 0; draw(); }
  });
  $('.table-tools', target)?.addEventListener('click', (e) => {
    const { view } = e.target.dataset;
    if (view) {
      asCards = view === 'cards';
      $('.cards', target).hidden = !asCards;
      $('.table-wrap', target).hidden = asCards;
      target.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
    }
    if (e.target.closest('[data-csv]')) downloadCsv(file, columns.filter((c) => c.key), visible);
  });
  $('thead', target).addEventListener('click', (e) => {
    const button = e.target.closest('[data-sort]');
    if (!button) return;
    descending = sortKey === button.dataset.sort ? !descending : false;
    sortKey = button.dataset.sort;
    target.querySelectorAll('[data-sort] span').forEach((s) => { s.textContent = ''; });
    $('span', button).textContent = descending ? ' ↓' : ' ↑';
    draw();
  });
  $('.pager', target).addEventListener('click', (e) => {
    if (e.target.dataset.page) { page += Number(e.target.dataset.page); draw(); }
  });
  // Buttons with data-action="name" inside a row call columns' action handlers
  const press = (e) => {
    const row = visible[e.target.closest('[data-i]')?.dataset.i];
    if (!row) return;
    const action = e.target.closest('[data-action]');
    if (action) {
      const handler = columns.find((c) => c.actions?.[action.dataset.action])?.actions[action.dataset.action];
      handler?.(row);
    } else if (onRow && !e.target.closest('a, button, select')) {
      onRow(row, e.target.closest('[data-i]'));
    }
  };
  $('tbody', target).addEventListener('click', press);
  $('.cards', target)?.addEventListener('click', press);
  draw();
}

function downloadCsv(name, columns, rows) {
  const cell = (value) => {
    const text = String(value ?? '');
    // a leading = + - @ would run as a formula in Excel
    const safe = /^[=+@]|^-(?![\d.])/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const text = [columns.map((c) => cell(c.label)), ...rows.map((r) => columns.map((c) => cell(r[c.key])))].map((line) => line.join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: 'text/csv' }));
  link.download = `${name}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Standard edit / delete buttons as the last table column
export const editColumn = (onEdit, onDelete) => ({
  label: '',
  cell: () => html`<div class="row-actions"><button class="btn small" data-action="edit">Edit</button>
    ${onDelete && html`<button class="btn small danger" data-action="remove">Delete</button>`}</div>`,
  actions: { edit: onEdit, remove: onDelete },
});

// ---- Dialog that shows something, with a close button ----
export function viewDialog(content, className = '') {
  const dialog = document.createElement('dialog');
  dialog.className = `view ${className}`;
  show(dialog, html`<button type="button" class="close" aria-label="Close">×</button>${content}`);
  document.body.append(dialog);
  const close = () => dialog.close();
  $('.close', dialog).onclick = close;
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('a[href^="#/"]')) close(); });
  window.addEventListener('hashchange', close, { once: true });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return dialog;
}

// ---- Form in a dialog ----
// fields: { name, label, type, options, value, required, help, full, step }
// options: ['A', 'B'] or [{ id, name }]
export function formDialog({ title, about, fields = [], submit = 'Save', danger, onSubmit }) {
  const dialog = document.createElement('dialog');
  show(dialog, html`<form novalidate><h2>${title}</h2>${about && html`<p>${about}</p>`}
    <div class="fields">${fields.map((f) => {
      const required = f.required ? 'required' : '';
      const value = f.value ?? '';
      let input;
      if (f.type === 'select') {
        input = html`<select name="${f.name}" ${required}>${!(f.required && f.value) && html`<option value="">${f.required ? 'Choose' : 'None'}</option>`}
          ${f.options.map((o) => {
            const [id, name] = typeof o === 'object' ? [o.id, o.name] : [o, o];
            return html`<option value="${id}" ${String(id) === String(value) ? 'selected' : ''}>${name}</option>`;
          })}</select>`;
      } else if (f.type === 'textarea') {
        input = html`<textarea name="${f.name}" ${required}>${value}</textarea>`;
      } else if (f.type === 'checkbox') {
        return html`<label class="check full"><input type="checkbox" name="${f.name}" ${value ? 'checked' : ''}>${f.label}</label>`;
      } else {
        const shown = f.type === 'datetime-local' ? String(value).slice(0, 16).replace(' ', 'T') : value;
        input = html`<input type="${f.type || 'text'}" name="${f.name}" value="${shown}" ${required} step="${f.step || (f.type === 'number' ? 'any' : '')}" autocomplete="${f.autocomplete || 'off'}">`;
      }
      return html`<label class="${f.full ? 'full' : ''}">${f.label}${input}${f.help && html`<small>${f.help}</small>`}</label>`;
    })}</div>
    <div class="error-box" role="alert" hidden></div>
    <div class="actions"><button type="button" class="btn" data-close>Cancel</button>
    <button class="btn ${danger ? 'danger' : 'primary'}">${submit}</button></div></form>`);
  document.body.append(dialog);
  const form = $('form', dialog);
  const errorBox = $('.error-box', dialog);
  const fail = (message) => { errorBox.textContent = message; errorBox.hidden = false; };
  $('[data-close]', dialog).onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const empty = fields.find((f) => f.required && !String(form.elements[f.name].value).trim());
    if (empty) {
      form.elements[empty.name].focus();
      return fail(`${empty.label} is required.`);
    }
    const values = {};
    for (const f of fields) {
      const element = form.elements[f.name];
      values[f.name] = f.type === 'checkbox' ? Number(element.checked) : element.value;
    }
    const button = $('.actions .btn:last-child', form);
    button.disabled = true;
    try {
      await onSubmit(values);
      dialog.close();
    } catch (error) {
      fail(error.message);
      button.disabled = false;
    }
  });
  dialog.showModal();
}

export function confirmDialog(title, about, submit, onSubmit) {
  formDialog({ title, about, submit, danger: true, onSubmit });
}

// Add or edit one record through the standard REST routes
export function recordDialog({ noun, path, id, fields, after }) {
  formDialog({
    title: id ? `Edit ${noun}` : `Add ${noun}`,
    fields,
    submit: id ? 'Save changes' : `Add ${noun}`,
    onSubmit: async (values) => {
      await api(id ? `${path}/${id}` : path, { method: id ? 'PUT' : 'POST', body: values });
      toast(id ? 'Changes saved' : `Added ${noun}`);
      after();
    },
  });
}
export function deleteDialog({ noun, name, path, after }) {
  confirmDialog(`Delete ${noun}?`, `${name} will be removed permanently.`, `Delete ${noun}`, async () => {
    await api(path, { method: 'DELETE' });
    toast(`Deleted ${noun}`);
    after();
  });
}

// Runs an action from a button: disables it meanwhile and reports errors
export async function busy(button, work) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Working…';
  try {
    await work();
  } catch (error) {
    toast(error.message, true);
  } finally {
    button.textContent = label;
    button.disabled = false;
  }
}
