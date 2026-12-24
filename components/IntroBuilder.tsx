'use client';

import React from 'react';
import type { Project } from '@/lib/types';
import { WORD_TARGETS } from '@/lib/constants';
import { getAt, setAt } from '@/lib/client';
import { Badge, Btn, Field, Icon, PageTitle } from './ui';
import EditorSection from './EditorSection';

function InputBox({ n, title, question, hint, value, onChange, placeholder, rows = 4 }: { n: number; title: string; question: string; hint?: string; value: string; onChange: (v: string) => void; placeholder: string; rows?: number }) {
  return (
    <div className="input-box">
      <div className="input-box-head"><span className="step-dot">{String(n).padStart(2, '0')}</span><div><h4>{title}</h4><p>{question}</p></div></div>
      {hint ? <div className="box-tip"><Icon name="Lightbulb" size={13} />{hint}</div> : null}
      <textarea className="input textarea" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

export default function IntroBuilder({ project, onUpdate, toast, onNavigate }: { project: Project; onUpdate: (updater: (p: Project) => Project) => void; toast: (m: string, k?: any) => void; onNavigate: (key: string) => void }) {
  const i = project.intro;
  const set = (key: string, value: any) => onUpdate((p) => ({ ...p, intro: setAt(p.intro, key, value) }));
  const refs = project.references || [];
  const target = i.length === 'custom' ? Number(i.customWords) || 0 : WORD_TARGETS[i.length]?.[1] || 500;

  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 2 · Introduction builder</div>
        <h2>Give short ideas. We build the funnel.</h2>
        <p>Each box maps to one paragraph. Write bullet points, clinical facts, or a short phrase. The composer expands them without adding facts you did not provide.</p>
      </div>

      <InputBox n={1} title="The clinical problem" question="What is the problem, why does it matter, and what difficulties do surgeons and patients face?" value={i.clinicalProblem || ''} onChange={(v) => set('clinicalProblem', v)} rows={4}
        placeholder={'- ACL rupture causes instability and limits sport\n- Young, active patients are commonly affected\n- Surgeons must balance stability, biology, and return to sport'} />
      <InputBox n={2} title="Existing solutions" question="What treatments exist? What are their advantages, limitations, and controversies?" value={i.existingSolutions || ''} onChange={(v) => set('existingSolutions', v)} rows={4}
        placeholder={'- Arthroscopic ACL reconstruction restores stability\n- Remnant preservation is proposed to improve biology\n- Evidence for remnant preservation is inconsistent'} />
      <InputBox n={3} title="Knowledge gap" question="What remains unknown? Which questions have previous studies not answered?" value={i.knowledgeGap || ''} onChange={(v) => set('knowledgeGap', v)} rows={3}
        placeholder={'- Few comparative studies report MCID achievement\n- Relationship between remnant preservation and failure is unclear'} />
      <InputBox n={4} title="Proposed solution" question="What intervention or comparison does this study examine, and what is the rationale?" value={i.proposedSolution || ''} onChange={(v) => set('proposedSolution', v)} rows={3}
        placeholder={'- Compare remnant-preserving with standard ACL reconstruction\n- Focus on change in IKDC at 12 months\n- Remnant preservation may support graft biology (hypothesis)'} />
      <InputBox n={5} title="Aim of the study" question="Primary objective" hint="Start with a verb, for example: compare, evaluate, determine." value={i.objectives || ''} onChange={(v) => set('objectives', v)} rows={2}
        placeholder={'compare the change in IKDC at 12 months between groups'} />
      <Field label="Secondary objectives" optional>
        <textarea className="input textarea" rows={2} value={i.secondaryObjectives || ''} onChange={(e) => set('secondaryObjectives', e.target.value)} placeholder="compare KOOS, complications, reoperation, and graft failure" />
      </Field>
      <InputBox n={6} title="Hypothesis" question="Primary hypothesis" value={i.hypothesis || ''} onChange={(v) => set('hypothesis', v)} rows={2}
        placeholder={'Remnant-preserving reconstruction will be associated with greater IKDC improvement than standard reconstruction.'} />
      <Field label="Secondary hypotheses" optional>
        <textarea className="input textarea" rows={2} value={i.secondaryHypotheses || ''} onChange={(e) => set('secondaryHypotheses', e.target.value)} placeholder="One hypothesis per line." />
      </Field>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">07</span><div><h4>References for this section</h4><p>Select the references that support the Introduction. Numbers shown are the citation numbers used in the text.</p></div></div>
        {refs.length ? (
          <div className="ref-pick-list">
            {refs.map((r, idx) => {
              const checked = (i.assignedRefs || []).includes(r.id);
              return (
                <label key={r.id} className={`ref-pick ${checked ? 'checked' : ''}`}>
                  <input type="checkbox" checked={checked} onChange={(e) => set('assignedRefs', e.target.checked ? [...(i.assignedRefs || []), r.id] : (i.assignedRefs || []).filter((x) => x !== r.id))} />
                  <span className="ref-pick-num">[{idx + 1}]</span>
                  <span className="ref-pick-text"><strong>{r.authors?.split(',')[0] || 'Author'}{r.authors?.includes(',') ? ' et al.' : ''}</strong> {r.title} <em>{r.journal} {r.year}</em></span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="hint-box"><Icon name="Library" size={16} /><div>No references yet. <button type="button" className="link-btn" onClick={() => onNavigate('references')}>Open References</button> to add them by DOI, PMID, PDF, RIS, or BibTeX.</div></div>
        )}
        <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>Citations are inserted only after statements they are assigned to. The composer will not invent references. If only metadata is available, verify claims against the article before submission.</div></div>
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">Aa</span><div><h4>Length and language</h4><p>Choose a target length. The composer will not pad the text to reach a word count.</p></div></div>
        <div className="length-options">
          {(['concise', 'standard', 'extended', 'custom'] as const).map((len) => (
            <button type="button" key={len} className={`length-option ${i.length === len ? 'active' : ''}`} onClick={() => set('length', len)}>
              <strong>{len === 'concise' ? 'Concise' : len === 'standard' ? 'Standard' : len === 'extended' ? 'Extended' : 'Custom'}</strong>
              <span>{len === 'concise' ? '200–300 words' : len === 'standard' ? '350–500 words' : len === 'extended' ? '500–800 words' : 'Your target'}</span>
            </button>
          ))}
        </div>
        {i.length === 'custom' ? (
          <Field label="Custom word limit"><input type="number" min={100} max={1500} className="input" value={i.customWords || ''} onChange={(e) => set('customWords', e.target.value)} placeholder="e.g., 420" /></Field>
        ) : null}
        <div className="soft-row"><span><Icon name="Pencil" size={14} /> Target: up to {target} words</span><Badge tone="navy">{project.study.language || 'American English'}</Badge></div>
      </div>

      <Field label="Additional notes for the writer" optional hint="Optional instructions about emphasis, terminology, or points to avoid.">
        <textarea className="input textarea" rows={2} value={i.notes || ''} onChange={(e) => set('notes', e.target.value)} placeholder="e.g., Use 'remnant-preserving' consistently. Do not claim a biological mechanism as established." />
      </Field>
    </div>
  );

  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 2" title="Introduction Builder" icon="BookOpenText" sub="A four-paragraph funnel: clinical problem → existing solutions → knowledge gap → rationale → aim and hypothesis." />
      <EditorSection project={project} section="introduction" onUpdate={onUpdate} toast={toast} left={left} options={{ length: i.length, wordTarget: target }} />
    </div>
  );
}
