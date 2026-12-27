import { html, show, $, api, can, pageHead, table, badge, time, hours, vesselLink, toast } from '../core.js';

const detail = (a) => (a.gap_id ? html`${a.zone_name ? html`<span class="tag zone">${a.zone_name}</span><br>` : ''}Silent from ${time(a.gap_start)}${a.gap_end ? `, ${hours(a.duration_hours)}` : ', still dark'}`
  : a.encounter_id ? html`With ${a.other_vessel}, from ${time(a.encounter_start)}`
    : a.alert_type === 'High Risk' ? 'The risk score crossed the high-risk limit' : 'Serious problem found in an inspection');
const severityOrder = { Low: 1, Medium: 2, High: 3, Critical: 4 };

export default async function alerts(page, { reload }) {
  const rows = await api('/alerts');
  const edit = can('Analyst', 'Inspector');
  const count = (status) => rows.filter((r) => r.status === status).length;
  show(page, html`${pageHead('Alerts', `Raised automatically by database triggers. ${count('Open')} open, ${count('Under Review')} under review, ${count('Resolved')} resolved.`)}
    <section class="panel" id="list"></section>`);
  table($('#list'), {
    rows,
    filter: { key: 'status', label: 'Status', options: ['Open', 'Under Review', 'Resolved'], value: count('Open') ? 'Open' : '' },
    columns: [
      { key: 'severity', label: 'Severity', sort: (r) => severityOrder[r.severity], cell: (r) => badge(r.severity) },
      { key: 'vessel_name', label: 'Vessel', cell: (r) => vesselLink(r.vessel_id, r.vessel_name) },
      { key: 'alert_type', label: 'Alert', cell: (r) => html`<b>${r.alert_type}</b><br><span class="hint">${detail(r)}</span>` },
      { key: 'created_at', label: 'Raised', nowrap: true, cell: (r) => time(r.created_at) },
      { key: 'status', label: 'Status', cell: (r) => (edit ? html`<select data-alert="${r.alert_id}" aria-label="Status of this alert">
        ${['Open', 'Under Review', 'Resolved'].map((s) => html`<option ${s === r.status ? 'selected' : ''} ${r.status === 'Resolved' && s === 'Open' ? 'disabled' : ''}>${s}</option>`)}</select>` : badge(r.status)) },
    ],
  });
  $('#list').addEventListener('change', async (e) => {
    const id = e.target.dataset.alert;
    if (!id) return;
    try {
      await api(`/alerts/${id}`, { method: 'PUT', body: { status: e.target.value } });
      toast(`Alert is now ${e.target.value.toLowerCase()}`);
    } catch (error) {
      toast(error.message, true);
    }
    reload();
  });
}
