'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisConfig, DatasetMeta, OutcomePair, Project, ResultFigure, ResultTable } from '@/lib/types';
import { apiJson, downloadExport, fmtDate } from '@/lib/client';
import { Badge, Btn, EmptyHint, Field, Icon, PageTitle, Segmented, Spinner } from './ui';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;

const NUMERIC_TYPES = ['continuous', 'binary', 'ordinal'];
const PALETTES = [
  { value: 'navy_teal', label: 'Navy and teal' }, { value: 'colorblind', label: 'Colorblind-safe (Okabe–Ito)' },
  { value: 'monochrome', label: 'Monochrome' }, { value: 'burgundy', label: 'Burgundy and slate' },
];

function labelFromPre(name: string): string {
  const base = name.replace(/_?(pre|preop|preoperative|baseline)(_score|_value)?$/i, '') || name;
  if (/^ikdc$/i.test(base)) return 'IKDC';
  if (/^koos$/i.test(base)) return 'KOOS';
  if (/^acl[_-]?rsi$/i.test(base)) return 'ACL-RSI';
  return base.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function defaultConfig(columns: any[]): AnalysisConfig {
  const names: string[] = columns.map((c) => c.name);
  const has = (n: string) => names.includes(n);
  const numeric = columns.filter((c) => NUMERIC_TYPES.includes(c.type));
  const groupCandidates = columns.filter((c) => c.name !== 'patient_id' && (c.type === 'nominal' || (c.type === 'binary' && !/complication|failure|reoperation|revision|retear|event/i.test(c.name))) && c.unique >= 2 && c.unique <= 6 && !/^(sex|gender)$/i.test(c.name));
  const groupVar = has('group') ? 'group' : groupCandidates[0]?.name || '';
  const idVar = columns.find((c) => c.type === 'identifier')?.name || '';
  const outcomes: OutcomePair[] = [];
  for (const c of columns) {
    if (!/_(pre|preop|preoperative|baseline)$/i.test(c.name)) continue;
    const base = c.name.replace(/_(pre|preop|preoperative|baseline)$/i, '');
    const candidates = [`${base}_12m`, `${base}_post`, `${base}_postop`, `${base}_final`, `${base}_followup`, `${base}_24m`];
    const post = candidates.find((x) => has(x));
    if (post && outcomes.length < 6) outcomes.push({ label: labelFromPre(c.name), pre: c.name, post, mcid: '' });
  }
  if (!outcomes.length) {
    const pre = numeric.find((c) => /pre|baseline|before/i.test(c.name))?.name || '';
    const post = numeric.find((c) => c.name !== pre && /post|follow|12m|final|outcome/i.test(c.name))?.name || '';
    if (pre && post) outcomes.push({ label: labelFromPre(pre), pre, post, mcid: '' });
  }
  const timeCandidates = columns.filter((c) => /failure_time|time_to|event_time|survival_time|followup_time|follow_up_time/i.test(c.name));
  const timeVar = timeCandidates[0]?.name || '';
  const eventVar = columns.find((c) => (c.type === 'binary' || (NUMERIC_TYPES.includes(c.type) && c.unique <= 2)) && /failure|event|retear|revision|reoperation/i.test(c.name) && !/time/i.test(c.name))?.name || '';
  const complicationVars = numeric.filter((c) => /complication|reoperation|revision|failure|retear|reintervention|readmission/i.test(c.name)).map((c) => c.name);
  const prePost = outcomes.flatMap((o) => [o.pre, o.post]);
  const correlationVars = Array.from(new Set([...prePost, ...(has('age') ? ['age'] : []), ...(has('bmi') ? ['bmi'] : [])])).filter(has).slice(0, 8);
  const baselineVars = Array.from(new Set([...columns.filter((c) => /^(age|sex|gender|bmi|asa|smoking|diabetes)$/i.test(c.name)).map((c) => c.name), ...outcomes.map((o) => o.pre)])).filter((x) => x !== groupVar).slice(0, 10);
  const confounders = ['age', 'sex', 'gender', 'bmi'].filter(has).filter((x) => x !== groupVar);
  return {
    groupVar, idVar, outcomes, timeVar, eventVar, complicationVars, correlationVars, baselineVars, confounders, landmark: '12',
    style: { palette: 'navy_teal', dpi: 300, width: 6.5, height: 4.2, fontSize: 9, showPoints: true },
  };
}

function normalizeConfig(raw: any, columns: any[]): AnalysisConfig {
  const base = defaultConfig(columns);
  if (!raw) return base;
  const names = new Set(columns.map((c) => c.name));
  const groupVar = names.has(raw.groupVar) ? raw.groupVar : base.groupVar;
  let outcomes: OutcomePair[] = Array.isArray(raw.outcomes) ? raw.outcomes.filter((o: any) => names.has(o.pre) && names.has(o.post)).map((o: any) => ({ label: String(o.label || labelFromPre(o.pre)), pre: o.pre, post: o.post, mcid: o.mcid ?? '' })) : [];
  if (!outcomes.length) outcomes = base.outcomes;
  return {
    ...base, ...raw, groupVar, outcomes,
    idVar: names.has(raw.idVar) ? raw.idVar : base.idVar,
    timeVar: !raw.timeVar ? '' : names.has(raw.timeVar) ? raw.timeVar : '',
    eventVar: !raw.eventVar ? '' : names.has(raw.eventVar) ? raw.eventVar : '',
    complicationVars: (raw.complicationVars || base.complicationVars || []).filter((x: string) => names.has(x)),
    correlationVars: (raw.correlationVars || base.correlationVars || []).filter((x: string) => names.has(x)),
    baselineVars: (raw.baselineVars || base.baselineVars || []).filter((x: string) => names.has(x)),
    confounders: (raw.confounders || base.confounders || []).filter((x: string) => names.has(x)),
    landmark: raw.landmark ?? '12',
    style: { ...base.style, ...(raw.style || {}) },
  };
}

export function SvgTable({ table }: { table: ResultTable }) {
  const ncol = table.columns.length;
  return (
    <div className="table-scroll">
      <table className="sci-table">
        <thead><tr>{table.columns.map((c) => <th key={c.key} className={c.align === 'left' || c.key === 'characteristic' || c.key === 'outcome' || c.key === 'term' || c.key === 'var' || c.key === 'group' ? 'left' : ''}>{c.label}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((r, i) => r.isHeader ? (
            <tr key={i} className="group-row"><td colSpan={ncol}>{r.cells[0]}</td></tr>
          ) : (
            <tr key={i}>{Array.from({ length: ncol }).map((_, j) => <td key={j} className={j === 0 ? 'left first-cell' : ''}>{r.cells[j] ?? ''}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {table.footnotes?.length ? <div className="table-notes">{table.footnotes.map((f, i) => <p key={i}>{f}</p>)}</div> : null}
    </div>
  );
}

export default function StatsLab({ project, onUpdate, toast, onNavigate }: { project: Project; onUpdate: Upd; toast: ToastFn; onNavigate: (k: string) => void }) {
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'upload' | 'analyze' | 'results' | 'table' | 'figure'>(null);
  const [tab, setTab] = useState<'tables' | 'figures' | 'quality' | 'data'>(project.analysis ? 'tables' : 'data');
  const [cfg, setCfg] = useState<AnalysisConfig | null>(null);
  const [planDirty, setPlanDirty] = useState(false);
  const [staleResults, setStaleResults] = useState(false);
  const [tableBusy, setTableBusy] = useState<string | null>(null);
  const [figBusy, setFigBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirtyAfterLoad = useRef(false);

  async function loadPreview(customCfg?: AnalysisConfig | null) {
    if (!project.dataset) { setPreview(null); setLoading(false); return; }
    setLoading(true); setLoadError(null);
    try {
      const res = await apiJson<any>(`/api/dataset?projectId=${encodeURIComponent(project.id)}`);
      setPreview(res.preview);
      const columns = res.preview?.columns || [];
      const raw = customCfg || project.analysisConfig;
      const nextCfg = normalizeConfig(raw, columns);
      setCfg(nextCfg);
      if (!raw || JSON.stringify(raw) !== JSON.stringify(nextCfg)) {
        // Store a complete default plan, but only after the preview has loaded.
        dirtyAfterLoad.current = true;
        onUpdate((p) => ({ ...p, analysisConfig: nextCfg }));
      }
    } catch (err: any) { setLoadError(err?.message || 'Could not load the stored dataset.'); } finally { setLoading(false); }
  }

  useEffect(() => { loadPreview(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [project.id, project.dataset?.uploadedAt]);

  const columns: any[] = preview?.columns || project.dataset?.columns || [];
  const names = columns.map((c) => c.name);
  const numericCols = columns.filter((c) => NUMERIC_TYPES.includes(c.type));
  const prePostOptions = numericCols.length ? numericCols : columns;
  const binaryCols = columns.filter((c) => c.type === 'binary' || (NUMERIC_TYPES.includes(c.type) && c.unique <= 2));
  const a = project.analysis;
  const analysisCurrent = Boolean(a);
  const c = cfg || defaultConfig(columns);
  const datasetIsDemo = Boolean(project.dataset?.isDemo);

  function persistCfg(next: AnalysisConfig, dirty = true) {
    setCfg(next);
    if (dirty && project.analysis) setPlanDirty(true);
    onUpdate((p) => ({ ...p, analysisConfig: next }));
  }
  function patchCfg(patch: Partial<AnalysisConfig>, dirty = true) { persistCfg({ ...c, ...patch }, dirty); }
  function patchStyle(patch: Record<string, any>) { persistCfg({ ...c, style: { ...(c.style || {}), ...patch } }, true); }
  function updateOutcome(idx: number, patch: Partial<OutcomePair>) {
    const outcomes = c.outcomes.map((o, i) => (i === idx ? { ...o, ...patch } : o));
    patchCfg({ outcomes });
  }
  function addOutcome() {
    const used = new Set(c.outcomes.flatMap((o) => [o.pre, o.post]));
    const pre = prePostOptions.find((x) => !used.has(x.name) && /pre|baseline/i.test(x.name))?.name || prePostOptions.find((x) => !used.has(x.name))?.name || '';
    const post = prePostOptions.find((x) => x.name !== pre && !used.has(x.name) && /post|12m|follow|final/i.test(x.name))?.name || prePostOptions.find((x) => x.name !== pre && !used.has(x.name))?.name || '';
    if (!pre || !post) { toast('No unused numeric columns are available for another outcome pair.', 'info'); return; }
    patchCfg({ outcomes: [...c.outcomes, { label: labelFromPre(pre), pre, post, mcid: '' }] });
  }
  function toggleIn(key: 'complicationVars' | 'correlationVars' | 'baselineVars' | 'confounders', name: string) {
    const list = c[key] || [];
    patchCfg({ [key]: list.includes(name) ? list.filter((x) => x !== name) : [...list, name] } as any);
  }

  async function uploadDataset(file: File | null, demo = false) {
    if (!demo && !file) return;
    if (project.analysis && project.sections.results?.content?.trim()) {
      if (!window.confirm('Uploading a new dataset clears the current analysis. The existing Results text will remain, but it will no longer match the dataset until you regenerate it. Continue?')) return;
    }
    setBusy('upload');
    try {
      const fd = new FormData();
      fd.append('projectId', project.id);
      if (demo) fd.append('demo', 'true'); else if (file) fd.append('file', file);
      const res = await apiJson<any>('/api/dataset', { method: 'POST', body: fd });
      const nextCfg = defaultConfig(res.preview?.columns || []);
      setPreview(res.preview); setCfg(nextCfg); setPlanDirty(false); setStaleResults(false); setTab('data');
      onUpdate((p) => ({ ...p, dataset: res.dataset, analysis: undefined, analysisConfig: nextCfg, updatedAt: new Date().toISOString() }));
      toast('Dataset loaded. Check the data quality report, confirm the variable roles, then run the analysis.', 'success');
    } catch (err: any) { toast(err?.message || 'Dataset upload failed.', 'error'); } finally { setBusy(null); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function runAnalysis() {
    if (!c.groupVar) { toast('Select a group variable.', 'warning'); return; }
    if (!c.outcomes.length) { toast('Add at least one preoperative and postoperative outcome pair.', 'warning'); return; }
    const bad = c.outcomes.find((o) => !o.pre || !o.post);
    if (bad) { toast('Each outcome pair needs a preoperative and a postoperative column.', 'warning'); return; }
    setBusy('analyze');
    try {
      const res = await apiJson<any>('/api/analysis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: project.id, config: c }) });
      onUpdate((p) => ({ ...p, analysis: res.analysis, analysisConfig: c }));
      setPlanDirty(false); setTab('tables');
      if (project.sections.results?.content?.trim()) setStaleResults(true);
      toast(`Analysis complete: ${res.analysis.n} patients, ${res.analysis.figures?.length || 0} figures, ${Object.keys(res.analysis.tables || {}).length} tables.`, 'success');
    } catch (err: any) { toast(err?.message || 'The analysis failed.', 'error'); } finally { setBusy(null); }
  }

  async function updateResultsText() {
    setBusy('results');
    try {
      const style = (project as any).results?.style || 'standard';
      const res = await apiJson<any>('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: project.id, section: 'results', action: 'generate', options: { style } }) });
      onUpdate((p) => ({ ...p, sections: { ...p.sections, results: { ...p.sections.results, content: res.content, approved: false, updatedAt: new Date().toISOString() } } }));
      setStaleResults(false);
      toast('Results text was regenerated from the new analysis. Review and approve it again.', 'success');
    } catch (err: any) { toast(err?.message || 'Could not regenerate Results.', 'error'); } finally { setBusy(null); }
  }

  async function exportTable(tableId: string, type: 'table_docx' | 'table_xlsx') {
    setTableBusy(`${tableId}-${type}`);
    try { const name = await downloadExport(project.id, type, { tableId, ...(project as any).results?.formatOptions || {} }); toast(`Exported ${name}.`, 'success'); }
    catch (err: any) { toast(err?.message || 'Table export failed.', 'error'); } finally { setTableBusy(null); }
  }
  async function exportFigure(fig: ResultFigure, format: string) {
    setFigBusy(`${fig.id}-${format}`);
    try { const name = await downloadExport(project.id, 'figure', { figureId: fig.id, format, dpi: Number(c.style?.dpi || 300) }); toast(`Exported ${name}.`, 'success'); }
    catch (err: any) { toast(err?.message || 'Figure export failed.', 'error'); } finally { setFigBusy(null); }
  }

  async function saveVariableMeta(name: string, field: 'label' | 'unit', value: string) {
    const nextCols = columns.map((x) => (x.name === name ? { ...x, [field]: value } : x));
    setPreview((p: any) => ({ ...p, columns: nextCols }));
    try {
      const res = await apiJson<any>('/api/dataset', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: project.id, columns: [{ name, [field]: value }] }) });
      onUpdate((p) => ({ ...p, dataset: { ...(p.dataset as DatasetMeta), columns: p.dataset?.columns?.map((x) => (x.name === name ? { ...x, [field]: value } : x)) || [] } }));
    } catch (err: any) { toast(err?.message || 'Could not save variable metadata.', 'error'); }
  }

  if (loading && !preview) return <div className="page-scroll"><PageTitle eyebrow="Module 4" title="Statistical Analysis Laboratory" icon="ChartNoAxesCombined" /><Spinner label="Loading dataset and analysis plan…" /></div>;

  // ---------------------------------------------------------------------------
  // Dataset empty state
  // ---------------------------------------------------------------------------
  if (!project.dataset) {
    return (
      <div className="page-scroll">
        <PageTitle eyebrow="Module 4 · Statistical analysis laboratory" title="Statistical Analysis Laboratory" icon="ChartNoAxesCombined" sub="Real calculations on your uploaded dataset. No simulated p values, no invented results." />
        <div className="empty-dataset">
          <div className="empty-dataset-icon"><Icon name="FileSpreadsheet" size={32} /></div>
          <h2>Upload the master analysis table</h2>
          <p>CSV, TSV, XLSX, XLS, and SPSS SAV files are supported. The original upload is preserved; the engine works on a normalized copy.</p>
          <div className="upload-actions">
            <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.sav" hidden onChange={(e) => uploadDataset(e.target.files?.[0] || null)} />
            <Btn variant="primary" size="lg" icon="Upload" loading={busy === 'upload'} onClick={() => fileRef.current?.click()}>Choose dataset file</Btn>
            <Btn variant="secondary" size="lg" icon="Sparkles" loading={busy === 'upload'} onClick={() => uploadDataset(null, true)}>Load demo ACL dataset</Btn>
          </div>
          <div className="empty-dataset-grid">
            <div><Icon name="ShieldCheck" size={18} /><strong>Local processing</strong><span>Patient rows stay on this server. The AI writer receives only structured summaries, never the row-level data.</span></div>
            <div><Icon name="ListChecks" size={18} /><strong>Automatic quality check</strong><span>Missing values, duplicates, range checks, zero variance, outliers, and direct identifiers are flagged before analysis.</span></div>
            <div><Icon name="FileBarChart" size={18} /><strong>Publication outputs</strong><span>Tables, figures, effect sizes, confidence intervals, and a results narrative tied to the actual calculations.</span></div>
          </div>
          <div className="hint-box"><Icon name="Info" size={16} /><div>A demo dataset with 60 synthetic patients is bundled for evaluation. All demo outputs are labeled as illustrative.</div></div>
        </div>
      </div>
    );
  }

  const ds = project.dataset;
  const pairOptions = prePostOptions.map((x) => <option key={x.name} value={x.name}>{x.label ? `${x.label} (${x.name})` : x.name}</option>);
  const anyTableBusy = busy !== null || tableBusy !== null || figBusy !== null;

  const defaultOutcomeForNew = () => {
    const used = new Set(c.outcomes.flatMap((o) => [o.pre, o.post]));
    return prePostOptions.find((x) => !used.has(x.name));
  };
  void defaultOutcomeForNew;

  return (
    <div className="page-scroll">
      <PageTitle eyebrow="Module 4 · Statistical analysis laboratory" title="Statistical Analysis Laboratory" icon="ChartNoAxesCombined"
        sub="Define the comparison, run validated statistical methods, and generate tables and figures from the actual dataset."
        actions={<>
          <Btn variant="secondary" size="sm" icon="Upload" loading={busy === 'upload'} onClick={() => fileRef.current?.click()}>Replace dataset</Btn>
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.sav" hidden onChange={(e) => uploadDataset(e.target.files?.[0] || null)} />
          <Btn variant="ghost" size="sm" icon="RefreshCw" disabled={busy === 'upload'} onClick={() => uploadDataset(null, true)}>Use demo dataset</Btn>
        </>} />

      <div className="dataset-bar">
        <div className="dataset-id"><span className="dataset-icon"><Icon name="FileSpreadsheet" size={20} /></span><div><strong>{ds.fileName}</strong><span>{ds.nRows} rows · {ds.nCols} variables · {ds.missingCells || 0} missing cells · uploaded {fmtDate(ds.uploadedAt)}</span></div></div>
        <div className="dataset-flags">
          {datasetIsDemo ? <Badge tone="gold">Synthetic demo data</Badge> : <Badge tone="teal">Researcher dataset</Badge>}
          <Badge tone="outline">Original preserved</Badge>
          <span className="tiny muted"><Icon name="Lock" size={12} /> processed locally</span>
        </div>
      </div>

      {loadError ? <div className="notice-banner warning"><Icon name="AlertTriangle" size={16} /><div>{loadError} <button type="button" className="link-btn" onClick={() => loadPreview()}>Try again</button></div></div> : null}

      <div className="stats-layout">
        {/* ---------------------------- Left: plan ---------------------------- */}
        <aside className="stats-plan">
          <div className="panel-head compact"><div className="eyebrow">Analysis plan</div><h2>Define the comparison</h2><p>The plan is stored with the project and can be changed before each run. Prespecified primary comparisons come first.</p></div>

          <div className="plan-section">
            <div className="plan-title"><span className="step-dot">1</span><h4>Variables and groups</h4></div>
            <Field label="Group variable" hint="Patients with a missing group are excluded from all analyses.">
              <select className="input" value={c.groupVar} onChange={(e) => patchCfg({ groupVar: e.target.value })}>
                <option value="">Select group variable…</option>
                {columns.map((x) => <option key={x.name} value={x.name}>{x.name} ({x.type})</option>)}
              </select>
            </Field>
            <Field label="Patient identifier" hint="Used only for duplicate checks and tracking; never sent to the AI writer.">
              <select className="input" value={c.idVar || ''} onChange={(e) => patchCfg({ idVar: e.target.value })}>
                <option value="">None / not specified</option>
                {columns.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
              </select>
            </Field>
          </div>

          <div className="plan-section">
            <div className="plan-title"><span className="step-dot">2</span><h4>Outcome pairs</h4><Badge tone="outline">{c.outcomes.length} pair{c.outcomes.length === 1 ? '' : 's'}</Badge></div>
            <p className="plan-help">The first pair is the primary outcome. The optional MCID is used only when you enter a threshold; it is never assumed.</p>
            {c.outcomes.map((o, idx) => (
              <div key={idx} className="outcome-card">
                <div className="outcome-card-head"><span>{idx === 0 ? 'Primary' : `Secondary ${idx}`}</span>{c.outcomes.length > 1 ? <button type="button" className="icon-btn danger" onClick={() => patchCfg({ outcomes: c.outcomes.filter((_, i) => i !== idx) })} title="Remove outcome pair"><Icon name="Trash2" size={14} /></button> : null}</div>
                <Field label="Outcome label"><input className="input" value={o.label} onChange={(e) => updateOutcome(idx, { label: e.target.value })} placeholder="e.g., IKDC" /></Field>
                <div className="grid-2">
                  <Field label="Preoperative"><select className="input" value={o.pre} onChange={(e) => updateOutcome(idx, { pre: e.target.value })}>{pairOptions}</select></Field>
                  <Field label="Postoperative / follow-up"><select className="input" value={o.post} onChange={(e) => updateOutcome(idx, { post: e.target.value })}>{pairOptions}</select></Field>
                </div>
                <Field label="MCID threshold" optional hint="Same units as the score. Leave blank if no verified threshold applies.">
                  <input type="number" step="any" className="input" value={o.mcid ?? ''} onChange={(e) => updateOutcome(idx, { mcid: e.target.value })} placeholder="e.g., 11.5" />
                </Field>
              </div>
            ))}
            <Btn size="sm" variant="secondary" icon="Plus" onClick={addOutcome}>Add outcome pair</Btn>
          </div>

          <div className="plan-section">
            <div className="plan-title"><span className="step-dot">3</span><h4>Events, failure, and survival</h4></div>
            <div className="grid-2">
              <Field label="Event indicator" hint="Binary 0/1 or yes/no. Optional.">
                <select className="input" value={c.eventVar || ''} onChange={(e) => patchCfg({ eventVar: e.target.value })}>
                  <option value="">None</option>
                  {columns.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="Time-to-event variable" hint="Time from index procedure to event or censoring.">
                <select className="input" value={c.timeVar || ''} onChange={(e) => patchCfg({ timeVar: e.target.value })}>
                  <option value="">None</option>
                  {columns.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Landmark time for survival estimate" hint="In the same unit as the time variable (for example, months).">
              <input type="number" step="any" className="input" value={c.landmark ?? ''} onChange={(e) => patchCfg({ landmark: e.target.value })} placeholder="12" />
            </Field>
            <div className="field"><span className="field-label">Complication / failure variables</span>
              <div className="chip-options">
                {binaryCols.length ? binaryCols.map((x) => <button type="button" key={x.name} className={`chip-option ${(c.complicationVars || []).includes(x.name) ? 'active' : ''}`} onClick={() => toggleIn('complicationVars', x.name)}>{x.name}</button>) : <span className="muted tiny">No binary variables detected.</span>}
              </div>
              <span className="field-hint">Rows are patient-level binary indicators. They are not counts of separate complications, and categories may overlap.</span>
            </div>
          </div>

          <div className="plan-section">
            <div className="plan-title"><span className="step-dot">4</span><h4>Baseline and adjustment</h4></div>
            <div className="field"><span className="field-label">Baseline variables for Table 1</span>
              <div className="chip-options">
                {columns.filter((x) => x.name !== c.groupVar && x.type !== 'identifier' && x.type !== 'date').map((x) => <button type="button" key={x.name} className={`chip-option ${(c.baselineVars || []).includes(x.name) ? 'active' : ''}`} onClick={() => toggleIn('baselineVars', x.name)}>{x.name}</button>)}
              </div>
            </div>
            <div className="field"><span className="field-label">Confounders for the regression model</span>
              <div className="chip-options">
                {columns.filter((x) => x.name !== c.groupVar && x.name !== c.outcomes[0]?.post && x.name !== c.outcomes[0]?.pre && x.type !== 'identifier' && x.type !== 'date').map((x) => <button type="button" key={x.name} className={`chip-option ${(c.confounders || []).includes(x.name) ? 'active' : ''}`} onClick={() => toggleIn('confounders', x.name)}>{x.name}</button>)}
              </div>
              <span className="field-hint">Adjusted models are observational. They do not remove unmeasured confounding.</span>
            </div>
            <div className="field"><span className="field-label">Correlation matrix variables</span>
              <div className="chip-options">
                {numericCols.map((x) => <button type="button" key={x.name} className={`chip-option ${(c.correlationVars || []).includes(x.name) ? 'active' : ''}`} onClick={() => toggleIn('correlationVars', x.name)}>{x.name}</button>)}
              </div>
            </div>
          </div>

          <div className="plan-section">
            <div className="plan-title"><span className="step-dot">5</span><h4>Figure style</h4></div>
            <div className="grid-2">
              <Field label="Color palette"><select className="input" value={c.style?.palette || 'navy_teal'} onChange={(e) => patchStyle({ palette: e.target.value })}>{PALETTES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></Field>
              <Field label="Raster resolution"><select className="input" value={String(c.style?.dpi || 300)} onChange={(e) => patchStyle({ dpi: Number(e.target.value) })}><option value="300">300 DPI</option><option value="600">600 DPI</option><option value="1200">1200 DPI</option></select></Field>
            </div>
            <div className="grid-3">
              <Field label="Width (in)"><input type="number" step="0.1" min="3" max="12" className="input" value={c.style?.width ?? 6.5} onChange={(e) => patchStyle({ width: Number(e.target.value) })} /></Field>
              <Field label="Height (in)"><input type="number" step="0.1" min="2.5" max="10" className="input" value={c.style?.height ?? 4.2} onChange={(e) => patchStyle({ height: Number(e.target.value) })} /></Field>
              <Field label="Base font (pt)"><input type="number" step="0.5" min="6" max="16" className="input" value={c.style?.fontSize ?? 9} onChange={(e) => patchStyle({ fontSize: Number(e.target.value) })} /></Field>
            </div>
            <label className="switch-row compact"><input type="checkbox" checked={c.style?.showPoints !== false} onChange={(e) => patchStyle({ showPoints: e.target.checked })} /><span className="switch-ui" /><span><strong>Show individual patient points</strong><em>Used in paired and box plots. Hiding points never changes the box statistics.</em></span></label>
            <div className="hint-box subtle"><Icon name="Info" size={16} /><div>Figure style changes apply the next time you run the analysis or “Regenerate figures”. SVG and vector PDF keep their vector quality.</div></div>
          </div>

          <div className="run-box">
            {planDirty && a ? <div className="notice-banner compact warning"><Icon name="AlertTriangle" size={15} /><div>The plan changed since the last run. Re-run to update results.</div></div> : null}
            <Btn variant="primary" size="lg" icon="Play" loading={busy === 'analyze'} disabled={anyTableBusy || !columns.length} onClick={runAnalysis} className="full-btn">{a ? (planDirty ? 'Update analysis' : 'Re-run full analysis') : 'Run full analysis'}</Btn>
            <p className="run-note"><Icon name="Lock" size={13} /> Calculations run on this server with Python (SciPy, statsmodels, lifelines, pandas, matplotlib). Nothing is simulated.</p>
            {a && planDirty ? <Btn variant="ghost" size="sm" icon="ChartNoAxesCombined" loading={busy === 'analyze'} disabled={anyTableBusy} onClick={runAnalysis}>Regenerate figures with this style</Btn> : null}
          </div>
        </aside>

        {/* ---------------------------- Right: results ---------------------------- */}
        <section className="stats-results">
          {a ? (
            <>
              <div className="result-summary">
                <div className="summary-card"><span>Patients analyzed</span><strong>{a.n}</strong><em>{a.groups?.length || 0} group{a.groups?.length === 1 ? '' : 's'}</em></div>
                <div className="summary-card"><span>Tables</span><strong>{Object.keys(a.tables || {}).length}</strong><em>publication-ready</em></div>
                <div className="summary-card"><span>Figures</span><strong>{a.figures?.length || 0}</strong><em>PNG · SVG · PDF</em></div>
                <div className="summary-card"><span>Missing cells</span><strong>{a.quality?.missingCells ?? 0}</strong><em>original file untouched</em></div>
              </div>
              <div className="analysis-meta"><span><Icon name="Clock" size={13} /> Generated {fmtDate(a.generatedAt, true)}</span><span><Icon name="Activity" size={13} /> {a.software}</span><span><Icon name="CheckCircle2" size={13} /> Engine v{a.engineVersion}</span></div>
              {staleResults ? (
                <div className="notice-banner warning stale-banner"><Icon name="AlertTriangle" size={17} /><div><strong>Results text may be out of date.</strong> The stored Results section was written before this analysis run. Replace it only after you review the new tables.</div><Btn size="sm" variant="secondary" icon="RefreshCw" loading={busy === 'results'} onClick={updateResultsText}>Regenerate Results text</Btn><button type="button" className="icon-btn" onClick={() => setStaleResults(false)} aria-label="Keep current Results text"><Icon name="X" size={15} /></button></div>
              ) : null}
              <div className="result-tabs">
                <Segmented value={tab} onChange={(v) => setTab(v as any)} options={[
                  { value: 'tables', label: 'Tables', icon: 'Table2' }, { value: 'figures', label: 'Figures', icon: 'ImageIcon' },
                  { value: 'quality', label: 'Data quality', icon: 'ShieldCheck' }, { value: 'data', label: 'Data preview', icon: 'FileSpreadsheet' },
                ]} />
                <span className="tiny muted">{a.groups?.join(' · ')}</span>
              </div>

              {tab === 'tables' ? (
                <div className="tables-stack">
                  {(a.tableOrder || Object.keys(a.tables || {})).map((tid) => {
                    const t = a.tables[tid];
                    if (!t) return null;
                    return (
                      <div key={tid} className="result-table-card">
                        <div className="table-card-head">
                          <div><div className="eyebrow">Generated from current analysis</div><h3>{t.title}</h3></div>
                          <div className="table-actions">
                            <Btn size="xs" variant="ghost" icon="FileText" loading={tableBusy === `${tid}-table_docx`} disabled={anyTableBusy} onClick={() => exportTable(tid, 'table_docx')}>Word</Btn>
                            <Btn size="xs" variant="ghost" icon="FileSpreadsheet" loading={tableBusy === `${tid}-table_xlsx`} disabled={anyTableBusy} onClick={() => exportTable(tid, 'table_xlsx')}>Excel</Btn>
                          </div>
                        </div>
                        <SvgTable table={t} />
                      </div>
                    );
                  })}
                  {!Object.keys(a.tables || {}).length ? <EmptyHint>No tables were produced. Check the analysis plan.</EmptyHint> : null}
                </div>
              ) : null}

              {tab === 'figures' ? (
                <div className="figures-stack">
                  <div className="figures-note"><span><Icon name="ImageIcon" size={16} /> Figures are generated directly from the current dataset and analysis plan.</span><Btn size="xs" variant="ghost" icon="RefreshCw" loading={busy === 'analyze'} disabled={anyTableBusy} onClick={runAnalysis}>Regenerate with current style</Btn></div>
                  <div className="figures-grid">
                    {(a.figures || []).map((f, i) => (
                      <div key={f.id} className="figure-card">
                        <div className="figure-preview"><a href={f.files.png} target="_blank" rel="noreferrer"><img src={f.files.png} alt={f.title} loading="lazy" /></a><span className="figure-num">Figure {i + 1}</span></div>
                        <div className="figure-body">
                          <h4>{f.title}</h4>
                          <p>{f.caption}</p>
                          <div className="figure-actions">
                            {(['png', 'svg', 'pdf', 'tiff'] as const).map((fmt) => (
                              <Btn key={fmt} size="xs" variant="secondary" icon="Download" loading={figBusy === `${f.id}-${fmt === 'tiff' ? 'tif' : fmt}`} disabled={figBusy !== null || busy !== null} onClick={() => exportFigure(f, fmt === 'tiff' ? 'tif' : fmt)}>{fmt.toUpperCase()}</Btn>
                            ))}
                            <a className="inline-link tiny" href={f.files.png} target="_blank" rel="noreferrer">Open full size <Icon name="ExternalLink" size={12} /></a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {!a.figures?.length ? <EmptyHint icon="ImageIcon">No figures were produced. Check that outcome pairs include paired numeric values.</EmptyHint> : null}
                  <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>Axes start at zero where appropriate for scores, and no patient is removed to exaggerate a difference. Figure captions are generated from the analysis and can be edited only by re-running the analysis; export a figure and edit its caption in your manuscript if needed.</div></div>
                </div>
              ) : null}

              {tab === 'quality' ? (
                <div className="quality-stack">
                  <div className="result-table-card">
                    <div className="table-card-head"><div><div className="eyebrow">Step 2 · Before analysis</div><h3>Data quality report</h3></div><Badge tone={(a.quality?.issues || []).some((i: any) => i.severity === 'critical') ? 'red' : 'teal'}>{(a.quality?.issues || []).length} item(s)</Badge></div>
                    <div className="quality-list">
                      {(a.quality?.issues || []).length ? a.quality.issues.map((it: any, i: number) => (
                        <div key={i} className={`check-item sev-${it.severity === 'critical' ? 'error' : it.severity === 'warning' ? 'warning' : 'info'}`}>
                          <Icon name={it.severity === 'critical' ? 'XCircle' : it.severity === 'warning' ? 'AlertTriangle' : 'Info'} size={16} />
                          <span>{it.variable ? <strong>{it.variable}: </strong> : null}{it.message}</span>
                        </div>
                      )) : <div className="empty-mini">No data-quality issues were detected for the variables examined.</div>}
                    </div>
                    <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>The engine never deletes or changes values in the original upload. Analysis uses available cases, and the number of observations is reported in every table.</div></div>
                  </div>
                  <div className="result-table-card">
                    <div className="table-card-head"><div><div className="eyebrow">Reproducibility</div><h3>Analysis audit trail</h3></div></div>
                    <div className="audit-list">
                      {(a.audit || []).map((note, i) => <div key={i} className="audit-item"><span>{String(i + 1).padStart(2, '0')}</span><p>{note}</p></div>)}
                      <div className="audit-item"><span>{String((a.audit || []).length + 1).padStart(2, '0')}</span><p>Analysis run on {fmtDate(a.generatedAt, true)} with {a.software}.</p></div>
                    </div>
                  </div>
                </div>
              ) : null}

              {tab === 'data' ? (
                <div className="quality-stack">
                  <div className="result-table-card">
                    <div className="table-card-head"><div><div className="eyebrow">Step 1 & 3 · Master table</div><h3>Variable definitions and classification</h3></div><Badge tone="outline">{columns.length} variables</Badge></div>
                    <div className="table-scroll">
                      <table className="sci-table definitions-table">
                        <thead><tr><th className="left">Variable</th><th>Suggested type</th><th>Missing</th><th>Unique</th><th className="left">Label</th><th className="left">Unit</th></tr></thead>
                        <tbody>
                          {columns.map((col: any) => (
                            <tr key={col.name}>
                              <td className="left first-cell"><code>{col.name}</code></td>
                              <td><Badge tone={col.type === 'identifier' ? 'outline' : col.type === 'continuous' ? 'teal' : 'neutral'}>{col.type}</Badge></td>
                              <td>{col.missing} ({col.missingPct}%)</td><td>{col.unique}</td>
                              <td className="left"><input className="input table-input" defaultValue={col.label || ''} placeholder="Researcher-defined label" onBlur={(e) => { if (e.target.value !== (col.label || '')) saveVariableMeta(col.name, 'label', e.target.value); }} /></td>
                              <td className="left"><input className="input table-input narrow" defaultValue={col.unit || ''} placeholder="unit" onBlur={(e) => { if (e.target.value !== (col.unit || '')) saveVariableMeta(col.name, 'unit', e.target.value); }} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="table-note">Type suggestions come from the values. Labels and units are saved and used in exports. Manual role overrides for analysis are set in the analysis plan on the left.</p>
                  </div>
                  <div className="result-table-card">
                    <div className="table-card-head"><div><div className="eyebrow">Preview · first 100 rows</div><h3>Master table</h3></div><span className="tiny muted">Cell editing is not enabled; edit the source file and upload again.</span></div>
                    <div className="table-scroll preview-scroll">
                      <table className="sci-table preview-table">
                        <thead><tr>{columns.map((col: any) => <th key={col.name}>{col.label || col.name}{col.unit ? ` (${col.unit})` : ''}</th>)}</tr></thead>
                        <tbody>
                          {(preview?.previewRows || []).slice(0, 30).map((row: any, i: number) => (
                            <tr key={i}>{columns.map((col: any) => <td key={col.name}>{row[col.name] === null || row[col.name] === undefined || row[col.name] === '' ? <span className="missing-cell">missing</span> : String(row[col.name])}</td>)}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {preview?.nRows > 30 ? <p className="table-note">Showing 30 of {preview.nRows} rows. All rows are used in the analysis.</p> : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="result-tabs"><Segmented value={tab === 'data' ? 'data' : 'tables'} onChange={(v) => setTab(v as any)} options={[{ value: 'tables', label: 'Analysis output', icon: 'Table2' }, { value: 'data', label: 'Data preview', icon: 'FileSpreadsheet' }]} /></div>
              {tab === 'data' ? (
                <div className="result-table-card">
                  <div className="table-card-head"><div><div className="eyebrow">Preview · first 100 rows</div><h3>{ds.fileName}</h3></div><Badge tone="outline">{columns.length} variables</Badge></div>
                  <div className="table-scroll preview-scroll">
                    <table className="sci-table preview-table">
                      <thead><tr>{columns.map((col: any) => <th key={col.name}>{col.label || col.name}{col.unit ? ` (${col.unit})` : ''}</th>)}</tr></thead>
                      <tbody>
                        {(preview?.previewRows || []).slice(0, 40).map((row: any, i: number) => (
                          <tr key={i}>{columns.map((col: any) => <td key={col.name}>{row[col.name] === null || row[col.name] === undefined || row[col.name] === '' ? <span className="missing-cell">missing</span> : String(row[col.name])}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="table-note">Check the preview and variable types. Variable labels and units can be edited after the first analysis, on the Data preview tab.</p>
                </div>
              ) : (
                <div className="stats-empty">
                  <div className="stats-empty-art"><Icon name="ChartNoAxesCombined" size={34} /></div>
                  <h3>Your analysis plan is ready to run</h3>
                  <p>Confirm the group variable, outcome pairs, event variables, and adjustment set on the left. The engine will compute descriptive statistics, paired and between-group comparisons, complications, correlation, regression, survival, tables, and figures.</p>
                  <div className="checklist-mini">
                    <div><Icon name={c.groupVar ? 'CheckCircle2' : 'Circle'} size={16} /><span>Group variable: <strong>{c.groupVar || 'not selected'}</strong></span></div>
                    <div><Icon name={c.outcomes.length ? 'CheckCircle2' : 'Circle'} size={16} /><span>Outcome pairs: <strong>{c.outcomes.map((o) => o.label).join(', ') || 'none'}</strong></span></div>
                    <div><Icon name={c.timeVar && c.eventVar ? 'CheckCircle2' : 'Circle'} size={16} /><span>Survival analysis: <strong>{c.timeVar && c.eventVar ? `${c.timeVar} / ${c.eventVar}` : 'not configured (optional)'}</strong></span></div>
                    <div><Icon name={(c.confounders || []).length ? 'CheckCircle2' : 'Circle'} size={16} /><span>Regression adjustment: <strong>{(c.confounders || []).join(', ') || 'unadjusted'}</strong></span></div>
                  </div>
                  <Btn variant="primary" size="lg" icon="Play" loading={busy === 'analyze'} disabled={anyTableBusy} onClick={runAnalysis}>Run full analysis</Btn>
                  <p className="tiny muted">The demo dataset is synthetic. If you changed it, the banner above will confirm that.</p>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
