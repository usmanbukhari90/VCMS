// Side-view drawings of the vessel types, made of simple SVG shapes.
// Every ship sails to the right and stands on the bottom edge of its box.
import { html } from './core.js';

const FLOOR = 100;   // the waterline
const rect = (x, y, w, h, fill, r = 1) => html`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const line = (d, color = '#51626b', width = 2) => html`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const windows = (x, y, w, color = '#27414f') => html`<path d="M${x} ${y}h${w}" stroke="${color}" stroke-width="3" stroke-dasharray="4 3"/>`;

// from/to: stern and bow, deck: height of the deck, rise: how much higher the bow is
function hull({ from = 6, to, deck, rise = 10, color, boot = '#9a3a33' }) {
  return html`<path d="M${from} ${deck}L${from + 5} ${FLOOR}H${to - 24}Q${to - 10} ${FLOOR - 14} ${to} ${deck - rise}H${to - 38}L${to - 50} ${deck}Z" fill="${color}"/>
    <path d="M${from + 3.6} ${FLOOR - 8}L${from + 5} ${FLOOR}H${to - 24}Q${to - 19} ${FLOOR - 4} ${to - 16.5} ${FLOOR - 8}Z" fill="${boot}"/>
    <path d="M${from} ${deck + 1}H${to - 50}L${to - 38} ${deck - rise + 1}H${to}" fill="none" stroke="#ffffff66" stroke-width="1.6"/>`;
}
// Bridge and cabins at the stern, with funnel and mast
const tower = (x, deck, levels, funnel = '#0f5f80') => html`
  ${rect(x - 15, deck - levels * 9 + 2, 12, levels * 9 - 2, funnel)}${rect(x - 15, deck - levels * 9 + 6, 12, 4, '#fff', 0)}
  ${rect(x, deck - levels * 9, 26, levels * 9, '#f3f5f4')}${Array.from({ length: levels - 1 }, (_, i) => windows(x + 3, deck - i * 9 - 5, 20, '#8fa3ad'))}
  ${rect(x - 3, deck - levels * 9 - 9, 34, 10, '#fff')}${windows(x, deck - levels * 9 - 4, 29)}
  ${line(`M${x + 12} ${deck - levels * 9 - 9}v-14M${x + 6} ${deck - levels * 9 - 17}h12`)}`;
const crane = (x, deck, height = 30, reach = 30) => line(`M${x} ${deck}v${-height}l${reach} ${height * 0.35}M${x} ${deck - height}l${reach * 0.6} ${height * 0.65}`, '#d59a2b', 2.6);

const boxColors = ['#b5523f', '#2f6f8f', '#d9a441', '#5b7f68', '#8a9aa3', '#7d4d5f', '#dcdfdc'];
const stack = (x, deck, levels, seed) => Array.from({ length: levels }, (_, i) => rect(x, deck - (i + 1) * 8.5, 19, 8, boxColors[(seed * 3 + i * 5) % boxColors.length], 0.5));

