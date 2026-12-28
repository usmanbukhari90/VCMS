import { html, show, api, can, pageHead, recordDialog } from '../core.js';
import { icon } from '../icons.js';

const groups = [
  ['gaps', 'Silent trackers', 'When a silence counts as a signal gap', ['gap_threshold_hours', 'critical_gap_hours', 'near_zone_km']],
  ['encounters', 'Meetings at sea', 'When two ships count as having met', ['encounter_distance_km', 'encounter_min_minutes', 'encounter_match_minutes', 'encounter_merge_minutes', 'port_radius_km']],
  ['risk', 'Risk score', 'What makes a ship medium or high risk', ['medium_risk_score', 'high_risk_score', 'risk_window_days', 'inspection_window_days']],
];
const unit = (key) => /_(hours|km|minutes|days)$/.exec(key)?.[1] || 'points';

export default async function settings(page, { reload }) {
  const rows = await api('/settings');
  show(page, html`${pageHead('Settings', 'Limits used by the detection and scoring procedures. A change applies to new pings and to the next detection or score calculation. Existing records stay as they are.')}
    ${[...groups, ['settings', 'Other settings', '', rows.map((r) => r.setting_key).filter((key) => !groups.some((g) => g[3].includes(key)))]].map(([picture, title, about, keys]) => {
      const list = keys.map((key) => rows.find((r) => r.setting_key === key)).filter(Boolean);
      return list.length > 0 && html`<section class="panel"><div class="group-head">${icon(picture)}<div><h2>${title}</h2><p class="hint">${about}</p></div></div>
        <div class="setting-list">${list.map((r) => html`<div><span>${r.description.replace(/ \((km|minutes)\)$/, '')}<code>${r.setting_key}</code></span><b>${Number(r.setting_value)}<small>${unit(r.setting_key)}</small></b>
          ${can() && html`<button class="btn small" data-key="${r.setting_key}">Change</button>`}</div>`)}</div></section>`;
    })}`);
  page.addEventListener('click', (e) => {
    const r = rows.find((row) => row.setting_key === e.target.dataset.key);
    if (!r) return;
    recordDialog({
      noun: 'setting', path: '/settings', id: r.setting_key, after: reload,
      fields: [{ name: 'setting_value', label: r.description, type: 'number', value: r.setting_value, required: true, full: true }],
    });
  });
}
