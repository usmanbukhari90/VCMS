import { html, show, $, api, can, pageHead, table, badge, meter, time, vesselLink, busy, toast } from '../core.js';
import { riskParts } from '../charts.js';

export default async function risk(page, { reload }) {
  const rows = await api('/risk');
  show(page, html`${pageHead('Risk scores', rows.length ? `Scores run from 0 to 100. Last calculated ${time(rows.reduce((m, r) => (r.computed_at > m ? r.computed_at : m), ''))} UTC.` : 'No scores yet.',
    can('Analyst') && html`<button class="btn primary" id="compute">Calculate scores</button>`)}
    <section class="panel" id="list"></section>
    <section class="panel"><h2>How the score is made</h2><dl class="facts" style="margin-top:10px">
      <dt>Gaps and zones, up to 40</dt><dd>12 per gap touching a protected zone (16 if long), 3 per other gap, 4 per day of a zone violation</dd>
      <dt>Encounters, up to 25</dt><dd>15 per meeting with a tracker off, 6 per other meeting</dd>
      <dt>Inspections, up to 20</dt><dd>12 per detention, 8 per failure, 3 per minor deficiency</dd>
      <dt>Ownership, up to 15</dt><dd>7 for a suspected shell company, 4 for three or more layers, 4 for two or more earlier owners</dd></dl></section>`);
  table($('#list'), {
    rows,
    pageSize: 20,
    filter: { key: 'risk_level', label: 'Risk', options: ['High', 'Medium', 'Low'] },
    columns: [
      { key: 'name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.name) },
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
