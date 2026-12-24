'use client';

import React, { useMemo, useState } from 'react';
import type { Project } from '@/lib/types';
import { apiJson, copyToClipboard } from '@/lib/client';
import { Badge, Btn, Field, Icon } from './ui';

const METHODS: { value: string; label: string; group: string }[] = [
  { value: 'independent_means', label: 'Two independent means (t test)', group: 'Means' },
  { value: 'paired_means', label: 'Paired means (before–after)', group: 'Means' },
  { value: 'multiple_means', label: 'Multiple groups (one-way ANOVA)', group: 'Means' },
  { value: 'noninferiority_means', label: 'Noninferiority — means', group: 'Noninferiority / equivalence' },
  { value: 'equivalence_means', label: 'Equivalence — means (TOST approximation)', group: 'Noninferiority / equivalence' },
  { value: 'proportions', label: 'Two independent proportions', group: 'Proportions and survival' },
  { value: 'noninferiority_proportions', label: 'Noninferiority — proportions', group: 'Noninferiority / equivalence' },
  { value: 'survival', label: 'Time-to-event (log-rank, Schoenfeld)', group: 'Proportions and survival' },
  { value: 'correlation', label: 'Correlation coefficient', group: 'Correlation and regression' },
  { value: 'regression', label: 'Multivariable linear regression (Cohen f²)', group: 'Correlation and regression' },
];

