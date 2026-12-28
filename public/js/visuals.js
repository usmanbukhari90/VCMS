// Pictures used on every page: flags, ship photos, type symbols, zone signs and
// company logos. loadDirectory() must run once before a page uses them.
import { html, api, badge } from './core.js';
import { companyMark } from './company-logos.js';

const directory = { vessels: new Map(), countries: new Map(), names: new Map(), companies: new Map() };
export async function loadDirectory() {
  const [vessels, countries, companies] = await Promise.all([api('/vessels').catch(() => []), api('/countries').catch(() => []), api('/companies').catch(() => [])]);
  directory.vessels = new Map(vessels.map((v) => [v.vessel_id, v]));
  directory.names = new Map(vessels.map((v) => [v.name, v]));
  directory.countries = new Map(countries.map((c) => [c.name, c.iso_code.toLowerCase()]));
  directory.companies = new Map(companies.map((c) => [c.name, c]));
  return directory;
}
export const vesselOf = (idOrName) => directory.vessels.get(idOrName) || directory.names.get(idOrName);
export const isCountry = (name) => directory.countries.has(name);
export const isCompany = (name) => directory.companies.has(name);

// ---- Flags ----
export const flag = (country) => {
  const code = directory.countries.get(country);
  return code ? html`<img class="flag" src="/lib/flags/${code}.svg" alt="" loading="lazy" width="24" height="18">` : '';
};
export const country = (name) => html`<span class="with-flag">${flag(name)}${name}</span>`;

// ---- Ships ----
const slug = (type) => String(type).toLowerCase().replace(/[^a-z]+/g, '-');
const drawn = new Set(['fishing-vessel', 'oil-tanker', 'cargo-ship', 'container-ship', 'bulk-carrier', 'refrigerated-cargo', 'passenger-ship', 'research-vessel', 'tug', 'chemical-tanker', 'lng-carrier']);
export const shipFile = (type, view = 'side') => `/img/ships/${view}-${drawn.has(slug(type)) ? slug(type) : 'cargo-ship'}.webp`;
export const shipPhoto = (type) => html`<img class="ship-photo" src="${shipFile(type)}" alt="" loading="lazy" width="560" height="280">`;

