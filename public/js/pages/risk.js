import { html, show, $, api, can, pageHead, table, badge, meter, time, busy, toast } from '../core.js';
import { icon } from '../icons.js';
import { shipCell, shipPhoto, flag, vesselOf } from '../visuals.js';
import { riskParts, shareBar } from '../charts.js';

const rules = [
  ['gaps', '12 for a gap touching a protected zone (16 if long), 3 for any other gap, 4 for each day of a zone violation'],
  ['encounters', '15 for a meeting with a tracker off, 6 for any other meeting'],
  ['inspections', '12 for a detention, 8 for a failure, 3 for minor deficiencies'],
  ['ownership', '7 for a suspected shell company, 4 for three or more owner layers, 4 for two or more earlier owners'],
];
// The strongest reasons in words
const reasons = (r) => riskParts.filter((p) => r[p.key] > 0).sort((a, b) => r[b.key] / b.max - r[a.key] / a.max).slice(0, 2).map((p) => p.label.toLowerCase()).join(' and ');
const partBars = (r) => html`<div class="part-bars">${riskParts.map((p) => html`<div><span>${p.label}</span><i><b style="width:${(r[p.key] / p.max) * 100}%;background:${p.color}"></b></i><small>${Number(r[p.key])} of ${p.max}</small></div>`)}</div>`;

export default async function risk(page, { reload }) {
  const rows = await api('/risk');
  show(page, html`${pageHead('Risk scores', rows.length ? `Scores run from 0 to 100. Last calculated ${time(rows.reduce((m, r) => (r.computed_at > m ? r.computed_at : m), ''))} UTC.` : 'No scores yet.',
    can('Analyst') && html`<button class="btn primary" id="compute">Calculate scores</button>`)}
    <section class="panel"><h2>The fleet by risk</h2><div id="share" style="margin-top:10px"></div></section>
    <section class="panel" id="list"></section>
    <section class="panel"><h2>How the score is made</h2><p class="hint">Four parts are added up. Each part has a maximum, so one problem alone cannot give 100.</p>
      <div class="rules">${riskParts.map((p, i) => html`<article>${icon(rules[i][0])}<h3>${p.label}</h3><b>up to ${p.max}</b><p>${rules[i][1]}</p></article>`)}</div></section>`);
  shareBar($('#share'), [['High', 'var(--critical)'], ['Medium', 'var(--warning)'], ['Low', 'var(--ink-3)']].map(([label, color]) => ({ label: `${label} risk`, color, value: rows.filter((r) => r.risk_level === label).length })));
  table($('#list'), {
    rows,
    pageSize: 9,
    file: 'risk-scores',
    onRow: (r) => { location.hash = `#/vessels/${r.vessel_id}`; },
    card: (r) => html`<div class="score-head"><div class="dial ${r.risk_level.toLowerCase()}" style="--score:${r.score}"><b>${Number(r.score)}</b></div>${shipPhoto(vesselOf(r.vessel_id)?.type_name)}</div>
      <div class="body"><div class="row"><h3><a href="#/vessels/${r.vessel_id}">${flag(vesselOf(r.vessel_id)?.flag_country)} ${r.name}</a></h3>${badge(r.risk_level)}</div>
        <span class="hint">${reasons(r) ? `Mostly because of ${reasons(r)}` : 'Nothing suspicious found'}</span>${partBars(r)}</div>`,
    filter: { key: 'risk_level', label: 'Risk', options: ['High', 'Medium', 'Low'] },
    columns: [
      { key: 'name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.name) },
      { key: 'score', label: 'Score', num: true, cell: (r) => meter(r.score, r.risk_level) },
      { key: 'risk_level', label: 'Risk', sort: (r) => r.score, cell: (r) => badge(r.risk_level) },
      ...riskParts.map((p) => ({ key: p.key, label: p.label, num: true })),
    ],
  });
  if ($('#compute')) {
    $('#compute').onclick = (e) => busy(e.target, async () => {
      await api('/risk/compute', { method: 'POST' });
      toast('New scores calculated');
      reload();
    });
  }
}
