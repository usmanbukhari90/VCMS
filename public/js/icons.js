// Line icons, 24 x 24. Used in the menu and on the dashboard.
import { html } from './core.js';

const paths = {
  dashboard: 'M4 13a8 8 0 1 1 16 0M12 13l4-4M4 13v3M20 13v3M7 19h10',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  vessels: 'M3 14l2 5h13l3-7H9v2zM9 12V7h6v5M12 7V4',
  companies: 'M4 20V8l7-4v16M11 10h9v10M3 20h18M7 11h1M7 15h1M15 14h1M15 17h1',
  ownership: 'M12 3v5M6 21v-5M18 21v-5M9 3h6v5H9zM6 16v-3h12v3M12 8v5M3.5 16h5v5h-5zM15.5 16h5v5h-5z',
  gaps: 'M5 12a7 7 0 0 1 9.5-6.5M8.5 12a3.5 3.5 0 0 1 4-3.4M12 12v8M19 12a7 7 0 0 0-1-3.6M4 4l16 16',
  encounters: 'M2 15l1.5 4h6L12 14H2zM22 15l-1.5 4h-6L12 14h10M6 14v-4M18 14v-4M10 6h4M12 4v4',
  zones: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM9 12l2 2 4-4',
  ports: 'M12 8v13M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8 11h8M4 14c0 4 4 7 8 7s8-3 8-7M4 14l-1 2M20 14l1 2',
  import: 'M12 3v11M8 10l4 4 4-4M4 16v4h16v-4',
  alerts: 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4',
  inspections: 'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 14l2 2 4-4',
  risk: 'M12 3l9.5 17h-19zM12 10v4M12 17v.5',
  reports: 'M4 20h16M7 17v-5M12 17V6M17 17v-8',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6M18 14.5c2 .8 3.5 2.7 3.5 5.5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  reference: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6M9 11h4',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5L20 20',
  menu: 'M4 7h16M4 12h16M4 17h16',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3.5 2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  signal: 'M5 12a7 7 0 0 1 14 0M8.5 12a3.5 3.5 0 0 1 7 0M12 12v8',
  play: 'M7 5l12 7-12 7z',
  pin: 'M12 21c5-6 7-9 7-12a7 7 0 1 0-14 0c0 3 2 6 7 12M12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
};
export const icon = (name) => html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
