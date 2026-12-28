import { html, show, $, api, can, pageHead, busy, toast, position } from '../core.js';
import { icon } from '../icons.js';
import { shipPhoto, flag, vesselOf } from '../visuals.js';
import { createMap, addZones, addPorts, L } from '../map.js';

const labels = {
  rows: 'Rows in the file', added: 'Positions added', duplicates: 'Skipped: already stored', unknown_vessel: 'Skipped: MMSI not in the vessel list',
  invalid: 'Skipped: invalid values', new_gaps: 'New signal gaps', new_encounters: 'New encounters',
};
const needed = ['mmsi', 'timestamp', 'latitude', 'longitude'];

export default async function importPage(page) {
  if (!can('Analyst')) {
    show(page, html`${pageHead('Position data')}<div class="panel empty">Only analysts and administrators can add positions.</div>`);
    return;
  }
  const [{ vessels }, zones, ports, map0] = await Promise.all([api('/lookups'), api('/zones'), api('/ports'), api('/map')]);
  show(page, html`${pageHead('Position data', 'Ships report their position by AIS radio. Add single positions by hand or many from a file. A database trigger checks every new position for signal gaps.')}
    <div class="cols" style="margin-top:0">
      <section class="panel"><h2>Add one position</h2><form id="ping" class="stack">
        <label>Vessel<select name="vessel_id" required><option value="">Choose</option>${vessels.map((v) => html`<option value="${v.id}">${v.name}</option>`)}</select></label>
        <div id="last" class="last-seen" hidden></div>
        <p class="hint">Click on the map to fill in the position.</p><div class="map" style="height:300px"></div>
        <div class="two"><label>Latitude<input type="number" step="any" name="latitude" required></label><label>Longitude<input type="number" step="any" name="longitude" required></label></div>
        <label>Time (UTC)<input type="datetime-local" name="ping_time" required></label>
        <div class="two"><label>Speed (knots)<input type="number" step="any" min="0" name="speed_knots"></label><label>Heading (degrees)<input type="number" step="any" min="0" max="359.99" name="heading"></label></div>
        <button class="btn primary">Add position</button></form></section>
      <section class="panel"><h2>Import a CSV file</h2><form id="file" class="stack">
        <label class="drop">${icon('import')}<b>Drop a CSV file here</b><span>or select one</span><input type="file" name="file" accept=".csv,text/csv" required></label>
        <div id="preview"></div><button class="btn primary" disabled>Import file</button></form><div id="result" style="margin-top:14px"></div>
        <details><summary>File format</summary><p>The first line holds the column names. Needed: <code>mmsi</code>, <code>timestamp</code>, <code>latitude</code>, <code>longitude</code>. Optional: <code>speed</code>, <code>heading</code>. The project includes an example, <code>data/sample-ais.csv</code>.</p>
        <pre style="margin-top:10px">mmsi,timestamp,latitude,longitude,speed,heading
463999001,2026-12-21 06:00:00,24.80,66.97,0.1,90</pre></details></section></div>`);

  // ---- One position ----
  const form = $('#ping');
  const map = createMap($('.map', page), { zoom: 4 });
  addZones(map, zones);
  addPorts(map, ports, { onSelect: (p) => place(p.latitude, p.longitude) });
  let marker = null;
  let line = null;
  let last = null;
  const mark = () => {
    const [lat, lon] = [form.latitude.value, form.longitude.value].map(Number);
    if (!form.latitude.value || !form.longitude.value || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
    marker ??= L.circleMarker([lat, lon], { radius: 8, weight: 3, color: '#fff', fillColor: '#d92f31', fillOpacity: 1 }).addTo(map);
    marker.setLatLng([lat, lon]);
    line?.remove();
    if (last) line = L.polyline([[last.latitude, last.longitude], [lat, lon]], { color: '#fff', dashArray: '4 7', weight: 2 }).addTo(map);
  };
  function place(lat, lon) {
    form.latitude.value = Number(lat).toFixed(4);
    form.longitude.value = Number(lon).toFixed(4);
    mark();
  }
  map.on('click', (e) => place(e.latlng.lat, e.latlng.lng));
  form.latitude.oninput = form.longitude.oninput = mark;
  form.vessel_id.onchange = () => {
    const v = vesselOf(Number(form.vessel_id.value));
    last = map0.vessels.find((s) => s.vessel_id === v?.vessel_id);
    $('#last').hidden = !v;
    if (v) show($('#last'), html`${shipPhoto(v.type_name)}<span><b>${flag(v.flag_country)} ${v.name}</b><small>${last ? `Last seen at ${position(last.latitude, last.longitude)}, ${last.ping_time.slice(0, 16)} UTC` : 'No position stored yet'}</small></span>`);
    if (last) map.setView([last.latitude, last.longitude], 6);
    mark();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    busy($('button.primary', form), async () => {
      const result = await api('/pings', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      toast(result.new_gaps ? 'Position added. The trigger found a signal gap and raised an alert.' : 'Position added. No signal gap.');
    });
  };

  // ---- File: checked in the browser before it is sent ----
  const fileForm = $('#file');
  const button = $('button', fileForm);
  const drop = $('.drop', page);
  const check = async () => {
    const file = fileForm.file.files[0];
    button.disabled = true;
    if (!file) { show($('#preview'), ''); return; }
    const lines = (await file.text()).replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
    const cells = (l) => l.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const names = cells(lines[0] || '').map((n) => n.toLowerCase());
    const missing = needed.filter((n) => !names.includes(n));
    show($('#preview'), missing.length ? html`<div class="error-box">${file.name} cannot be imported. Missing columns: ${missing.join(', ')}.</div>`
      : html`<p><b>${file.name}</b>, ${lines.length - 1} rows. The first rows:</p><div class="table-wrap"><table><thead><tr>${names.map((n) => html`<th><span>${n}</span></th>`)}</tr></thead><tbody>${lines.slice(1, 5).map((l) => html`<tr>${cells(l).map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody></table></div>`);
    button.disabled = missing.length > 0;
  };
  fileForm.file.onchange = check;
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) { fileForm.file.files = e.dataTransfer.files; check(); } };
  fileForm.onsubmit = (e) => {
    e.preventDefault();
    busy(button, async () => {
      const result = await api('/pings/import', { method: 'POST', body: { csv: await fileForm.file.files[0].text() } });
      show($('#result'), html`<h3>Import finished</h3><dl class="facts" style="margin-top:8px">${Object.entries(labels).map(([key, label]) => html`<dt>${label}</dt><dd>${result[key]}</dd>`)}</dl>`);
    });
  };
}
