'use client';

import React, { useState } from 'react';
import type { Project, ResultFigure } from '@/lib/types';
import { downloadExport, fmtDate } from '@/lib/client';
import { Badge, Btn, EmptyHint, Field, Icon, PageTitle, Segmented } from './ui';
import EditorSection from './EditorSection';
import { SvgTable } from './StatsLab';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;
type View = 'editor' | 'tables' | 'figures';

export default function ResultsStudio({ project, onUpdate, toast, onNavigate }: { project: Project; onUpdate: Upd; toast: ToastFn; onNavigate: (k: string) => void }) {
  const [view, setView] = useState<View>('editor');
  const [busy, setBusy] = useState<string | null>(null);
  const a = project.analysis;
  const style = (project as any).results?.style || 'standard';
  const setStyle = (s: string) => onUpdate((p) => ({ ...p, results: { ...((p as any).results || {}), style: s } } as Project));

  async function exportTable(tableId: string, type: 'table_docx' | 'table_xlsx') {
    setBusy(`${tableId}-${type}`);
    try { const name = await downloadExport(project.id, type, { tableId }); toast(`Exported ${name}.`, 'success'); }
    catch (err: any) { toast(err?.message || 'Table export failed.', 'error'); } finally { setBusy(null); }
  }
  async function exportFigure(fig: ResultFigure, format: string) {
    setBusy(`${fig.id}-${format}`);
    try { const name = await downloadExport(project.id, 'figure', { figureId: fig.id, format, dpi: Number(a?.config?.style?.dpi || 300) }); toast(`Exported ${name}.`, 'success'); }
    catch (err: any) { toast(err?.message || 'Figure export failed.', 'error'); } finally { setBusy(null); }
  }

  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 7 · Results section builder</div>
        <h2>Numbers first. Prose second.</h2>
        <p>The Results section is generated only from the current statistical output. It reports findings, links tables and figures, and does not interpret mechanisms or cite literature.</p>
      </div>

      {!a ? (
        <div className="hint-box warning"><Icon name="AlertTriangle" size={16} /><div><strong>No statistical analysis yet.</strong> The Results writer is locked because it will not invent numerical results. Upload a dataset and run the analysis first.<br /><Btn size="sm" variant="secondary" icon="ChartNoAxesCombined" onClick={() => onNavigate('stats')} style={{ marginTop: 8 }}>Open Statistical Analysis</Btn></div></div>
      ) : (
        <>
          <div className="finding-card">
            <div className="finding-head"><span className="step-dot">Σ</span><div><h4>Current analysis</h4><p>{fmtDate(a.generatedAt, true)} · {a.software}</p></div></div>
            <div className="finding-grid">
              <div><span>Patients</span><strong>{a.n}</strong></div>
              <div><span>Groups</span><strong>{a.groups?.length || 0}</strong></div>
              <div><span>Outcomes</span><strong>{a.config?.outcomes?.length || 0}</strong></div>
              <div><span>Tables</span><strong>{Object.keys(a.tables || {}).length}</strong></div>
              <div><span>Figures</span><strong>{a.figures?.length || 0}</strong></div>
              <div><span>Missing cells</span><strong>{a.quality?.missingCells ?? 0}</strong></div>
            </div>
            <div className="finding-note"><Icon name="Info" size={14} /> {a.groups?.join(' · ')}</div>
          </div>
          {project.sections.results?.approved ? <div className="hint-box"><Icon name="ShieldCheck" size={16} /><div>This section is <strong>approved</strong>. If you re-run the analysis, the Statistical Analysis page asks before replacing the Results text.</div></div> : null}
          <div className="input-box">
            <div className="input-box-head"><span className="step-dot">Aa</span><div><h4>Results detail</h4><p>All styles use the same calculations. Only the amount of reporting changes.</p></div></div>
            <div className="length-options vertical">
              <button type="button" className={`length-option wide ${style === 'concise' ? 'active' : ''}`} onClick={() => setStyle('concise')}><strong>Concise</strong><span>Key sample size, primary result, and main adverse events. Shortest journal-style Results.</span></button>
              <button type="button" className={`length-option wide ${style === 'standard' ? 'active' : ''}`} onClick={() => setStyle('standard')}><strong>Standard journal Results</strong><span>Baseline, primary and secondary outcomes, complications, additional analyses, and survival when available.</span></button>
              <button type="button" className={`length-option wide ${style === 'detailed' ? 'active' : ''}`} onClick={() => setStyle('detailed')}><strong>Detailed Results</strong><span>Adds figure callouts, data-quality notes, and a reproducibility statement.</span></button>
            </div>
          </div>
          <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>The writer does not repeat every number in the tables. It refers to the table or figure that contains the full data. No causal language is added.</div></div>
          <div className="soft-row wrap">
            <Btn size="sm" variant="ghost" icon="Table2" onClick={() => setView('tables')}>View {Object.keys(a.tables || {}).length} tables</Btn>
            <Btn size="sm" variant="ghost" icon="ImageIcon" onClick={() => setView('figures')}>View {a.figures?.length || 0} figures</Btn>
            <Btn size="sm" variant="ghost" icon="ChartNoAxesCombined" onClick={() => onNavigate('stats')}>Open Statistical Analysis</Btn>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 7" title="Results Section Builder" icon="FileBarChart" sub="Generated from real calculations. Each value is linked to the current statistical output and its table or figure."
        actions={<Segmented value={view} onChange={(v) => setView(v as View)} options={[{ value: 'editor', label: 'Results text', icon: 'FileText' }, { value: 'tables', label: 'Tables', icon: 'Table2' }, { value: 'figures', label: 'Figures', icon: 'ImageIcon' }]} />} />

      {view === 'editor' ? (
        <EditorSection project={project} section="results" onUpdate={onUpdate} toast={toast} left={left} options={{ style }}
          generateLabel="Generate from analysis" generateDisabled={!a}
          generateHint={!a ? 'Run the statistical analysis first. The writer will not invent numerical results.' : 'Every numerical statement is linked to the current statistical output. The section does not interpret findings or introduce external literature.'} />
      ) : (
        <div className="studio-page">
          {!a ? (
            <div className="stats-empty"><div className="stats-empty-art"><Icon name="FileBarChart" size={34} /></div><h3>No tables or figures yet</h3><p>Run the statistical analysis to generate publication-ready tables and figures.</p><Btn variant="primary" icon="ChartNoAxesCombined" onClick={() => onNavigate('stats')}>Open Statistical Analysis</Btn></div>
          ) : view === 'tables' ? (
            <div className="tables-stack">
              <div className="figures-note"><span><Icon name="Table2" size={16} /> Three-line tables generated from the current analysis. Export individual tables as Word or Excel.</span><Btn size="xs" variant="ghost" icon="ChartNoAxesCombined" onClick={() => onNavigate('stats')}>Edit analysis plan</Btn></div>
              {(a.tableOrder || Object.keys(a.tables || {})).map((tid) => {
                const t = a.tables[tid];
                if (!t) return null;
                return (
                  <div key={tid} className="result-table-card">
                    <div className="table-card-head">
                      <div><div className="eyebrow">Module 5 · Scientific table generator</div><h3>{t.title}</h3></div>
                      <div className="table-actions">
                        <Btn size="xs" variant="ghost" icon="FileText" loading={busy === `${tid}-table_docx`} disabled={busy !== null} onClick={() => exportTable(tid, 'table_docx')}>Word</Btn>
                        <Btn size="xs" variant="ghost" icon="FileSpreadsheet" loading={busy === `${tid}-table_xlsx`} disabled={busy !== null} onClick={() => exportTable(tid, 'table_xlsx')}>Excel</Btn>
                      </div>
                    </div>
                    <SvgTable table={t} />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="figures-stack">
              <div className="figures-note"><span><Icon name="ImageIcon" size={16} /> Module 6 · Figure Studio. Export from the actual results at 300, 600, or 1200 DPI. Change palette, size, and fonts in Statistical Analysis → Figure style.</span><Btn size="xs" variant="ghost" icon="ChartNoAxesCombined" onClick={() => onNavigate('stats')}>Open Figure Studio</Btn></div>
              <div className="figures-grid">
                {(a.figures || []).map((f, i) => (
                  <div key={f.id} className="figure-card">
                    <div className="figure-preview"><a href={f.files.png} target="_blank" rel="noreferrer"><img src={f.files.png} alt={f.title} loading="lazy" /></a><span className="figure-num">Figure {i + 1}</span></div>
                    <div className="figure-body">
                      <h4>{f.title}</h4>
                      <p>{f.caption}</p>
                      <div className="figure-actions">
                        {(['png', 'svg', 'pdf', 'tiff'] as const).map((fmt) => (
                          <Btn key={fmt} size="xs" variant="secondary" icon="Download" loading={busy === `${f.id}-${fmt === 'tiff' ? 'tif' : fmt}`} disabled={busy !== null} onClick={() => exportFigure(f, fmt === 'tiff' ? 'tif' : fmt)}>{fmt.toUpperCase()}</Btn>
                        ))}
                        <a className="inline-link tiny" href={f.files.png} target="_blank" rel="noreferrer">Open full size <Icon name="ExternalLink" size={12} /></a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {!a.figures?.length ? <EmptyHint icon="ImageIcon">No figures were generated for this analysis.</EmptyHint> : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
