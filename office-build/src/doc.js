// Dokument-Editor: Univer Docs (offen, Apache-2.0)
import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets';
import { UniverDocsCorePreset } from '@univerjs/preset-docs-core';
import core from '@univerjs/preset-docs-core/locales/de-DE';
import { UniverDocsDrawingPreset } from '@univerjs/preset-docs-drawing';
import dr from '@univerjs/preset-docs-drawing/locales/de-DE';
import { UniverDocsHyperLinkPreset } from '@univerjs/preset-docs-hyper-link';
import hl from '@univerjs/preset-docs-hyper-link/locales/de-DE';
import '@univerjs/preset-docs-core/lib/index.css';
import '@univerjs/preset-docs-drawing/lib/index.css';
import '@univerjs/preset-docs-hyper-link/lib/index.css';

export async function mount({ container, data, readOnly, onChange, ctx }) {
  container.innerHTML = ''; const host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0'; container.append(host);
  const { univerAPI } = createUniver({
    locale: LocaleType.DE_DE,
    locales: { [LocaleType.DE_DE]: mergeLocales(core, dr, hl) },
    presets: [UniverDocsCorePreset({ container: host }), UniverDocsDrawingPreset(), UniverDocsHyperLinkPreset()],
  });
  const doc = univerAPI.createDocument(data || {});
  if (readOnly) { try { doc.getPermission().setReadOnly(); } catch {} }
  window.univerAPI = univerAPI;
  // Nur echte Datenänderungen (MUTATION = 2) zählen; Auswahl/Scrollen (OPERATION) und Formel-Neuberechnung nicht.
  if (!readOnly) univerAPI.addEvent(univerAPI.Event.CommandExecuted, e => { if (e && e.type === 2 && !/formula/i.test(String(e.id || ''))) onChange && onChange(); });
  const snap = () => univerAPI.getActiveDocument().save();
  const append = t => univerAPI.getActiveDocument().appendParagraph(t);
  return {
    getData: snap,
    exports: [
      { label: 'Word (.docx)', run: async (cv, name) => ({ blob: await cv().then(m => m.docToDocx(snap())), name: name + '.docx' }) },
      { label: 'Markdown (.md)', run: async (cv, name) => ({ blob: new Blob([await cv().then(m => m.docToMd(snap()))], { type: 'text/markdown;charset=utf-8' }), name: name + '.md' }) },
      { label: 'Text (.txt)', run: async (cv, name) => ({ blob: new Blob([await cv().then(m => m.docToText(snap()))], { type: 'text/plain;charset=utf-8' }), name: name + '.txt' }) },
    ],
    imports: { accept: '.docx,.md,.markdown,.txt', run: async (file, cv) => { const m = await cv(); const base = file.name.replace(/\.[^.]+$/, ''); if (/\.docx$/i.test(file.name)) return { data: await m.docxToDoc(await file.arrayBuffer(), base), title: base }; return { data: m.mdToDoc(await file.text(), base), title: base }; } },
    actions: [
      { label: 'Tabellenbereich einfügen (Kopie + Verweis) …', run: async () => { const r = await ctx.pickSheetRange(true); if (!r) return; append(`[[${r.src}]]`); for (const row of r.rows) append(row.map(c => (c == null ? '' : String(c))).join('  |  ')); ctx.toast('Bereich eingefügt. Es ist eine Kopie – der Verweis führt zur Tabelle.'); } },
      { label: 'Verweis auf Office-Datei einfügen …', run: async () => { const n = await ctx.pickNode(); if (!n) return; append(`[[office:${n.id}]] ${n.title}`); } },
    ],
    destroy() { try { univerAPI.dispose(); } catch {} },
  };
}
