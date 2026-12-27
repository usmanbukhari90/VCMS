import { html, show, $, api, can, pageHead, busy, toast } from '../core.js';

const labels = {
  rows: 'Rows in the file', added: 'Positions added', duplicates: 'Skipped: already stored', unknown_vessel: 'Skipped: MMSI not in the vessel list',
  invalid: 'Skipped: invalid values', new_gaps: 'New signal gaps', new_encounters: 'New encounters',
};

export default async function importPage(page) {
  if (!can('Analyst')) {
    show(page, html`${pageHead('Position data')}<div class="panel empty">Only analysts and administrators can add positions.</div>`);
    return;
  }
  const { vessels } = await api('/lookups');
  show(page, html`${pageHead('Position data', 'Add AIS positions by hand or from a file. Every new position is checked for signal gaps by a database trigger.')}
    <div class="cols" style="margin-top:0">
      <section class="panel"><h2>Add one position</h2><form id="ping" style="display:grid;gap:12px;margin-top:12px">
        <label>Vessel<select name="vessel_id" required><option value="">Choose</option>${vessels.map((v) => html`<option value="${v.id}">${v.name}</option>`)}</select></label>
        <label>Time (UTC)<input type="datetime-local" name="ping_time" required></label>
        <label>Latitude<input type="number" step="any" name="latitude" required></label>
        <label>Longitude<input type="number" step="any" name="longitude" required></label>
        <label>Speed (knots)<input type="number" step="any" name="speed_knots"></label>
        <label>Heading (degrees)<input type="number" step="any" name="heading"></label>
        <button class="btn primary">Add position</button></form></section>
      <section class="panel"><h2>Import a CSV file</h2><form id="file" style="display:grid;gap:12px;margin-top:12px">
        <label>File<input type="file" name="file" accept=".csv,text/csv" required></label>
        <button class="btn primary">Import file</button></form><div id="result" style="margin-top:14px"></div>
        <details><summary>File format</summary><p>The first line holds the column names. Needed: <code>mmsi</code>, <code>timestamp</code>, <code>latitude</code>, <code>longitude</code>. Optional: <code>speed</code>, <code>heading</code>. The project includes an example, <code>data/sample-ais.csv</code>.</p>
        <pre style="margin-top:10px">mmsi,timestamp,latitude,longitude,speed,heading
463999001,2026-12-21 06:00:00,24.80,66.97,0.1,90</pre></details></section></div>`);

  $('#ping').onsubmit = (e) => {
    e.preventDefault();
    busy($('button', e.target), async () => {
      const result = await api('/pings', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      toast(result.new_gaps ? 'Position added. The trigger found a signal gap and raised an alert.' : 'Position added. No signal gap.');
    });
  };
  $('#file').onsubmit = (e) => {
    e.preventDefault();
    busy($('button', e.target), async () => {
      const result = await api('/pings/import', { method: 'POST', body: { csv: await e.target.file.files[0].text() } });
      show($('#result'), html`<dl class="facts">${Object.entries(labels).map(([key, label]) => html`<dt>${label}</dt><dd>${result[key]}</dd>`)}</dl>`);
    });
  };
}