const drawings = {
  'Container Ship': [400, html`${tower(62, 74, 6)}${[10, 28].map((x, i) => stack(x, 74, 3 - i, i + 1))}
    ${[4, 5, 6, 6, 5, 6, 5, 5, 4, 4, 3, 2].map((levels, i) => stack(98 + i * 20.5, 74, levels, i + 2))}${hull({ to: 394, deck: 74, rise: 12, color: '#1d3f55' })}`],
  'Oil Tanker': [390, html`${tower(36, 78, 5, '#b5523f')}${line('M72 74H336M96 78v-8M150 78v-8M260 78v-8M310 78v-8', '#8c5a4c', 3)}
    ${crane(200, 78, 24, 26)}${line('M352 66v-16')}${hull({ to: 384, deck: 78, rise: 11, color: '#33302f' })}`],
  'Chemical Tanker': [330, html`${tower(34, 76, 4, '#d59a2b')}${[84, 122, 160, 198, 236].map((x) => html`<path d="M${x} 76v-6q14 -8 28 0v6z" fill="#c9d3d2"/>`)}
    ${line('M70 66H272', '#7f8f92', 2.4)}${hull({ to: 324, deck: 76, color: '#a5532f', boot: '#40494d' })}`],
  'LNG Carrier': [390, html`${tower(34, 74, 6)}${[104, 164, 224, 284].map((x) => html`<path d="M${x - 27} 75a27 30 0 0 1 54 0z" fill="#e9edec"/><path d="M${x - 27} 75a27 30 0 0 1 20 -29q-10 12 -8 29z" fill="#fff"/>`)}
    ${line('M70 47H292', '#8fa3ad')}${hull({ to: 384, deck: 74, color: '#24556b' })}`],
  'Bulk Carrier': [380, html`${tower(34, 78, 5, '#40634f')}${[80, 128, 176, 224, 272].map((x) => rect(x, 71, 36, 8, '#8a5548'))}
    ${[122, 218].map((x) => crane(x, 78, 32, 34))}${hull({ to: 374, deck: 78, color: '#7a352d', boot: '#2d3437' })}`],
  'Cargo Ship': [340, html`${tower(34, 76, 4)}${rect(78, 66, 72, 11, '#c0c9c8')}${rect(168, 66, 72, 11, '#c0c9c8')}${stack(186, 66, 2, 3)}${stack(207, 66, 2, 5)}
    ${crane(158, 76, 38, 38)}${crane(74, 76, 38, 34)}${hull({ to: 334, deck: 76, color: '#2b5d4b' })}`],
  'Refrigerated Cargo': [340, html`${tower(34, 74, 4, '#2f6f8f')}${[78, 132, 186, 240].map((x) => rect(x, 66, 40, 9, '#b9c8cc'))}
    ${[125, 233].map((x) => line(`M${x} 74V34M${x} 40l-26 20M${x} 40l26 20`, '#d59a2b', 2.4))}${hull({ to: 334, deck: 74, color: '#dfe6e6', boot: '#2f6f8f' })}`],
  'Passenger Ship': [380, html`${rect(26, 62, 300, 14, '#fff')}${rect(40, 50, 270, 13, '#f6f7f5')}${rect(56, 39, 238, 12, '#fff')}${rect(230, 29, 50, 11, '#f6f7f5')}
    ${windows(34, 70, 284)}${windows(48, 57, 254)}${windows(64, 45, 222)}${windows(238, 34, 40)}<path d="M96 39l6 -22h22l4 22z" fill="#0f5f80"/>${line('M256 29v-16')}
    ${hull({ to: 374, deck: 76, rise: 12, color: '#f7f8f7', boot: '#1d3f55' })}`],
  'Research Vessel': [250, html`${rect(96, 58, 74, 16, '#fff')}${rect(110, 45, 54, 14, '#f3f5f4')}${rect(120, 33, 42, 13, '#fff')}${windows(102, 66, 62, '#8fa3ad')}${windows(116, 52, 44, '#8fa3ad')}${windows(125, 39, 34)}
    <circle cx="140" cy="25" r="8" fill="#fff"/>${line('M154 33V12M148 18h12')}${line('M12 74l8 -34h18l-2 34', '#d59a2b', 3)}${crane(62, 74, 24, 24)}${hull({ to: 244, deck: 74, color: '#1f6485' })}`],
  'Fishing Vessel': [220, html`${rect(112, 50, 40, 24, '#fff')}${rect(108, 37, 40, 14, '#f3f5f4')}${windows(112, 43, 34)}${windows(117, 61, 30, '#8fa3ad')}
    ${line('M128 37V10M120 18h16')}${line('M14 76l6 -44h16l2 44M20 32L128 14', '#d59a2b', 2.6)}<circle cx="66" cy="68" r="10" fill="#4f7f73"/><circle cx="66" cy="68" r="3" fill="#dfe6e6"/>${line('M66 58L28 33', '#6d7f86', 1.2)}
    ${rect(82, 66, 18, 9, '#d9a441')}${hull({ to: 214, deck: 75, rise: 15, color: '#2c6a86' })}`],
  Tug: [160, html`${rect(58, 52, 46, 22, '#fff')}${rect(64, 34, 34, 19, '#f3f5f4')}${windows(67, 42, 28)}${rect(46, 42, 11, 32, '#d59a2b')}${line('M82 34V14M76 21h12')}
    ${hull({ to: 154, deck: 74, rise: 9, color: '#a63f35', boot: '#2d3437' })}${line('M10 80H104', '#20292d', 4)}`],
};

export function shipDrawing(type, className = '') {
  const [width, body] = drawings[type] || drawings['Cargo Ship'];
  return html`<svg class="ship-side ${className}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100" width="${width}" height="100" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${body}</svg>`;
}
export const shipRatio = (type) => 100 / drawings[type][0];
