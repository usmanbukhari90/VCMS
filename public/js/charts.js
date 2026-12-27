// Small SVG charts with tooltips. No chart library needed.
import { html, show, $, day } from './core.js';

export const riskParts = [
  { key: 'gap_component', label: 'Gaps and zones', max: 40, color: 'var(--series-1)' },
  { key: 'encounter_component', label: 'Encounters', max: 25, color: 'var(--series-2)' },
  { key: 'inspection_component', label: 'Inspections', max: 20, color: 'var(--series-3)' },
  { key: 'ownership_component', label: 'Ownership', max: 15, color: 'var(--series-4)' },
];
const legend = (items) => html`<div class="legend">${items.map((i) => html`<span class="key"><span class="swatch" style="background:${i.color}"></span>${i.label}</span>`)}</div>`;

// Shows the tooltip of the element under the pointer (data-tip holds plain text lines)
function addTips(target) {
  const chart = $('.chart', target);
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  chart.append(tip);
  chart.addEventListener('pointermove', (e) => {
    const mark = e.target.closest('[data-tip]');
    tip.hidden = !mark;
    if (!mark) return;
    show(tip, mark.dataset.tip.split('\n').map((line, i) => (i ? html`<br>${line}` : html`<b>${line}</b>`)));
    const box = chart.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(e.clientX - box.left, half), box.width - half)}px`;
    tip.style.top = `${e.clientY - box.top}px`;
  });
  chart.addEventListener('pointerleave', () => { tip.hidden = true; });
}

// Score of each vessel, split into its four parts. Rows link to the vessel.
export function riskBars(target, rows) {
  const width = Math.max(360, target.clientWidth || 640); const left = 158; const row = 32;
  const height = rows.length * row + 24;
  const x = (value) => left + (value / 100) * (width - left - 44);
  show(target, html`<div class="chart"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Risk score by vessel, split into four parts">
    ${[0, 25, 50, 75, 100].map((v) => html`<line class="grid" x1="${x(v)}" x2="${x(v)}" y1="0" y2="${height - 20}"/><text x="${x(v)}" y="${height - 4}" text-anchor="middle">${v}</text>`)}
    ${rows.map((r, i) => {
      let sum = 0;
      const tip = [`${r.name}: ${r.score}`, ...riskParts.map((p) => `${p.label}: ${r[p.key]} of ${p.max}`)].join('\n');
      return html`<a href="#/vessels/${r.vessel_id}"><g class="mark" data-tip="${tip}">
        <rect class="hit" x="0" y="${i * row}" width="${width}" height="${row}"/>
        <text class="strong" x="${left - 10}" y="${i * row + 20}" text-anchor="end">${r.name}</text>
        ${riskParts.filter((p) => r[p.key] > 0).map((p) => {
          const start = x(sum);
          sum += r[p.key];
          return html`<rect x="${start}" y="${i * row + 8}" width="${Math.max(1, x(sum) - start - 2)}" height="16" rx="2" fill="${p.color}"/>`;
        })}
        <text class="strong" x="${x(sum) + 6}" y="${i * row + 20}">${r.score}</text></g></a>`;
    })}</svg></div>${legend(riskParts)}`);
  addTips(target);
}

// Signal gaps per day, stacked: inside zones and elsewhere
export function gapColumns(target, days, lastDay) {
  const width = Math.max(360, target.clientWidth || 640); const height = 210; const left = 28; const bottom = 24;
  const byDay = new Map(days.map((d) => [d.day, d]));
  const end = Date.parse(`${lastDay.slice(0, 10)}T00:00Z`);
  const span = Math.min(30, Math.max(14, 1 + (end - Date.parse(`${days[0]?.day || lastDay.slice(0, 10)}T00:00Z`)) / 864e5));
  const all = Array.from({ length: span }, (_, i) => {
    const key = new Date(end - (span - 1 - i) * 864e5).toISOString().slice(0, 10);
    const found = byDay.get(key);
    return { key, zone: Number(found?.zone_gaps || 0), other: (found?.gaps || 0) - Number(found?.zone_gaps || 0) };
  });
  const top = Math.max(2, ...all.map((d) => d.zone + d.other));
  const step = (width - left) / span;
  const unit = (height - bottom - 8) / top;
  const base = height - bottom;
  const ticks = [...new Set([0, Math.ceil(top / 2), top])];
  show(target, html`<div class="chart"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Signal gaps per day">
    ${ticks.map((v) => html`<line class="grid" x1="${left}" x2="${width}" y1="${base - v * unit}" y2="${base - v * unit}"/><text x="${left - 8}" y="${base - v * unit + 4}" text-anchor="end">${v}</text>`)}
    ${all.map((d, i) => html`<g class="mark" data-tip="${day(d.key)}\nIn a protected zone: ${d.zone}\nElsewhere: ${d.other}">
      <rect class="hit" x="${left + i * step}" y="0" width="${step}" height="${base}"/>
      ${d.zone > 0 && html`<rect x="${left + i * step + step * 0.2}" y="${base - d.zone * unit}" width="${step * 0.6}" height="${d.zone * unit}" rx="2" fill="var(--series-2)"/>`}
      ${d.other > 0 && html`<rect x="${left + i * step + step * 0.2}" y="${base - (d.zone + d.other) * unit}" width="${step * 0.6}" height="${d.other * unit - (d.zone ? 2 : 0)}" rx="2" fill="var(--series-1)"/>`}
      ${(span - 1 - i) % 5 === 0 && html`<text x="${left + (i + 0.5) * step}" y="${height - 6}" text-anchor="middle">${day(d.key).slice(0, -5)}</text>`}</g>`)}
    </svg></div>${legend([{ label: 'In a protected zone', color: 'var(--series-2)' }, { label: 'Elsewhere', color: 'var(--series-1)' }])}`);
  addTips(target);
}

// Score history of one vessel
export function riskLine(target, scores, { medium, high }) {
  if (scores.length < 2) {
    show(target, html`<p class="empty">The history appears after at least two calculations.</p>`);
    return;
  }
  const width = Math.max(360, target.clientWidth || 640); const height = 220; const left = 30; const right = 60; const bottom = 24;
  const t = scores.map((s) => Date.parse(`${s.computed_at.replace(' ', 'T')}Z`));
  const x = (i) => left + ((t[i] - t[0]) / (t[t.length - 1] - t[0])) * (width - left - right);
  const y = (v) => 8 + (1 - v / 100) * (height - bottom - 8);
  const last = scores.length - 1;
  show(target, html`<div class="chart"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Risk score over time">
    ${[0, 50, 100].map((v) => html`<line class="grid" x1="${left}" x2="${width - right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`)}
    ${[['High', high], ['Medium', medium]].map(([label, v]) => html`<line x1="${left}" x2="${width - right}" y1="${y(v)}" y2="${y(v)}" stroke="var(--ink-3)" stroke-dasharray="4 4"/><text x="${width - right + 8}" y="${y(v) + 4}">${label}</text>`)}
    <polyline points="${scores.map((s, i) => `${x(i)},${y(s.score)}`).join(' ')}" fill="none" stroke="var(--series-1)" stroke-width="2"/>
    ${scores.map((s, i) => html`<g class="mark" data-tip="${[`${day(s.computed_at)}: ${s.score}`, ...riskParts.map((p) => `${p.label}: ${s[p.key]}`)].join('\n')}">
      <circle cx="${x(i)}" cy="${y(s.score)}" r="14" class="hit"/><circle cx="${x(i)}" cy="${y(s.score)}" r="4.5" fill="var(--series-1)" stroke="#fff" stroke-width="2"/></g>`)}
    <text class="strong" x="${x(last)}" y="${y(scores[last].score) - 12}" text-anchor="middle">${scores[last].score}</text>
    <text x="${left}" y="${height - 4}">${day(scores[0].computed_at)}</text><text x="${width - right}" y="${height - 4}" text-anchor="end">${day(scores[last].computed_at)}</text>
    </svg></div>`);
  addTips(target);
}