// Small symbol for what a ship carries or does
const symbols = {
  'fishing-vessel': ['#0f7c8c', 'M3 12c3-5 9-6 13-2l5-4-1 6 1 6-5-4c-4 4-10 3-13-2zM7.5 11h.1'],
  'oil-tanker': ['#3b3f46', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14a3 3 0 0 0 3 3'],
  'cargo-ship': ['#8a5a2b', 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'],
  'container-ship': ['#b04a24', 'M3 7h18v10H3zM7 7v10M11 7v10M15 7v10M19 7v10'],
  'bulk-carrier': ['#7a6a1c', 'M2 19h20L14 7l-3 4-2-2zM8 16h.1M12 14h.1M15 16.5h.1'],
  'refrigerated-cargo': ['#2a6fc4', 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5'],
  'passenger-ship': ['#8a3a86', 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M5 20c0-4 3-6 7-6s7 2 7 6'],
  'research-vessel': ['#1d6b52', 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9'],
  tug: ['#a43a2d', 'M8 4v8a4 4 0 1 0 8 0M8 8h8M12 16v5M9 4h6'],
  'chemical-tanker': ['#5a4fb0', 'M12 3a4 4 0 0 1 3 6.5l4 7M9 9.5l-4 7M12 7h.1M5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M19 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M7.5 17.5h9'],
  'lng-carrier': ['#1f7fa6', 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z'],
};
export const typeSymbol = (type) => {
  const [color, path] = symbols[slug(type)] || symbols['cargo-ship'];
  return html`<svg class="type-symbol" viewBox="0 0 24 24" style="background:${color}" aria-hidden="true"><path d="${path}"/></svg>`;
};
export const shipType = (type) => html`<span class="with-flag">${typeSymbol(type)}${type}</span>`;

// Photo, name, and flag with type: one ship in a table cell or list
export function shipCell(id, name) {
  const v = vesselOf(id);
  return html`<div class="ship-cell">${shipPhoto(v?.type_name)}<div><a href="#/vessels/${id}"><b>${name}</b></a>
    ${v && html`<span class="hint">${flag(v.flag_country)}${v.type_name}</span>`}</div></div>`;
}

// ---- Protected zones ----
const signs = {
  // turtle
  'Marine Reserve': ['#0b7a5b', html`<ellipse cx="24" cy="25" rx="9.5" ry="11"/><circle cx="24" cy="10.5" r="4"/><path d="M15.5 17c-5-3-8-1-9 3 4 0 6 1 8 3zM32.5 17c5-3 8-1 9 3-4 0-6 1-8 3zM17 34c-3 1-4 3-4 6 3 0 6-1 7-3zM31 34c3 1 4 3 4 6-3 0-6-1-7-3z"/><path d="M24 16l5 5-2 7h-6l-2-7zM24 28v7M19 21l-4-1M29 21l4-1M21 28l-4 4M27 28l4 4" fill="none" stroke="#0b7a5b" stroke-width="1.6"/>`,
    'Nature is protected here', 'Ships may pass, but slow fishing is a violation.'],
  // no entry
  'Exclusion Zone': ['#c62828', html`<rect x="9" y="19.5" width="30" height="9" rx="1.5"/>`,
    'Closed to all ships', 'Being here at all is a violation.'],
  // crossed-out fish
  'Fishing Restricted': ['#c65a00', html`<path d="M8 24c6-9 17-10 24-3l8-6-2 9 2 9-8-6c-7 7-18 6-24-3z"/><circle cx="16" cy="22" r="1.7" fill="#c65a00"/><path d="M10 38L38 10" stroke="#c65a00" stroke-width="7"/><path d="M10 38L38 10" stroke="#fff" stroke-width="3.5"/>`,
    'Fishing is restricted', 'Ships may pass, but slow fishing is a violation.'],
  // soldier with helmet and rifle
  'Military Zone': ['#4b5a2a', html`<path d="M15.5 15.5c0-6 4-8.5 8.5-8.5s8.5 2.5 8.5 8.5l2.5 1.5H13z"/><path d="M18 18.5h12v3.5a6 6 0 0 1-12 0z"/><path d="M10 42v-5c0-5 4-8 9-8.5l5 4 5-4c5 .5 9 3.5 9 8.5v5z"/><path d="M12 41L35.5 23.5M33 25.3l4.5-3.3" stroke="#4b5a2a" stroke-width="5.5"/><path d="M12 41L37 22.3" stroke="#fff" stroke-width="2.6"/>`,
    'Military area', 'Closed to all civil ships. Being here is a violation.'],
};
export const zoneTypes = Object.keys(signs);
export const zoneColor = (type) => (signs[type] || signs['Exclusion Zone'])[0];
export const zoneMeaning = (type) => ({ title: signs[type]?.[2], rule: signs[type]?.[3] });
export const zoneSign = (type) => {
  const [color, drawing] = signs[type] || signs['Exclusion Zone'];
  const shape = type === 'Military Zone' ? html`<rect x="1.5" y="1.5" width="45" height="45" rx="7" fill="${color}" stroke="#fff" stroke-width="3"/>`
    : html`<circle cx="24" cy="24" r="22.5" fill="${color}" stroke="#fff" stroke-width="3"/>`;
  return html`<svg class="zone-sign" viewBox="0 0 48 48" role="img" aria-label="${type}">${shape}<g fill="#fff" stroke-linecap="round" stroke-linejoin="round">${drawing}</g></svg>`;
};
export const zoneTag = (name, type) => html`<span class="zone-tag">${type && zoneSign(type)}${name}</span>`;

// ---- Companies ----
export const companyLogo = (name) => html`<span class="logo-tile">${companyMark(name)}</span>`;
export const companyCell = (name, detail = '') => {
  const c = directory.companies.get(name);
  const label = html`<b>${name}</b>`;
  return html`<div class="company-cell">${companyLogo(name)}<div>${c ? html`<a href="#/companies/${c.company_id}">${label}</a>` : label}
    ${c?.is_shell_suspected ? html` <span class="tag shell">Suspected shell</span>` : ''}
    <span class="hint">${detail || (c && html`${flag(c.country)}${c.country}`)}</span></div></div>`;
};

export const riskBadge = (level) => badge(level);