export default function SampleSizeCalculator({ project, onUpdate, toast }: { project: Project; onUpdate: (updater: (p: Project) => Project) => void; toast: (m: string, k?: any) => void }) {
  const mss = project.methods?.sampleSize || {};
  const savedCfg = project.sampleSize?.config || {};
  const initial = useMemo(() => ({
    method: savedCfg.method || mss.method || 'independent_means', retrospective: Boolean(savedCfg.retrospective ?? mss.retrospective),
    outcomeName: savedCfg.outcomeName ?? mss.outcomeName ?? '', meanDiff: savedCfg.meanDiff ?? mss.meanDiff ?? '', sd: savedCfg.sd ?? mss.sd ?? '',
    correlation: savedCfg.correlation ?? mss.correlation ?? '', p1: savedCfg.p1 ?? mss.p1 ?? '', p2: savedCfg.p2 ?? mss.p2 ?? '',
    margin: savedCfg.margin ?? mss.margin ?? '', hazardRatio: savedCfg.hazardRatio ?? mss.hazardRatio ?? '', eventRate: savedCfg.eventRate ?? mss.eventRate ?? '',
    effectSize: savedCfg.effectSize ?? mss.effectSize ?? '', groups: savedCfg.groups ?? mss.groups ?? '2', predictors: savedCfg.predictors ?? mss.predictors ?? '1',
    alpha: savedCfg.alpha ?? mss.alpha ?? '0.05', power: savedCfg.power ?? mss.power ?? '80', ratio: savedCfg.ratio ?? mss.ratio ?? '1', dropout: savedCfg.dropout ?? mss.dropout ?? '10',
    availableN: savedCfg.availableN ?? mss.availableN ?? (project.dataset?.nRows ? String(project.dataset.nRows) : ''), source: savedCfg.source ?? mss.source ?? 'Not specified',
  }), [project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState<Record<string, any>>(initial);
  const [busy, setBusy] = useState(false);
  const result = project.sampleSize;
  const method = form.method;

  function set(key: string, value: any) {
    setForm((f) => ({ ...f, [key]: value }));
    onUpdate((p) => ({ ...p, methods: { ...p.methods, sampleSize: { ...(p.methods?.sampleSize || {}), [key]: value } } }));
  }

  async function calculate() {
    setBusy(true);
    try {
      const config: any = { ...form, retrospective: Boolean(form.retrospective) };
      if (config.retrospective && !config.availableN) config.availableN = project.dataset?.nRows || 0;
      const res = await apiJson<any>('/api/sample-size', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId: project.id, config }) });
      onUpdate((p) => ({
        ...p,
        sampleSize: { ...res.result, config, generatedAt: new Date().toISOString() },
        methods: { ...p.methods, sampleSize: { ...(p.methods?.sampleSize || {}), method: config.method, retrospective: Boolean(config.retrospective), outcomeName: config.outcomeName, alpha: config.alpha, power: config.power, dropout: config.dropout, availableN: config.availableN, sd: config.sd, source: config.source, performed: config.retrospective ? 'No' : 'Yes' } },
      }));
      toast('Calculation complete. Regenerate Patients and Methods to insert the updated statement.', 'success');
    } catch (err: any) { toast(err?.message || 'Sample size calculation failed.', 'error'); } finally { setBusy(false); }
  }

  async function copyStatement() {
    if (!result?.statement) return;
    const ok = await copyToClipboard(result.statement);
    toast(ok ? 'Sample size statement copied.' : 'Clipboard access was blocked.', ok ? 'success' : 'warning');
  }

  const numField = (key: string, label: string, hint?: string, step = 'any', placeholder?: string) => (
    <Field label={label} hint={hint}><input type="number" step={step} className="input" value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} /></Field>
  );

  return (
    <div className="calc-card">
      <div className="calc-head">
        <div className="calc-icon"><Icon name="Calculator" size={18} /></div>
        <div><h4>Sample size and precision calculator</h4><p>Validated formulas; the statement is stored and inserted into Methods.</p></div>
      </div>
      <label className="switch-row">
        <input type="checkbox" checked={Boolean(form.retrospective)} onChange={(e) => { set('retrospective', e.target.checked); if (e.target.checked) { setForm((f) => ({ ...f, retrospective: true, power: f.power || '80', alpha: f.alpha || '0.05' })); } }} />
        <span className="switch-ui" />
        <span><strong>Retrospective study without an a priori calculation</strong><em>Report this transparently and run a detectable-effect analysis instead.</em></span>
      </label>

      {form.retrospective ? (
        <>
          <div className="grid-2">
            {numField('availableN', 'Patients available for analysis', 'Use the final analyzed sample, not the screened sample.', '1', String(project.dataset?.nRows || ''))}
            {numField('sd', 'Standard deviation of the outcome', 'Required for the detectable mean difference.', 'any', 'e.g., 12.5')}
          </div>
          <Field label="Primary outcome name"><input className="input" value={form.outcomeName} onChange={(e) => set('outcomeName', e.target.value)} placeholder="e.g., IKDC Subjective Knee Score" /></Field>
          <div className="grid-3">
            {numField('alpha', 'Two-sided alpha', 'Default 0.05.', '0.01')}
            {numField('power', 'Power (%)', 'Default 80%.', '1')}
            {numField('ratio', 'Allocation ratio', 'Group 2 / group 1 for the detectable effect.', '0.1')}
          </div>
        </>
      ) : (
        <>
          <div className="grid-2">
            <Field label="Calculation method">
              <select className="input" value={method} onChange={(e) => set('method', e.target.value)}>
                {['Means', 'Proportions and survival', 'Noninferiority / equivalence', 'Correlation and regression'].map((g) => (
                  <optgroup key={g} label={g}>{METHODS.filter((m) => m.group === g).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</optgroup>
                ))}
              </select>
            </Field>
            <Field label="Primary outcome name"><input className="input" value={form.outcomeName} onChange={(e) => set('outcomeName', e.target.value)} placeholder="e.g., IKDC score at 12 months" /></Field>
          </div>
          {['independent_means', 'paired_means', 'noninferiority_means', 'equivalence_means'].includes(method) ? (
            <div className="grid-2">
              {numField('meanDiff', method === 'paired_means' ? 'Expected mean change' : method === 'noninferiority_means' ? 'Expected mean difference (optional)' : 'Expected mean difference', method === 'paired_means' ? 'Within-patient change.' : 'Absolute difference between groups.', 'any', 'e.g., 8')}
              {numField('sd', 'Standard deviation', 'Common SD of the outcome (or of paired changes).', 'any', 'e.g., 12')}
            </div>
          ) : null}
          {method === 'proportions' || method === 'noninferiority_proportions' ? (
            <div className="grid-2">
              {numField('p1', 'Event proportion, group 1 (0–1)', 'Enter a proportion, not a percentage. Example: 0.20.', '0.01', 'e.g., 0.20')}
              {numField('p2', 'Event proportion, group 2 (0–1)', 'Example: 0.10.', '0.01', 'e.g., 0.10')}
            </div>
          ) : null}
          {['noninferiority_means', 'equivalence_means', 'noninferiority_proportions'].includes(method) ? (
            <Field label="Noninferiority or equivalence margin" hint={method.includes('proportions') ? 'Proportion scale (0–1), e.g., 0.05 for 5 percentage points.' : 'Same units as the outcome.'}>
              <input type="number" step="any" className="input" value={form.margin} onChange={(e) => set('margin', e.target.value)} placeholder="e.g., 5" />
            </Field>
          ) : null}
          {method === 'correlation' ? <Field label="Expected correlation coefficient" hint="Absolute value between 0 and 1."><input type="number" step="0.01" className="input" value={form.correlation} onChange={(e) => set('correlation', e.target.value)} placeholder="e.g., 0.30" /></Field> : null}
          {method === 'survival' ? (
            <div className="grid-2">
              {numField('hazardRatio', 'Expected hazard ratio', 'Not equal to 1.', '0.01', 'e.g., 0.60')}
              {numField('eventRate', 'Overall event probability (0–1)', 'Proportion of patients expected to have the event.', '0.01', 'e.g., 0.25')}
            </div>
          ) : null}
          {method === 'multiple_means' ? (
            <div className="grid-2">
              {numField('effectSize', 'Effect size (Cohen f)', 'Small 0.10, medium 0.25, large 0.40.', '0.01', 'e.g., 0.25')}
              {numField('groups', 'Number of groups', 'At least 2.', '1')}
            </div>
          ) : null}
          {method === 'regression' ? (
            <div className="grid-2">
              {numField('effectSize', 'Effect size (Cohen f²)', 'Small 0.02, medium 0.15, large 0.35.', '0.01', 'e.g., 0.15')}
              {numField('predictors', 'Number of predictors', 'Including the primary exposure and confounders.', '1')}
            </div>
          ) : null}
          <div className="grid-3">
            {numField('alpha', 'Two-sided alpha', 'Default 0.05.', '0.01')}
            {numField('power', 'Power (%)', 'Default 80%.', '1')}
            {numField('ratio', 'Allocation ratio', 'Group 2 / group 1.', '0.1')}
            {numField('dropout', 'Expected dropout (%)', 'Inflates the sample size.', '1')}
          </div>
        </>
      )}
      <Field label="Source of assumptions" hint="Required for honest reporting: cite the study or pilot data that support each assumed value.">
        <input className="input" value={form.source} onChange={(e) => set('source', e.target.value)} placeholder="e.g., Published MCID and SD from Smith et al. 2022; alpha and power conventional" />
      </Field>
      <div className="calc-actions">
        <Btn variant="primary" icon="Calculator" loading={busy} onClick={calculate}>{form.retrospective ? 'Run detectable-effect analysis' : 'Calculate sample size'}</Btn>
        <span className="muted tiny">No assumption is inserted automatically. The result is a planning estimate, not a guarantee.</span>
      </div>

      {result?.statement ? (
        <div className="calc-result">
          <div className="calc-result-head"><strong><Icon name="CheckCircle2" size={16} /> Publication-ready statement</strong><Badge tone="teal">{form.retrospective ? 'Precision analysis' : 'A priori calculation'}</Badge></div>
          <div className="result-metrics">
            {Array.isArray(result.nPerGroup) ? <div><span>Per group</span><strong>{result.nPerGroup.join(' / ')}</strong></div> : <div><span>Required</span><strong>{result.nPerGroup ?? '—'}</strong></div>}
            <div><span>Total</span><strong>{result.nTotal ?? '—'}</strong></div>
            {result.events ? <div><span>Events</span><strong>{result.events}</strong></div> : null}
            {result.mdes ? <div><span>Detectable difference</span><strong>{Number(result.mdes).toFixed(1)}</strong></div> : null}
            {result.effectSize ? <div><span>Standardized effect</span><strong>{Number(result.effectSize).toFixed(2)}</strong></div> : null}
          </div>
          <p className="calc-statement">{result.statement}</p>
          <div className="soft-row"><Btn size="xs" variant="ghost" icon="Copy" onClick={copyStatement}>Copy statement</Btn><span className="muted tiny">Regenerate Patients and Methods to insert it. Report the software actually used.</span></div>
        </div>
      ) : null}
    </div>
  );
}
