import { html, show, $, api, pageHead, table, time, day, busy } from '../core.js';

const words = (name) => { const text = name.replace(/_/g, ' '); return text[0].toUpperCase() + text.slice(1); };
const format = (value) => (value === null ? '' : /^\d{4}-\d\d-\d\d \d\d:/.test(value) ? time(value) : /^\d{4}-\d\d-\d\d$/.test(value) ? day(value) : value);

export default async function reports(page, { id }) {
  const [list, lookups, settings] = await Promise.all([api('/reports'), api('/lookups'), api('/settings')]);
  const report = list.find((r) => r.id === id) || list[0];
  const fields = {
    zone_id: ['Zone', html`<select name="zone_id">${lookups.zones.map((z) => html`<option value="${z.id}" ${z.id === 1 ? 'selected' : ''}>${z.name}</option>`)}</select>`],
    country_id: ['Country', html`<select name="country_id">${lookups.countries.map((c) => html`<option value="${c.id}" ${c.name === 'Oman' ? 'selected' : ''}>${c.name}</option>`)}</select>`],
    near_km: ['Within (km)', html`<input type="number" min="0" name="near_km" value="${settings.find((s) => s.setting_key === 'near_zone_km').setting_value}">`],
    from_date: ['From', html`<input type="date" name="from_date" value="2026-12-01">`],
    to_date: ['Until', html`<input type="date" name="to_date" value="2026-12-31">`],
  };
  show(page, html`${pageHead('Reports', 'Each report is one SQL query from database/queries.sql.')}
    <div class="cols side-list">
      <nav class="panel" aria-label="Reports"><div class="report-list">${list.map((r) => html`<a href="#/reports/${r.id}" ${r === report ? 'aria-current=page' : ''}>${r.title}</a>`)}</div></nav>
      <section class="panel"><h2>${report.title}</h2><p class="hint">${report.about}</p>
        <form class="filters">${report.params.map((p) => html`<label>${fields[p][0]}${fields[p][1]}</label>`)}
          <button class="btn primary" ${report.params.length ? '' : 'hidden'}>Run report</button></form>
        <div id="result"></div>
        <details><summary>Show the SQL</summary><p class="hint" style="margin-bottom:8px">Uses ${report.concepts.join(', ')}. <span id="speed"></span></p><pre>${report.sql}</pre></details></section></div>`);

  const form = $('.filters', page);
  const run = () => busy($('button', form), async () => {
    const result = await api(`/reports/${report.id}?${new URLSearchParams(new FormData(form))}`);
    if (!page.isConnected) return;
    $('#speed').textContent = `Took ${result.milliseconds} ms.`;
    table($('#result'), {
      rows: result.rows,
      empty: 'No records match.',
      columns: result.columns.map((name) => ({
        key: name, label: words(name), cell: (r) => format(r[name]),
        num: result.rows.some((r) => typeof r[name] === 'number'),
        nowrap: result.rows.some((r) => /^\d{4}-\d\d-\d\d/.test(r[name])),
      })),
    });
  });
  form.onsubmit = (e) => { e.preventDefault(); run(); };
  await run();
}
