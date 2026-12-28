import { html, show, $, api, can, pageHead, table, badge, time, hours, toast } from '../core.js';
import { icon } from '../icons.js';
import { shareBar } from '../charts.js';
import { shipCell, shipPhoto, flag, vesselOf } from '../visuals.js';

// What each kind of alert means and what to do about it
const kinds = {
  'Signal Gap': ['gaps', 'Ask the ship why its tracker was silent, and compare the two positions.'],
  'Zone Gap': ['zones', 'The ship was silent near a protected zone. Check whether it could have fished or stopped there.'],
  Encounter: ['encounters', 'Two ships met at sea. Check whether goods could have changed hands.'],
  'Dark Encounter': ['encounters', 'A meeting with a tracker off is the strongest sign of a secret transfer. Plan an inspection of both ships.'],
  'Failed Inspection': ['inspections', 'Follow up the problems found before the ship leaves again.'],
  'High Risk': ['risk', 'Look at the parts of the score and put the ship on the inspection list.'],
};

const detail = (a) => (a.gap_id ? html`${a.zone_name ? html`${a.zone_name}. ` : ''}Silent from ${time(a.gap_start)}${a.gap_end ? `, ${hours(a.duration_hours)}` : ', still dark'}`
  : a.encounter_id ? html`With ${a.other_vessel}, from ${time(a.encounter_start)}`
    : a.alert_type === 'High Risk' ? 'The risk score crossed the high-risk limit' : 'Serious problem found in an inspection');
const severityOrder = { Low: 1, Medium: 2, High: 3, Critical: 4 };

export default async function alerts(page, { reload }) {
  const rows = await api('/alerts');
  const edit = can('Analyst', 'Inspector');
  const count = (status) => rows.filter((r) => r.status === status).length;
  const active = rows.filter((r) => r.status !== 'Resolved');
  show(page, html`${pageHead('Alerts', 'Raised automatically by database triggers when something looks wrong.')}
    <div class="cols" style="margin:0 0 16px"><section class="panel"><h2>Progress</h2><p class="hint">How far the work on all alerts is.</p><div id="progress"></div></section>
      <section class="panel"><h2>How serious are they</h2><p class="hint">Only alerts that are not resolved.</p><div id="severity"></div></section></div>
    <section class="panel" id="list"></section>`);
  shareBar($('#progress'), [{ label: 'Open', value: count('Open'), color: 'var(--serious)' }, { label: 'Under review', value: count('Under Review'), color: 'var(--warning)' }, { label: 'Resolved', value: count('Resolved'), color: 'var(--good)' }]);
  shareBar($('#severity'), [['Critical', 'var(--critical)'], ['High', 'var(--serious)'], ['Medium', 'var(--warning)'], ['Low', 'var(--ink-3)']].map(([label, color]) => ({ label, color, value: active.filter((r) => r.severity === label).length })));
  const step = { Open: ['Under Review', 'Start review'], 'Under Review': ['Resolved', 'Mark as resolved'], Resolved: ['Under Review', 'Review again'] };
  table($('#list'), {
    rows,
    pageSize: 12,
    file: 'alerts',
    filter: [{ key: 'status', label: 'Status', options: ['Open', 'Under Review', 'Resolved'], value: count('Open') ? 'Open' : '' },
      { key: 'severity', label: 'Severity', options: ['Critical', 'High', 'Medium', 'Low'] }, { key: 'alert_type', label: 'Kind', options: Object.keys(kinds) }],
    card: (r) => html`<div class="alert-head ${r.severity.toLowerCase()}">${icon(kinds[r.alert_type]?.[0] || 'alerts')}<div><h3>${r.alert_type}</h3><small>${time(r.created_at)}</small></div>${badge(r.severity)}</div>
      <div class="body"><div class="ship-line">${shipPhoto(vesselOf(r.vessel_id)?.type_name)}<a href="#/vessels/${r.vessel_id}"><b>${flag(vesselOf(r.vessel_id)?.flag_country)} ${r.vessel_name}</b></a></div>
        <span>${detail(r)}</span><p class="advice">${kinds[r.alert_type]?.[1]}</p></div>
      <div class="foot">${badge(r.status)}${edit && html`<button type="button" class="btn small" data-set="${step[r.status][0]}" data-id="${r.alert_id}">${step[r.status][1]}</button>`}</div>`,
    columns: [
      { key: 'severity', label: 'Severity', sort: (r) => severityOrder[r.severity], cell: (r) => badge(r.severity) },
      { key: 'vessel_name', label: 'Vessel', cell: (r) => shipCell(r.vessel_id, r.vessel_name) },
      { key: 'alert_type', label: 'Alert', cell: (r) => html`<b>${r.alert_type}</b><br><span class="hint">${detail(r)}</span>` },
      { key: 'created_at', label: 'Raised', nowrap: true, cell: (r) => time(r.created_at) },
      { key: 'status', label: 'Status', cell: (r) => (edit ? html`<select data-alert="${r.alert_id}" aria-label="Status of this alert">
        ${['Open', 'Under Review', 'Resolved'].map((s) => html`<option ${s === r.status ? 'selected' : ''} ${r.status === 'Resolved' && s === 'Open' ? 'disabled' : ''}>${s}</option>`)}</select>` : badge(r.status)) },
    ],
  });
  const setStatus = async (id, status) => {
    try {
      await api(`/alerts/${id}`, { method: 'PUT', body: { status } });
      toast(`Alert is now ${status.toLowerCase()}`);
    } catch (error) {
      toast(error.message, true);
    }
    reload();
  };
  $('#list').addEventListener('change', (e) => { if (e.target.dataset.alert) setStatus(e.target.dataset.alert, e.target.value); });
  $('#list').addEventListener('click', (e) => { if (e.target.dataset.set) { e.target.disabled = true; setStatus(e.target.dataset.id, e.target.dataset.set); } });
}
