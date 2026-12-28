import { html, show, $, api, pageHead, table, time, day, busy } from '../core.js';
import { icon } from '../icons.js';
import { shipCell, companyCell, country, isCountry, isCompany, vesselOf, zoneTag } from '../visuals.js';
import { plainBars } from '../charts.js';

const words = (name) => { const text = name.replace(/_/g, ' '); return text[0].toUpperCase() + text.slice(1); };
const plain = (value) => (value === null ? '' : /^\d{4}-\d\d-\d\d \d\d:/.test(value) ? time(value) : /^\d{4}-\d\d-\d\d$/.test(value) ? day(value) : value);

// Reports by the question they answer. A new report in queries.sql appears under "More".
const groups = [
  ['gaps', 'Hidden movements', ['dark-near-zone', 'dark-meetings', 'above-average-silence', 'close-pings', 'related-meetings']],
  ['ownership', 'Owners behind the ships', ['owners-by-risk', 'ownership-paths', 'hidden-controllers', 'flag-states']],
  ['inspections', 'Where to inspect', ['inspect-first', 'risk-change', 'authority-outcomes']],
  ['ports', 'Places', ['ports-flagged', 'zone-activity', 'visited-all-ports']],
];

export default async function reports(page, { id }) {
  const [list, lookups, settings, zones] = await Promise.all([api('/reports'), api('/lookups'), api('/settings'), api('/zones')]);
  const known = new Set(groups.flatMap((g) => g[2]));
  const all = [...groups, ['reports', 'More', list.filter((r) => !known.has(r.id)).map((r) => r.id)]]
    .map(([picture, title, ids]) => ({ picture, title, reports: ids.map((key) => list.find((r) => r.id === key)).filter(Boolean) })).filter((g) => g.reports.length);

  if (!id) {
    show(page, html`${pageHead('Reports', 'Choose a question. Each answer comes from one SQL query and is always calculated from the newest data.')}
      ${all.map((g) => html`<section class="report-group"><div class="group-head">${icon(g.picture)}<h2>${g.title}</h2></div>
        <div class="report-cards">${g.reports.map((r) => html`<a href="#/reports/${r.id}"><h3>${r.title}</h3><p>${r.about}</p><span>Open report ${icon('arrow')}</span></a>`)}</div></section>`)}`);
    return;
  }

  const report = list.find((r) => r.id === id);
  if (!report) throw new Error('This report does not exist.');
  const group = all.find((g) => g.reports.includes(report));
  const fields = {
    zone_id: ['Zone', html`<select name="zone_id">${lookups.zones.map((z) => html`<option value="${z.id}" ${z.id === 1 ? 'selected' : ''}>${z.name}</option>`)}</select>`],
    country_id: ['Country', html`<select name="country_id">${lookups.countries.map((c) => html`<option value="${c.id}" ${c.name === 'Oman' ? 'selected' : ''}>${c.name}</option>`)}</select>`],
    near_km: ['Within (km)', html`<input type="number" min="0" name="near_km" value="${settings.find((s) => s.setting_key === 'near_zone_km').setting_value}">`],
    from_date: ['From', html`<input type="date" name="from_date" value="2026-12-01">`],
    to_date: ['Until', html`<input type="date" name="to_date" value="2026-12-31">`],
  };
  show(page, html`<a class="back no-print" href="#/reports">All reports</a>
    ${pageHead(report.title, report.about, html`<button class="btn no-print" id="print">Print</button>`)}
    <nav class="siblings no-print" aria-label="${group.title}"><b>${group.title}</b>${group.reports.map((r) => html`<a href="#/reports/${r.id}" ${r === report ? 'aria-current=page' : ''}>${r.title}</a>`)}</nav>
    ${report.params.length > 0 && html`<form class="panel filters no-print">${report.params.map((p) => html`<label>${fields[p][0]}${fields[p][1]}</label>`)}<button class="btn primary">Show result</button></form>`}
    <p class="answer" id="answer" role="status"></p>
    <section class="panel" id="chart-panel" hidden><h2></h2><div id="chart" style="margin-top:10px"></div></section>
    <section class="panel" id="result"></section>
    <section class="panel no-print"><details><summary>How this is calculated (SQL)</summary><p class="hint" style="margin-bottom:8px">Uses ${report.concepts.join(', ')}. <span id="speed"></span></p><pre>${report.sql}</pre></details></section>`);
  $('#print').onclick = () => window.print();

  const zoneType = new Map(zones.map((z) => [z.name, z.zone_type]));
  // Names of ships, companies, countries and zones get their picture
  const cell = (value) => {
    if (typeof value !== 'string') return plain(value);
    const vessel = vesselOf(value);
    return vessel ? shipCell(vessel.vessel_id, value) : isCompany(value) ? companyCell(value) : isCountry(value) ? country(value)
      : zoneType.has(value) ? zoneTag(value, zoneType.get(value)) : plain(value);
  };
  const form = $('form.filters', page);
  const run = async () => {
    const result = await api(`/reports/${report.id}?${new URLSearchParams(form ? new FormData(form) : {})}`);
    if (!page.isConnected) return;
    const { rows, columns } = result;
    $('#speed').textContent = `Took ${result.milliseconds} ms.`;
    const numeric = columns.filter((c) => rows.length && rows.every((r) => r[c] === null || (r[c] !== '' && Number.isFinite(Number(r[c])))) && rows.some((r) => r[c] !== null) && !/(^|_)(id|year|imo|mmsi)/.test(c));
    const label = columns.find((c) => !numeric.includes(c));
    // the chart needs one row per name and a number that differs, best the one the query sorts by
    const sorted = (c) => rows.every((r, i) => !i || Number(rows[i - 1][c]) >= Number(r[c]));
    const measure = [...numeric.filter(sorted), ...numeric].find((c) => new Set(rows.map((r) => Number(r[c]))).size > 1 && rows.every((r) => Number(r[c]) >= 0));
    const fits = label && measure && rows.length > 1 && rows.length <= 25 && new Set(rows.map((r) => r[label])).size === rows.length;
    $('#answer').textContent = rows.length ? `${rows.length} ${rows.length === 1 ? 'result' : 'results'}.` : 'No records match. Try other filters or a longer period.';
    if (fits) {
      const top = rows.reduce((a, b) => (Number(b[measure]) > Number(a[measure]) ? b : a));
      const ties = rows.filter((r) => Number(r[measure]) === Number(top[measure])).length - 1;
      $('#answer').textContent += ` The highest value for "${words(measure).toLowerCase()}" is ${Number(top[measure])}: ${plain(top[label])}${ties ? ` and ${ties} more` : ''}.`;
      $('#chart-panel h2').textContent = words(measure);
    }
    $('#chart-panel').hidden = !fits;
    if (fits) plainBars($('#chart'), rows.map((r) => ({ name: String(plain(r[label])), value: Number(r[measure]) })).sort((a, b) => b.value - a.value));
    $('#result').hidden = !rows.length;
    table($('#result'), {
      rows,
      file: report.id,
      columns: columns.map((name) => ({ key: name, label: words(name), num: numeric.includes(name), cell: (r) => cell(r[name]), nowrap: rows.some((r) => /^\d{4}-\d\d-\d\d/.test(r[name])) })),
    });
  };
  if (form) form.onsubmit = (e) => { e.preventDefault(); busy($('button', form), run); };
  await run();
}
