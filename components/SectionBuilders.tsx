'use client';

import React, { useEffect, useState } from 'react';
import type { Project } from '@/lib/types';
import { CORE_APPROVAL_KEYS, SECTION_LABELS } from '@/lib/constants';
import { getPrimaryFinding, fmtP, generateTitles } from '@/lib/composer';
import { suggestCandidates } from '@/lib/strengths';
import { Badge, Btn, Field, Icon, PageTitle } from './ui';
import EditorSection from './EditorSection';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;

// ---------------------------------------------------------------------------
// Strengths and limitations
// ---------------------------------------------------------------------------
export function StrengthsBuilder({ project, onUpdate, toast, onGoToSection }: { project: Project; onUpdate: Upd; toast: ToastFn; onGoToSection: (k: string) => void }) {
  const candidates = project.strengths?.candidates || [];
  const [customText, setCustomText] = useState('');
  const [customKind, setCustomKind] = useState<'s' | 'l'>('l');

  useEffect(() => {
    if (!project.strengths?.candidates?.length) {
      const suggested = suggestCandidates(project, []);
      onUpdate((p) => ({ ...p, strengths: { candidates: suggested.map((c) => ({ ...c, selected: false })) } }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  function setCandidates(next: any[]) { onUpdate((p) => ({ ...p, strengths: { ...p.strengths, candidates: next } })); }
  function patch(id: string, field: string, value: any) { setCandidates(candidates.map((c) => (c.id === id ? { ...c, [field]: value } : c))); }
  function remove(id: string) { setCandidates(candidates.filter((c) => c.id !== id)); }
  function refresh() {
    const merged = suggestCandidates(project, candidates).map((c) => ({ ...c, selected: false }));
    setCandidates(merged);
    toast('Suggestions refreshed from the current study design, dataset, and methods. Researcher-added items were kept.', 'info');
  }
  function addCustom() {
    if (!customText.trim()) { toast('Write the item before adding it.', 'info'); return; }
    setCandidates([...candidates, { id: `${customKind}_custom_${Date.now()}`, text: customText.trim(), selected: true, explanation: '', custom: true }]);
    setCustomText('');
  }
  const strengths = candidates.filter((c) => c.id.startsWith('s_'));
  const limits = candidates.filter((c) => c.id.startsWith('l_'));
  const selected = candidates.filter((c) => c.selected).length;

  const renderGroup = (title: string, sub: string, list: any[], tone: string) => (
    <div className="candidate-group">
      <div className="candidate-group-head"><h4><span className={`dot dot-${tone}`} />{title}</h4><Badge tone={tone === 'teal' ? 'teal' : 'gold'}>{list.filter((c) => c.selected).length} selected</Badge></div>
      <p className="group-sub">{sub}</p>
      {list.length ? list.map((c) => (
        <div key={c.id} className={`candidate-card ${c.selected ? 'selected' : ''}`}>
          <div className="candidate-top">
            <label className="check-wrap"><input type="checkbox" checked={c.selected} onChange={(e) => patch(c.id, 'selected', e.target.checked)} /><span /></label>
            <textarea className="input candidate-text" rows={1} value={c.text} onChange={(e) => patch(c.id, 'text', e.target.value)} aria-label="Candidate text" />
            <button type="button" className="icon-btn danger" onClick={() => remove(c.id)} title="Remove item" aria-label="Remove item"><Icon name="Trash2" size={15} /></button>
          </div>
          <textarea className="input textarea candidate-explain" rows={2} value={c.explanation || ''} onChange={(e) => patch(c.id, 'explanation', e.target.value)}
            placeholder={c.id.startsWith('l_') ? 'How may this limitation affect interpretation? (required for a useful explanation)' : 'Optional context on why this is a strength.'} />
        </div>
      )) : <div className="empty-mini">No items in this group. Add one below or refresh suggestions.</div>}
    </div>
  );

  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 9 · Critical appraisal</div>
        <h2>Select what genuinely applies.</h2>
        <p>Suggestions come from the study design, dataset, methods, and analysis. Tick only items that are true for this study. Edit the wording or add your own.</p>
      </div>
      <div className="soft-row"><span><Icon name="SlidersHorizontal" size={14} /> {candidates.length} candidates · {selected} selected</span><Btn size="xs" variant="ghost" icon="RefreshCw" onClick={refresh}>Refresh suggestions</Btn></div>
      {renderGroup('Strengths', 'Study features that support validity or interpretation.', strengths, 'teal')}
      {renderGroup('Limitations', 'Features that may bias results or limit interpretation. Each needs an explanation.', limits, 'gold')}
      <div className="add-candidate">
        <Field label="Add your own item">
          <div className="inline-add">
            <select className="input slim-select" value={customKind} onChange={(e) => setCustomKind(e.target.value as 's' | 'l')} aria-label="Item type">
              <option value="s">Strength</option><option value="l">Limitation</option>
            </select>
            <input className="input" value={customText} onChange={(e) => setCustomText(e.target.value)} placeholder="e.g., Consecutive enrollment of eligible patients" onKeyDown={(e) => { if (e.key === 'Enter') addCustom(); }} />
            <Btn size="sm" variant="secondary" icon="Plus" onClick={addCustom}>Add</Btn>
          </div>
        </Field>
      </div>
      {!project.analysis ? <div className="hint-box subtle"><Icon name="Info" size={16} /><div>Statistical suggestions improve after the analysis is run. <button type="button" className="link-btn" onClick={() => onGoToSection('stats')}>Open Statistical Analysis</button>.</div></div> : null}
    </div>
  );

  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 9" title="Strengths and Limitations" icon="Scale" sub="Only selected items are written. Generic statements and exaggerated claims do not belong in a rigorous limitations paragraph." />
      <EditorSection project={project} section="strengths" onUpdate={onUpdate} toast={toast} left={left} generateLabel="Generate Strengths and Limitations"
        generateDisabled={!selected} generateHint={selected ? 'The writer uses the selected items and their explanations. Limitations are linked to their possible effect on interpretation.' : 'Select at least one strength or limitation before generating.'} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Conclusion
// ---------------------------------------------------------------------------
export function ConclusionBuilder({ project, onUpdate, toast, onGoToSection }: { project: Project; onUpdate: Upd; toast: ToastFn; onGoToSection: (k: string) => void }) {
  const c = project.conclusion;
  const f = getPrimaryFinding(project);
  const set = (key: string, value: any) => onUpdate((p) => ({ ...p, conclusion: { ...p.conclusion, [key]: value } }));
  const options = [
    { value: 'one' as const, title: 'One sentence', desc: 'The direct answer to the primary question.' },
    { value: 'standard' as const, title: 'Standard journal conclusion', desc: 'Answer, key estimate, and a brief clinical qualification.' },
    { value: 'extended' as const, title: 'Extended clinical conclusion', desc: 'Adds limitations and a cautious research implication.' },
  ];
  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 10 · Conclusion builder</div>
        <h2>Answer the question. Add nothing new.</h2>
        <p>The conclusion is built from the study aim, design, primary outcome, and the current statistical output. It does not introduce new data or literature.</p>
      </div>
      {f ? (
        <div className="finding-card">
          <div className="finding-head"><span className="step-dot">Σ</span><div><h4>Primary finding in the current analysis</h4><p>{f.label} · n={f.n ?? '—'}</p></div></div>
          <div className="finding-grid">
            <div><span>Preoperative</span><strong>{f.preMean?.toFixed(1) ?? '—'}</strong></div>
            <div><span>Follow-up</span><strong>{f.postMean?.toFixed(1) ?? '—'}</strong></div>
            <div><span>Mean change</span><strong>{f.change?.toFixed(1) ?? '—'}</strong></div>
            <div><span>Paired test</span><strong>{fmtP(f.pPaired)}</strong></div>
            {f.diff !== undefined ? <div><span>Between-group difference</span><strong>{f.diff.toFixed(1)}</strong></div> : null}
            {f.pBetween !== undefined ? <div><span>Between-group test</span><strong>{fmtP(f.pBetween)}</strong></div> : null}
          </div>
          {f.pBetween !== undefined && Number(f.pBetween) >= 0.05 ? <div className="finding-note"><Icon name="AlertTriangle" size={14} /> Nonsignificant: the conclusion must not claim equivalence or superiority.</div> : null}
          {f.pBetween !== undefined && Number(f.pBetween) < 0.05 ? <div className="finding-note"><Icon name="Info" size={14} /> Significant: describe the association and its uncertainty; do not imply causation from a nonrandomized design.</div> : null}
        </div>
      ) : (
        <div className="hint-box warning"><Icon name="AlertTriangle" size={16} /><div>No statistical analysis is stored yet. The conclusion stays locked until the analysis is run. <button type="button" className="link-btn" onClick={() => onGoToSection('stats')}>Open Statistical Analysis</button></div></div>
      )}
      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">Aa</span><div><h4>Length</h4><p>Choose how much qualification the conclusion needs.</p></div></div>
        <div className="length-options vertical">
          {options.map((o) => (
            <button type="button" key={o.value} className={`length-option wide ${c.length === o.value ? 'active' : ''}`} onClick={() => set('length', o.value)}>
              <strong>{o.title}</strong><span>{o.desc}</span>
            </button>
          ))}
        </div>
      </div>
      <Field label="Clinical relevance or qualification note" optional hint="One or two short sentences. Do not claim superiority without supporting evidence.">
        <textarea className="input textarea" rows={4} value={c.notes || ''} onChange={(e) => set('notes', e.target.value)} placeholder="e.g., These findings apply to patients similar to the study cohort and require confirmation in a prospective study with adequate power." />
      </Field>
      <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>The writer checks the direction and significance of the primary result before writing. It will not turn a nonsignificant result into evidence of equivalence.</div></div>
    </div>
  );
  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 10" title="Conclusion Builder" icon="Flag" sub="A concise answer to the research question, limited to what the design and results can support." />
      <EditorSection project={project} section="conclusion" onUpdate={onUpdate} toast={toast} left={left} options={{ length: c.length }} generateLabel="Generate conclusion"
        generateDisabled={!project.analysis} generateHint={!project.analysis ? 'Run the statistical analysis first.' : 'Generated from the study aim, primary outcome, and current statistical output.'} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Abstract and keywords
// ---------------------------------------------------------------------------
export function AbstractBuilder({ project, onUpdate, toast, onGoToSection }: { project: Project; onUpdate: Upd; toast: ToastFn; onGoToSection: (k: string) => void }) {
  const ab = project.abstract;
  const set = (key: string, value: any) => onUpdate((p) => ({ ...p, abstract: { ...p.abstract, [key]: value } }));
  const pending = CORE_APPROVAL_KEYS.filter((k) => !project.sections[k]?.approved);
  const locked = pending.length > 0;
  const [kwText, setKwText] = useState((ab.keywords || []).join(', '));
  const kwKey = (ab.keywords || []).join('|');
  useEffect(() => { setKwText((ab.keywords || []).join(', ')); }, [kwKey]);
  const titles = (ab.titles && ab.titles.length) ? ab.titles : generateTitles(project);
  const selectedTitle = Math.min(Math.max(0, ab.titleIndex || 0), Math.max(0, titles.length - 1));
  const kwCount = (ab.keywords || []).length;
  const formats = [
    { id: 'formatA', name: 'Format A', parts: 'Background · Purpose · Study Design · Methods · Results · Conclusion · Level of Evidence · Keywords' },
    { id: 'formatB', name: 'Format B', parts: 'Background · Objectives · Methods · Results · Conclusions' },
    { id: 'formatC', name: 'Format C', parts: 'Purpose · Methods · Results · Conclusion · Level of Evidence' },
    { id: 'unstructured', name: 'Unstructured', parts: 'One continuous abstract without headings' },
  ] as const;

  function applyTitle() {
    const title = titles[selectedTitle];
    if (!title) return;
    onUpdate((p) => ({ ...p, study: { ...p.study, title }, abstract: { ...p.abstract, titles, titleIndex: selectedTitle } }));
    toast('Selected title applied to Study Information and all exports.', 'success');
  }

  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 12 · Abstract and keywords</div>
        <h2>The last section, not the first.</h2>
        <p>The abstract opens only after every core section is approved. Every number is taken from the current manuscript and analysis.</p>
      </div>
      <div className={`lock-card ${locked ? 'locked' : 'ready'}`}>
        <div className="lock-card-head"><Icon name={locked ? 'Lock' : 'CheckCircle2'} size={18} /><strong>{locked ? 'Abstract locked' : 'All core sections approved'}</strong></div>
        <div className="approval-chips">
          {CORE_APPROVAL_KEYS.map((k) => (
            <button type="button" key={k} className={`approval-chip ${project.sections[k]?.approved ? 'ok' : ''}`} onClick={() => onGoToSection(k)} title={`Open ${SECTION_LABELS[k]}`}>
              <Icon name={project.sections[k]?.approved ? 'CheckCircle2' : 'Circle'} size={14} />{SECTION_LABELS[k]}
            </button>
          ))}
        </div>
        {locked ? <p>Pending: {pending.map((k) => SECTION_LABELS[k]).join(', ')}. Approve these sections to unlock generation.</p> : <p>You can still edit the abstract manually or use Shorten / Improve language. After editing, approve it again.</p>}
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">Aa</span><div><h4>Abstract format</h4><p>Choose the structure requested by the target journal or conference.</p></div></div>
        <div className="length-options vertical">
          {formats.map((f) => (
            <button type="button" key={f.id} className={`length-option wide ${ab.format === f.id ? 'active' : ''}`} onClick={() => set('format', f.id)}>
              <strong>{f.name}</strong><span>{f.parts}</span>
            </button>
          ))}
        </div>
        <div className="grid-2">
          <Field label="Maximum word count">
            <input type="number" min={80} max={600} className="input" value={ab.maxWords || ''} onChange={(e) => set('maxWords', e.target.value)} placeholder="300" />
          </Field>
          <Field label="Maximum character count" optional hint="Applied after the word limit.">
            <input type="number" min={300} max={5000} className="input" value={ab.maxCharacters || ''} onChange={(e) => set('maxCharacters', e.target.value)} placeholder="e.g., 2500" />
          </Field>
        </div>
        <div className="hint-box subtle"><Icon name="Info" size={16} /><div>Journal defaults are starting points only. Verify the current author instructions. The abstract word count includes headings and the keywords line.</div></div>
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">#</span><div><h4>Keywords</h4><p>Four to eight terms. Use verified MeSH terms where they fit; check each term in the MeSH Browser.</p></div></div>
        <textarea className="input textarea" rows={2} value={kwText} spellCheck={false}
          onChange={(e) => { setKwText(e.target.value); set('keywords', e.target.value.split(/[,\n]+/).map((x) => x.trim()).filter(Boolean).slice(0, 12)); }}
          placeholder="Anterior cruciate ligament reconstruction, Remnant preservation, Patient-reported outcome, IKDC" />
        <div className="soft-row">
          <Badge tone={kwCount >= 4 && kwCount <= 8 ? 'green' : 'gold'}>{kwCount} keyword{kwCount === 1 ? '' : 's'}</Badge>
          <a className="inline-link" href="https://meshb.nlm.nih.gov/search" target="_blank" rel="noreferrer">Open MeSH Browser <Icon name="ExternalLink" size={12} /></a>
        </div>
        <div className="keyword-chips">{kwText.split(/[,\n]+/).map((x) => x.trim()).filter(Boolean).map((k, i) => <span key={i} className="keyword-chip">{k}</span>)}</div>
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">T</span><div><h4>Potential manuscript titles</h4><p>Choose a concise, descriptive, or results-oriented title without overstating the findings.</p></div></div>
        {titles.length ? (
          <div className="title-options">
            {titles.map((t, i) => (
              <label key={i} className={`title-option ${selectedTitle === i ? 'active' : ''}`}>
                <input type="radio" name="manuscript-title" checked={selectedTitle === i} onChange={() => set('titleIndex', i)} />
                <span>{t}</span>
              </label>
            ))}
          </div>
        ) : <div className="empty-mini">Complete Study Information to generate title suggestions.</div>}
        <div className="soft-row"><Btn size="sm" variant="secondary" icon="Check" disabled={!titles.length} onClick={applyTitle}>Apply selected title</Btn><span className="muted tiny">Changes the study title in Study Information and exports.</span></div>
        <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>Results-oriented titles appear only when the current analysis supports the direction and statistical significance. Titles are not saved as separate manuscript sections.</div></div>
      </div>
    </div>
  );

  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 12" title="Abstract and Keywords" icon="FileText" sub="Structured, unstructured, conference, and technical-note formats with a strict word limit and automatic keywords and title suggestions." />
      <EditorSection project={project} section="abstract" onUpdate={onUpdate} toast={toast} left={left}
        options={{ format: ab.format, maxWords: ab.maxWords, maxCharacters: ab.maxCharacters, keywords: ab.keywords, targetJournal: project.study.journal }}
        generateLabel="Generate abstract" generateDisabled={locked}
        generateHint={locked ? `Approve all core sections to unlock generation. Pending: ${pending.map((k) => SECTION_LABELS[k]).join(', ')}.` : `Generated from the approved sections. Maximum ${ab.maxWords || 300} words${ab.maxCharacters ? ` and ${ab.maxCharacters} characters` : ''}.`} />
    </div>
  );
}
