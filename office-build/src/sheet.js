// Tabellen-Editor: Univer Sheets (offen, Apache-2.0) mit allen offenen Zusatzmodulen
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core';
import core from '@univerjs/preset-sheets-core/locales/de-DE';
import { UniverSheetsFilterPreset } from '@univerjs/preset-sheets-filter';
import filter from '@univerjs/preset-sheets-filter/locales/de-DE';
import { UniverSheetsSortPreset } from '@univerjs/preset-sheets-sort';
import sort from '@univerjs/preset-sheets-sort/locales/de-DE';
import { UniverSheetsConditionalFormattingPreset } from '@univerjs/preset-sheets-conditional-formatting';
import cf from '@univerjs/preset-sheets-conditional-formatting/locales/de-DE';
import { UniverSheetsDataValidationPreset } from '@univerjs/preset-sheets-data-validation';
import dv from '@univerjs/preset-sheets-data-validation/locales/de-DE';
import { UniverSheetsHyperLinkPreset } from '@univerjs/preset-sheets-hyper-link';
import hl from '@univerjs/preset-sheets-hyper-link/locales/de-DE';
import { UniverSheetsNotePreset } from '@univerjs/preset-sheets-note';
import note from '@univerjs/preset-sheets-note/locales/de-DE';
import { UniverSheetsFindReplacePreset } from '@univerjs/preset-sheets-find-replace';
import fr from '@univerjs/preset-sheets-find-replace/locales/de-DE';
import { UniverSheetsDrawingPreset } from '@univerjs/preset-sheets-drawing';
import dr from '@univerjs/preset-sheets-drawing/locales/de-DE';
import { UniverSheetsTablePreset } from '@univerjs/preset-sheets-table';
import tb from '@univerjs/preset-sheets-table/locales/de-DE';
import '@univerjs/preset-sheets-core/lib/index.css';
import '@univerjs/preset-sheets-filter/lib/index.css';
import '@univerjs/preset-sheets-sort/lib/index.css';
import '@univerjs/preset-sheets-conditional-formatting/lib/index.css';
import '@univerjs/preset-sheets-data-validation/lib/index.css';
import '@univerjs/preset-sheets-hyper-link/lib/index.css';
import '@univerjs/preset-sheets-note/lib/index.css';
import '@univerjs/preset-sheets-find-replace/lib/index.css';
import '@univerjs/preset-sheets-drawing/lib/index.css';
import '@univerjs/preset-sheets-table/lib/index.css';

export async function mount({ container, data, readOnly, onChange, ctx }) {
  container.innerHTML = ''; const host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0'; container.append(host);
  const { univerAPI } = createUniver({
    locale: LocaleType.DE_DE,
    locales: { [LocaleType.DE_DE]: mergeLocales(core, filter, sort, cf, dv, hl, note, fr, dr, tb) },
    presets: [UniverSheetsCorePreset({ container: host }), UniverSheetsFilterPreset(), UniverSheetsSortPreset(), UniverSheetsConditionalFormattingPreset(), UniverSheetsDataValidationPreset(), UniverSheetsHyperLinkPreset(), UniverSheetsNotePreset(), UniverSheetsFindReplacePreset(), UniverSheetsDrawingPreset(), UniverSheetsTablePreset()],
  });
  const wb = univerAPI.createWorkbook(data || { name: 'Mappe' });
  if (readOnly) { try { wb.setEditable(false); } catch {} }
  window.univerAPI = univerAPI;
  // Nur echte Datenänderungen (MUTATION = 2) zählen; Auswahl/Scrollen (OPERATION) und Formel-Neuberechnung nicht.
  if (!readOnly) univerAPI.addEvent(univerAPI.Event.CommandExecuted, e => { if (e && e.type === 2 && !/formula/i.test(String(e.id || ''))) onChange && onChange(); });
  const snap = () => univerAPI.getActiveWorkbook().save();
  const selection = () => { try { const r = univerAPI.getActiveWorkbook().getActiveRange(); return r ? { a1: r.getA1Notation(), rows: r.getValues() } : null; } catch { return null; } };

  async function headerPick(title, extra) {
    const cv = await ctx.convert(); const d = snap(); const rows = cv.readRange(d, '', 0); const head = rows[0] || [];
    if (!head.length) { ctx.toast('Die Tabelle ist leer.'); return null; }
    const opts = head.map((h, i) => ({ v: String(i), l: cv.colName(i) + ': ' + String(h || '(leer)').slice(0, 30) }));
    return ctx.form(title, [{ name: 'titleCol', label: 'Spalte mit dem Titel', type: 'select', options: opts }, ...extra(opts), { name: 'header', label: 'Erste Zeile ist Überschrift', type: 'checkbox', value: true }]);
  }
  return {
    getData: snap,
    exports: [
      { label: 'Excel (.xlsx)', run: async (cv, name) => ({ blob: await cv().then(m => m.sheetToXlsx(snap())), name: name + '.xlsx' }) },
      { label: 'CSV (erste Tabelle)', run: async (cv, name) => ({ blob: new Blob([await cv().then(m => m.sheetToCsv(snap()))], { type: 'text/csv;charset=utf-8' }), name: name + '.csv' }) },
    ],
    imports: { accept: '.xlsx,.csv,.tsv,.txt', run: async (file, cv) => { const m = await cv(); const base = file.name.replace(/\.[^.]+$/, ''); if (/\.xlsx$/i.test(file.name)) return { data: await m.xlsxToSheet(await file.arrayBuffer(), base), title: base }; return { data: m.csvToSheet(await file.text(), base), title: base }; } },
    actions: [
      { label: 'Zeilen als Aufgaben ins Board …', run: async () => { await ctx.saveNow(); const v = await headerPick('Aufgaben ins Board übertragen', opts => [{ name: 'statusCol', label: 'Spalte mit dem Status (passt zu Board-Spalten)', type: 'select', options: [{ v: '', l: '— keine —' }, ...opts] }]); if (!v) return; const r = await ctx.post('/api/office/to-board', { id: ctx.id, titleCol: +v.titleCol, statusCol: v.statusCol, header: v.header }); if (r.error) return ctx.toast(r.error); ctx.toast(`Board: ${r.added} neu, ${r.moved} verschoben, ${r.skipped} unverändert.`); } },
      { label: 'Termine in den Kalender …', run: async () => { await ctx.saveNow(); const v = await headerPick('Termine in den Kalender übertragen', opts => [{ name: 'dateCol', label: 'Spalte mit dem Datum (TT.MM.JJJJ oder JJJJ-MM-TT, optional mit Uhrzeit)', type: 'select', options: opts }]); if (!v) return; const r = await ctx.post('/api/office/to-calendar', { id: ctx.id, titleCol: +v.titleCol, dateCol: +v.dateCol, header: v.header }); if (r.error) return ctx.toast(r.error); ctx.toast(`Kalender: ${r.added} neu, ${r.updated} aktualisiert, ${r.past} in der Vergangenheit übersprungen.`); } },
      { label: 'Diagramm aus Auswahl …', run: async () => { const s = selection(); if (!s || !s.rows || s.rows.length < 2) return ctx.toast('Bitte zuerst einen Bereich mit Überschriften markieren (mind. 2 Zeilen).'); const cv = await ctx.convert(); ctx.showChart(cv.rangeToChart(s.rows), s.a1); } },
    ],
    destroy() { try { univerAPI.dispose(); } catch {} },
  };
}
