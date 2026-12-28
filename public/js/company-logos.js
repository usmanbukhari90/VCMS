// One drawn logo per company. A company without a drawing gets a logo made from
// its initials, always the same one for the same name.
import { html } from './core.js';

const wave = (y, color, width = 2.6) => html`<path d="M6 ${y}q4.5-4 9 0t9 0 9 0 9 0" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
const logos = {
  'Meridian Apex Holdings': ['#14243f', html`<path d="M24 8L40 38H8z" fill="none" stroke="#d9b25f" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 8v30M24 8c-7 10-8 20-6 30M24 8c7 10 8 20 6 30" fill="none" stroke="#d9b25f" stroke-width="1.5"/>`],
  'Blue Lagoon Trading Ltd': ['#0c8fb0', html`<circle cx="24" cy="18" r="8" fill="#ffe08a"/>${wave(29, '#fff', 3)}${wave(36, '#bfeaf3', 3)}`],
  'Palm Shore Maritime Inc': ['#f3e6c4', html`<path d="M24 40c-1-8 0-14 3-20" fill="none" stroke="#8a5a2b" stroke-width="3"/><path d="M27 20c-6-7-13-6-16-1 6-2 11-1 16 1zM27 20c-3-8 1-12 7-12 0 6-2 9-7 12zM27 20c5-5 12-3 14 4-5-3-9-4-14-4zM27 20c-7 0-11 4-11 9 4-5 7-7 11-9z" fill="#1c7c4a"/><path d="M10 41q14-6 28 0z" fill="#d6a956"/>`],
  'Crescent Tide Shipping SA': ['#3a2a63', html`<path d="M30 9a13 13 0 1 0 6 20A15 15 0 0 1 30 9z" fill="#e9e2ff"/>${wave(39, '#a996e6', 2.6)}`],
  'Sandbar Marine Ltd': ['#c98f3f', html`<path d="M6 37q10-9 20-3t16-3v9H6z" fill="#fff3d6"/><path d="M8 27q9-8 17-3t15-3" fill="none" stroke="#fff3d6" stroke-width="3"/><path d="M14 19q6-5 11-2t10-2" fill="none" stroke="#fff3d6" stroke-width="2.2"/>`],
  'Northern Star Nominees': ['#0f1b2b', html`<path d="M24 6l3.5 14.5L42 24l-14.5 3.5L24 42l-3.5-14.5L6 24l14.5-3.5z" fill="#e8eef5"/><path d="M24 6v36M6 24h36" stroke="#0f1b2b" stroke-width=".8"/>`],
  'Indus Maritime Group': ['#0b5a3c', html`<circle cx="24" cy="11.5" r="3.5" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M24 15v25M16 20h16M9 28c1 8 7 12 15 12s14-4 15-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M9 28l-3 5M39 28l3 5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`],
  'Indus Container Lines': ['#0b5a3c', html`<path d="M8 28h15v9H8z" fill="#f4c542"/><path d="M25 28h15v9H25z" fill="#fff"/><path d="M16 17h15v9H16z" fill="#7fd1ae"/><path d="M12 28v9M16 28v9M19.5 28v9M29 28v9M33 28v9M36.5 28v9M20 17v9M24 17v9M27.5 17v9" stroke="#0b5a3c" stroke-width="1.2"/><path d="M12 12h24" stroke="#fff" stroke-width="2.6"/>`],
  'Karachi Coastal Services': ['#17608a', html`<path d="M20 38l2-20h5l2 20z" fill="#fff"/><path d="M21.5 23h6M21 30h7.5" stroke="#d6453d" stroke-width="3.5"/><path d="M21 12h7v6h-7z" fill="#ffd65a"/><path d="M20 12l4.5-4 4.5 4z" fill="#fff"/><path d="M18 14L7 11M18 16L7 19M31 14l10-3M31 16l10 3" stroke="#ffd65a" stroke-width="1.8"/><path d="M10 39h28" stroke="#fff" stroke-width="2.6"/>`],
  'Al Bahr Group': ['#0a4f58', html`<path d="M9 32h30c-2 5-6 7-10 7H18c-4 0-7-2-9-7z" fill="#e2bd6b"/><path d="M25 30V8c-9 5-13 12-14 20z" fill="#fff"/><path d="M27 12c6 4 9 9 10 16H27z" fill="#e2bd6b"/>`],
  'Al Bahr Tankers LLC': ['#0a4f58', html`<path d="M24 7c8 10 12 15 12 21a12 12 0 0 1-24 0c0-6 4-11 12-21z" fill="#e2bd6b"/><path d="M14 29q5-4 10 0t10 0" fill="none" stroke="#0a4f58" stroke-width="3"/>`],
  'Makran Fisheries Cooperative': ['#1f7a8c', html`<path d="M7 24c7-10 18-10 25-3l9-6-3 9 3 9-9-6c-7 7-18 7-25-3z" fill="#fff"/><circle cx="15" cy="22.5" r="1.8" fill="#1f7a8c"/><path d="M21 17q4 7 0 14M27 18q3 6 0 12" fill="none" stroke="#1f7a8c" stroke-width="1.8"/>`],
  'Serendib Ocean Foods': ['#d9531e', html`<path d="M24 39c-8-4-9-12-5-17 2 3 4 4 5 8 1-4 3-5 5-8 4 5 3 13-5 17z" fill="#fff"/><path d="M24 26c-4-4-4-11 0-17 4 6 4 13 0 17z" fill="#ffd98a"/><path d="M8 26c2 8 8 12 15 13M40 26c-2 8-8 12-15 13" fill="none" stroke="#ffd98a" stroke-width="2.6" stroke-linecap="round"/>`],
  'Straits Bulk Partners': ['#5b1f2d', html`<path d="M7 36l12-18 6 9 5-6 11 15z" fill="#f2c9a0"/><path d="M9 12h30" stroke="#fff" stroke-width="3"/><path d="M19 12v3M29 12v5" stroke="#fff" stroke-width="2.2"/>`],
  'Dhow Coast Logistics': ['#fbf2e1', html`<path d="M8 32h33c-3 6-7 8-11 8H18c-5 0-8-3-10-8z" fill="#8c3b1f"/><path d="M21 30V7l19 21z" fill="#d9531e"/><path d="M18 12v17H9z" fill="#e9a23b"/>`],
  'Arabian Marine Institute': ['#ffffff', html`<circle cx="24" cy="24" r="17" fill="none" stroke="#1b4f9c" stroke-width="2.6"/><path d="M24 14v19M24 17c-3-2-7-2-9-1v14c2-1 6-1 9 1 3-2 7-2 9-1V16c-2-1-6-1-9 1z" fill="#e3edfb" stroke="#1b4f9c" stroke-width="2" stroke-linejoin="round"/>${wave(37, '#22a0b6', 2.4)}`],
};
export function companyMark(name) {
  const known = logos[name];
  if (known) return html`<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="${known[0]}"/>${known[1]}</svg>`;
  const text = String(name || '?');
  const hue = [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  const initials = text.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return html`<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="hsl(${hue} 45% 32%)"/><path d="M0 34q12-8 24 0t24 0v14H0z" fill="hsl(${hue} 45% 44%)"/>
    <text x="24" y="28" text-anchor="middle" fill="#fff" style="font:600 19px var(--display)">${initials}</text></svg>`;
}
