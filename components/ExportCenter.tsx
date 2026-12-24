'use client';

import React, { useMemo, useState } from 'react';
import type { Project } from '@/lib/types';
import { REFERENCE_STYLES, SECTION_LABELS, SECTION_ORDER } from '@/lib/constants';
import { runReview } from '@/lib/review';
import { downloadExport, fmtDate } from '@/lib/client';
import { Badge, Btn, Field, Icon, PageTitle } from './ui';

type ToastFn = (m: string, k?: any) => void;
type Upd = (updater: (p: Project) => Project) => void;

const DEFAULT_OPTIONS = {
  font: 'Times New Roman', fontSize: '12', lineSpacing: '2', marginInches: '1', pageNumbers: true, lineNumbers: true,
  headingStyle: 'numbered', citationStyle: '', tablePlacement: 'end', figurePlacement: 'end',
};

export default function ExportCenter({ project, onUpdate, toast, saveNow }: { project: Project; onUpdate: Upd; toast: ToastFn; saveNow: () => Promise<void> }) {
  const saved = (project as any).exportOptions || {};
  const [opts, setOpts] = useState<any>({ ...DEFAULT_OPTIONS, citationStyle: project.study.referenceStyle || 'vancouver', ...saved });
  const [busy, setBusy] = useState<string | null>(null);
  const [sectionKey, setSectionKey] = useState<string>('introduction');
  const [tableId, setTableId] = useState<string>('baseline');
  const [figureId, setFigureId] = useState<string>('');
  const [figFormat, setFigFormat] = useState('png');
  const [figDpi, setFigDpi] = useState('300');
  const [lastExport, setLastExport] = useState<{ name: string; type: string; at: string } | null>(null);
  const review = useMemo(() => runReview(project), [project]);
  const tables = project.analysis?.tables || {};
  const tableIds = project.analysis?.tableOrder || Object.keys(tables);
  const figures = project.analysis?.figures || [];
  const selectedFigure = figureId || figures[0]?.id || '';
  const activeTable = tables[tableId] ? tableId : tableIds[0] || '';
  const approved = SECTION_ORDER.filter((k) => project.sections[k]?.approved).length;

  function set(key: string, value: any) {
    const next = { ...opts, [key]: value };
    setOpts(next);
    onUpdate((p) => ({ ...p, exportOptions: next } as any));
  }

  async function run(type: string, extra: Record<string, any> = {}, label?: string) {
    setBusy(type + JSON.stringify(extra));
    try {
      await saveNow();
      const name = await downloadExport(project.id, type, { ...opts, ...extra, citationStyle: opts.citationStyle });
      setLastExport({ name, type: label || type, at: new Date().toISOString() });
      toast(`Exported ${name}.`, 'success');
    } catch (err: any) { toast(err?.message || 'Export failed.', 'error'); } finally { setBusy(null); }
  }
  const isLoading = (type: string, extra: Record<string, any> = {}) => busy === type + JSON.stringify(extra);

  return (
    <div className="page-scroll">
      <PageTitle eyebrow="Module 15 · Export center" title="Export Manuscript" icon="Download"
        sub="Build editable Word files, a submission PDF, Excel and CSV tables, vector figures, reference files, and a complete submission package. Every export is generated from the current saved project."
        actions={<Badge tone="outline">Outputs written to data/exports/{project.id}</Badge>} />

      <div className="export-layout">
        <div className="export-main">
          <div className="export-package-card">
            <div className="export-package-text">
              <div className="eyebrow light">Ready-to-assemble submission package</div>
              <h2>One ZIP with every manuscript file</h2>
              <p>Includes the main manuscript (DOCX and PDF), blinded manuscript, separate title page, Word and Excel tables, PNG/SVG/PDF figures with legends, RIS and BibTeX references, the statistical report and reproducible code, the reporting checklist, the quality report, and supplementary notes.</p>
              <div className="package-tags">
                <span><Icon name="Check" size={13} /> No patient-level dataset included</span>
                <span><Icon name="Check" size={13} /> Blinded and unblinded versions</span>
                <span><Icon name="Check" size={13} /> Editable files</span>
              </div>
            </div>
            <div className="export-package-action">
              <Btn variant="primary" size="lg" icon="Download" loading={isLoading('submission_zip')} disabled={busy !== null} onClick={() => run('submission_zip', {}, 'Complete submission package')}>Download submission package</Btn>
              <span>ZIP · generated {fmtDate(new Date().toISOString(), true)}</span>
            </div>
          </div>

          {lastExport ? (
            <div className="notice-banner success"><Icon name="CheckCircle2" size={17} /><div><strong>Last export:</strong> {lastExport.name} ({lastExport.type}) at {fmtDate(lastExport.at, true)}. Check your browser’s Downloads folder.</div></div>
          ) : null}

          <div className="export-card">
            <div className="export-card-head"><span className="export-step">01</span><div><h3>Manuscript files</h3><p>Editable Word manuscripts and a submission-ready PDF, including tables, figure legends, and figures.</p></div></div>
            <div className="export-grid">
              <button type="button" className="export-tile" disabled={busy !== null} onClick={() => run('manuscript_docx', {}, 'Main manuscript (Word)')}>
                <span className="tile-icon word"><Icon name="FileText" size={22} /></span><span><strong>Main manuscript</strong><em>DOCX · title page, abstract, full text, tables, figures</em></span>{isLoading('manuscript_docx') ? <Icon name="Loader2" size={17} className="spin" /> : <Icon name="Download" size={17} />}
              </button>
              <button type="button" className="export-tile" disabled={busy !== null} onClick={() => run('blinded_docx', {}, 'Blinded manuscript (Word)')}>
                <span className="tile-icon teal"><Icon name="EyeOff" size={22} /></span><span><strong>Blinded manuscript</strong><em>DOCX · no author identifiers, title page, or acknowledgments</em></span>{isLoading('blinded_docx') ? <Icon name="Loader2" size={17} className="spin" /> : <Icon name="Download" size={17} />}
              </button>
              <button type="button" className="export-tile" disabled={busy !== null} onClick={() => run('manuscript_pdf', {}, 'Main manuscript (PDF)')}>
                <span className="tile-icon red"><Icon name="FileDown" size={22} /></span><span><strong>Main manuscript</strong><em>PDF · formatted text, references, and tables</em></span>{isLoading('manuscript_pdf') ? <Icon name="Loader2" size={17} className="spin" /> : <Icon name="Download" size={17} />}
              </button>
              <button type="button" className="export-tile" disabled={busy !== null} onClick={() => run('title_page_docx', {}, 'Title page (Word)')}>
                <span className="tile-icon navy"><Icon name="UserRound" size={22} /></span><span><strong>Title page</strong><em>DOCX · authors, affiliations, corresponding author, metrics</em></span>{isLoading('title_page_docx') ? <Icon name="Loader2" size={17} className="spin" /> : <Icon name="Download" size={17} />}
              </button>
            </div>
            <div className="export-inline">
              <Field label="Individual section">
                <select className="input" value={sectionKey} onChange={(e) => setSectionKey(e.target.value)}>
                  {SECTION_ORDER.map((k) => <option key={k} value={k}>{SECTION_LABELS[k]}</option>)}
                </select>
              </Field>
              <Btn variant="secondary" icon="Download" loading={isLoading('section_docx', { section: sectionKey })} disabled={busy !== null} onClick={() => run('section_docx', { section: sectionKey }, 'Manuscript section (Word)')}>Export section as Word</Btn>
              <Btn variant="secondary" icon="FileDown" loading={isLoading('tables_docx')} disabled={busy !== null || !tableIds.length} onClick={() => run('tables_docx', {}, 'All tables (Word)')}>All tables as Word</Btn>
            </div>
          </div>

          <div className="export-card">
            <div className="export-card-head"><span className="export-step">02</span><div><h3>Tables and figures</h3><p>Three-line Word tables, formatted Excel workbooks, and vector-safe figure files at 300, 600, or 1200 DPI for TIFF.</p></div></div>
            {!project.analysis ? <div className="hint-box warning"><Icon name="AlertTriangle" size={16} /><div>No statistical analysis is stored. Run the analysis to enable table and figure exports.</div></div> : (
              <>
                <div className="export-inline">
                  <Field label="Table">
                    <select className="input" value={activeTable} onChange={(e) => setTableId(e.target.value)}>
                      {tableIds.map((id) => <option key={id} value={id}>{tables[id]?.title || id}</option>)}
                    </select>
                  </Field>
                  <Btn variant="secondary" icon="FileText" loading={isLoading('table_docx', { tableId: activeTable })} disabled={busy !== null || !activeTable} onClick={() => run('table_docx', { tableId: activeTable }, 'Single table (Word)')}>Table as Word</Btn>
                  <Btn variant="secondary" icon="FileSpreadsheet" loading={isLoading('table_xlsx', { tableId: activeTable })} disabled={busy !== null || !activeTable} onClick={() => run('table_xlsx', { tableId: activeTable }, 'Single table (Excel)')}>Table as Excel</Btn>
                </div>
                <div className="export-buttons-row">
                  <Btn variant="ghost" size="sm" icon="Table2" loading={isLoading('tables_xlsx')} disabled={busy !== null} onClick={() => run('tables_xlsx', {}, 'All tables (Excel)')}>All tables · Excel workbook</Btn>
                  <Btn variant="ghost" size="sm" icon="FileSpreadsheet" loading={isLoading('stats_xlsx')} disabled={busy !== null} onClick={() => run('stats_xlsx', {}, 'Statistical analysis report (Excel)')}>Statistical report · Excel</Btn>
                </div>
                <div className="export-inline wrap-row">
                  <Field label="Figure">
                    <select className="input" value={selectedFigure} onChange={(e) => setFigureId(e.target.value)}>
                      {figures.length ? figures.map((f, i) => <option key={f.id} value={f.id}>Figure {i + 1} · {f.title}</option>) : <option value="">No figures available</option>}
                    </select>
                  </Field>
                  <Field label="Format">
                    <select className="input slim-select" value={figFormat} onChange={(e) => setFigFormat(e.target.value)}><option value="png">PNG</option><option value="svg">SVG (vector)</option><option value="pdf">PDF (vector)</option><option value="tif">TIFF</option></select>
                  </Field>
                  <Field label="TIFF resolution">
                    <select className="input slim-select" value={figDpi} onChange={(e) => setFigDpi(e.target.value)}><option value="300">300 DPI</option><option value="600">600 DPI</option><option value="1200">1200 DPI</option></select>
                  </Field>
                  <Btn variant="secondary" icon="ImageIcon" loading={isLoading('figure', { figureId: selectedFigure, format: figFormat, dpi: Number(figDpi) })} disabled={busy !== null || !selectedFigure || !figures.length} onClick={() => run('figure', { figureId: selectedFigure, format: figFormat, dpi: Number(figDpi) }, 'Figure')}>Export figure</Btn>
                </div>
                <p className="tiny muted">PNG/SVG/PDF originate from the figure engine; TIFF files are converted from the PNG at the chosen resolution. Figures are displayed in the manuscript at readable width; re-check clarity after submission-system conversion.</p>
              </>
            )}
          </div>

          <div className="export-card">
            <div className="export-card-head"><span className="export-step">03</span><div><h3>References, analysis, and quality files</h3><p>Reference libraries, statistical outputs, reproducible code, data-quality report, and the reporting checklist.</p></div></div>
            <div className="export-grid three">
              <button type="button" className="export-tile compact" disabled={busy !== null || !project.references?.length} onClick={() => run('references_ris', {}, 'References (RIS)')}><span className="tile-icon navy"><Icon name="Library" size={20} /></span><span><strong>References</strong><em>RIS · EndNote, Zotero, Mendeley</em></span><Icon name="Download" size={16} /></button>
              <button type="button" className="export-tile compact" disabled={busy !== null || !project.references?.length} onClick={() => run('references_bibtex', {}, 'References (BibTeX)')}><span className="tile-icon navy"><Icon name="Quote" size={20} /></span><span><strong>References</strong><em>BibTeX · LaTeX, JabRef</em></span><Icon name="Download" size={16} /></button>
              <button type="button" className="export-tile compact" disabled={busy !== null || !project.analysis} onClick={() => run('stats_csv', {}, 'Statistical results (CSV bundle)')}><span className="tile-icon teal"><Icon name="FileSpreadsheet" size={20} /></span><span><strong>Statistical results</strong><em>ZIP · one CSV per table</em></span><Icon name="Download" size={16} /></button>
              <button type="button" className="export-tile compact" disabled={busy !== null || !project.analysis} onClick={() => run('analysis_code', {}, 'Analysis code')}><span className="tile-icon teal"><Icon name="BrainCircuit" size={20} /></span><span><strong>Analysis code</strong><em>ZIP · Python engine and config</em></span><Icon name="Download" size={16} /></button>
              <button type="button" className="export-tile compact" disabled={busy !== null} onClick={() => run('quality_report', {}, 'Data quality report')}><span className="tile-icon gold"><Icon name="ShieldCheck" size={20} /></span><span><strong>Quality and review report</strong><em>CSV · data issues and review findings</em></span><Icon name="Download" size={16} /></button>
              <button type="button" className="export-tile compact" disabled={busy !== null} onClick={() => run('checklist_csv', {}, 'Reporting checklist')}><span className="tile-icon gold"><Icon name="ClipboardCheck" size={20} /></span><span><strong>Reporting checklist</strong><em>CSV · current guideline statuses</em></span><Icon name="Download" size={16} /></button>
            </div>
          </div>

          <div className="export-card">
            <div className="export-card-head"><span className="export-step">04</span><div><h3>Formatting options</h3><p>Applied to Word, PDF, and package exports. Journal-specific requirements override these defaults; verify the target journal’s current instructions.</p></div></div>
            <div className="grid-3">
              <Field label="Font"><select className="input" value={opts.font} onChange={(e) => set('font', e.target.value)}><option>Times New Roman</option><option>Calibri</option><option>Arial</option><option>Georgia</option><option>Cambria</option></select></Field>
              <Field label="Font size"><select className="input" value={opts.fontSize} onChange={(e) => set('fontSize', e.target.value)}><option value="10">10 pt</option><option value="11">11 pt</option><option value="12">12 pt</option><option value="13">13 pt</option></select></Field>
              <Field label="Line spacing"><select className="input" value={opts.lineSpacing} onChange={(e) => set('lineSpacing', e.target.value)}><option value="1">Single</option><option value="1.5">1.5 lines</option><option value="2">Double</option></select></Field>
              <Field label="Page margins"><select className="input" value={opts.marginInches} onChange={(e) => set('marginInches', e.target.value)}><option value="0.75">0.75 inch</option><option value="1">1 inch</option><option value="1.25">1.25 inch</option></select></Field>
              <Field label="Heading style"><select className="input" value={opts.headingStyle} onChange={(e) => set('headingStyle', e.target.value)}><option value="numbered">Numbered headings</option><option value="plain">Unnumbered headings</option></select></Field>
              <Field label="Citation style"><select className="input" value={opts.citationStyle} onChange={(e) => set('citationStyle', e.target.value)}>{REFERENCE_STYLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></Field>
              <Field label="Table placement"><select className="input" value={opts.tablePlacement} onChange={(e) => set('tablePlacement', e.target.value)}><option value="end">After references (then figures)</option><option value="inline">After Results</option></select></Field>
            </div>
            <div className="export-toggles">
              <label className="switch-row compact"><input type="checkbox" checked={Boolean(opts.pageNumbers)} onChange={(e) => set('pageNumbers', e.target.checked)} /><span className="switch-ui" /><span><strong>Page numbers</strong><em>Centered in the footer of Word exports.</em></span></label>
              <label className="switch-row compact"><input type="checkbox" checked={Boolean(opts.lineNumbers)} onChange={(e) => set('lineNumbers', e.target.checked)} /><span className="switch-ui" /><span><strong>Line numbering</strong><em>Continuous line numbers for Word manuscript review.</em></span></label>
            </div>
            <div className="hint-box subtle"><Icon name="Info" size={16} /><div>Formatting is passed to the document engine when you click an export. The label “journal-specific” is not claimed: use the journal’s template for exact compliance. Citation renumbering by first appearance is applied to exports even if you have not renumbered the working project.</div></div>
          </div>
        </div>

        <aside className="export-side">
          <div className="side-card sticky-card">
            <div className="side-card-head"><h3>Before you export</h3><Badge tone={review.counts.errors ? 'red' : 'green'}>{review.counts.errors ? `${review.counts.errors} errors` : 'No blocking errors'}</Badge></div>
            <div className="export-readiness">
              <div><span>Sections approved</span><strong>{approved} / {SECTION_ORDER.length}</strong></div>
              <div><span>References</span><strong>{project.references?.length || 0}</strong></div>
              <div><span>Tables</span><strong>{Object.keys(tables).length}</strong></div>
              <div><span>Figures</span><strong>{figures.length}</strong></div>
              <div><span>Review score</span><strong>{review.score}/100</strong></div>
            </div>
            {SECTION_ORDER.some((k) => !project.sections[k]?.approved) ? <div className="hint-box warning"><Icon name="AlertTriangle" size={15} /><div>Some sections are not approved. Unapproved sections are still exported so you can review a complete draft; approve them before submission.</div></div> : <div className="hint-box"><Icon name="CheckCircle2" size={15} /><div>All manuscript sections are approved in the working project.</div></div>}
            {review.counts.errors ? <div className="hint-box warning"><Icon name="XCircle" size={15} /><div>{review.counts.errors} error(s) remain in Manuscript Review. Resolve them or confirm they do not apply before submission.</div></div> : null}
            <p className="side-note"><Icon name="Lock" size={15} /><span>Data location: project data are stored on this workstation’s server under <code>data/</code>. Exports are written to <code>data/exports/{project.id}</code>. No patient-level dataset is included in the submission package, and no patient rows are sent to an external AI provider.</span></p>
            <p className="side-note"><Icon name="ShieldCheck" size={15} /><span>Before submission, verify ethics details, registration, author contributions, conflicts, funding, data availability, AI-use disclosure, journal formatting, and every reference against its source.</span></p>
          </div>
        </aside>
      </div>
    </div>
  );
}
