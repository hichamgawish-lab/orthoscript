'use client';

import React from 'react';
import type { Project, StudyInfo } from '@/lib/types';
import { JOURNALS, JOURNAL_NOTES, LEVELS_OF_EVIDENCE, REFERENCE_STYLES, STUDY_DESIGNS, SUBSPECIALTIES } from '@/lib/constants';
import { parseAuthors } from '@/lib/defaults';
import { PageTitle, Field, Icon, Badge } from './ui';

export default function StudyInfo({ project, onUpdate }: { project: Project; onUpdate: (updater: (p: Project) => Project) => void }) {
  const s = project.study;
  const set = (key: keyof StudyInfo, value: string) => onUpdate((p) => ({ ...p, study: { ...p.study, [key]: value } }));
  const authors = parseAuthors(s.authors || '');
  const journalNote = JOURNAL_NOTES[s.journal || ''];
  const checklist = [
    { label: 'Study title', ok: Boolean(s.title?.trim()), hint: 'Working title for the manuscript' },
    { label: 'Subspecialty and pathology', ok: Boolean(s.subspecialty && s.pathology), hint: 'Used for keywords and framing' },
    { label: 'Intervention and study design', ok: Boolean(s.intervention && s.design), hint: 'Controls the Methods questions' },
    { label: 'Primary question and outcome', ok: Boolean(s.question && s.primaryOutcome), hint: 'Anchors the Introduction and Results' },
    { label: 'Target journal', ok: Boolean(s.journal && !s.journal.startsWith('Other')), hint: 'Sets defaults, not verified rules' },
    { label: 'Level of evidence', ok: Boolean(s.loe), hint: 'Required in the abstract and Methods' },
    { label: 'Authors and corresponding author', ok: Boolean(s.authors && s.correspondingAuthor), hint: 'Used on the title page' },
    { label: 'Declarations', ok: Boolean(s.funding && s.conflicts && s.dataAvailability), hint: 'Funding, conflicts, and data availability' },
  ];
  const ready = checklist.filter((c) => c.ok).length;

  return (
    <div className="page-scroll">
      <PageTitle eyebrow="Module 1 · Project foundation" title="Study Information" icon="ClipboardList"
        sub="These details feed every manuscript section, the statistical plan, and the exports. Edit them at any time; changes are saved automatically." />

      <div className="info-layout">
        <div className="info-main">
          <div className="form-card">
            <div className="card-heading"><span className="step-dot">01</span><div><h3>Manuscript identity</h3><p>What is the study about, and where will it be submitted?</p></div></div>
            <Field label="Preliminary study title" hint="Use a descriptive title without overstating the findings. You can choose a final title in Abstract and Keywords.">
              <textarea className="input textarea" rows={2} value={s.title || ''} onChange={(e) => set('title', e.target.value)} placeholder="Example: Remnant-preserving versus standard arthroscopic ACL reconstruction: a retrospective comparative cohort study" />
            </Field>
            <div className="grid-2">
              <Field label="Orthopedic subspecialty">
                <select className="input" value={s.subspecialty || ''} onChange={(e) => set('subspecialty', e.target.value)}>
                  <option value="">Select subspecialty…</option>
                  {SUBSPECIALTIES.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Field>
              <Field label="Disease or pathology">
                <input className="input" value={s.pathology || ''} onChange={(e) => set('pathology', e.target.value)} placeholder="e.g., Anterior cruciate ligament rupture" />
              </Field>
            </div>
            <div className="grid-2">
              <Field label="Intervention or surgical procedure">
                <input className="input" value={s.intervention || ''} onChange={(e) => set('intervention', e.target.value)} placeholder="e.g., Remnant-preserving arthroscopic ACL reconstruction" />
              </Field>
              <Field label="Study design">
                <select className="input" value={s.design || ''} onChange={(e) => {
                  const design = e.target.value;
                  onUpdate((p) => ({ ...p, study: { ...p.study, design }, methods: { ...p.methods, general: { ...(p.methods?.general || {}), studyDesign: design } } }));
                }}>
                  <option value="">Select study design…</option>
                  {STUDY_DESIGNS.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid-3">
              <Field label="Level of evidence">
                <select className="input" value={s.loe || ''} onChange={(e) => set('loe', e.target.value)}>
                  <option value="">Select level…</option>
                  {LEVELS_OF_EVIDENCE.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Field>
              <Field label="Target journal">
                <select className="input" value={s.journal || ''} onChange={(e) => {
                  const journal = e.target.value;
                  const note = JOURNAL_NOTES[journal];
                  onUpdate((p) => ({ ...p, study: { ...p.study, journal, referenceStyle: note?.refStyle || p.study.referenceStyle } }));
                }}>
                  <option value="">Select target journal…</option>
                  {JOURNALS.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Field>
              <Field label="Preferred English">
                <select className="input" value={s.language || 'American English'} onChange={(e) => set('language', e.target.value)}>
                  <option>American English</option>
                  <option>British English</option>
                </select>
              </Field>
            </div>
            {journalNote ? (
              <div className="hint-box"><Icon name="Info" size={16} /><div><strong>{s.journal}</strong> — {journalNote.note} The workstation applies this default (abstract up to {journalNote.abstractWords} words; {journalNote.keywords} keywords; reference style {journalNote.refStyle.toUpperCase()}), but it does not claim to reproduce the journal’s current author instructions. Verify them on the journal website.</div></div>
            ) : null}
            <div className="grid-2">
              <Field label="Preferred reference style">
                <select className="input" value={s.referenceStyle || 'vancouver'} onChange={(e) => set('referenceStyle', e.target.value)}>
                  {REFERENCE_STYLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </Field>
              <Field label="Registration or study identifier" optional hint="Do not invent a registration number.">
                <input className="input" value={s.registration || ''} onChange={(e) => set('registration', e.target.value)} placeholder="e.g., ClinicalTrials.gov NCT… or Not applicable" />
              </Field>
            </div>
          </div>

          <div className="form-card">
            <div className="card-heading"><span className="step-dot">02</span><div><h3>Research question and outcomes</h3><p>Write one clear primary question. Secondary outcomes can be a short list.</p></div></div>
            <Field label="Primary research question" hint="A good question names the population, comparison, outcome, and timing.">
              <textarea className="input textarea" rows={3} value={s.question || ''} onChange={(e) => set('question', e.target.value)} placeholder="In patients undergoing ACL reconstruction, is remnant preservation associated with a different change in IKDC score at 12 months compared with standard reconstruction?" />
            </Field>
            <div className="grid-2">
              <Field label="Primary outcome" hint="One outcome, one time point, one estimand where possible.">
                <textarea className="input textarea" rows={2} value={s.primaryOutcome || ''} onChange={(e) => set('primaryOutcome', e.target.value)} placeholder="e.g., Change in IKDC Subjective Knee Score from baseline to 12 months" />
              </Field>
              <Field label="Secondary outcomes" hint="Separate with commas or new lines.">
                <textarea className="input textarea" rows={2} value={s.secondaryOutcomes || ''} onChange={(e) => set('secondaryOutcomes', e.target.value)} placeholder="e.g., KOOS, Lysholm, ACL-RSI, complications, reoperation, graft failure" />
              </Field>
            </div>
          </div>

          <div className="form-card">
            <div className="card-heading"><span className="step-dot">03</span><div><h3>Authors and affiliations</h3><p>Enter one author per line: <code>Given Family, degrees | Affiliation | email</code>.</p></div></div>
            <Field label="Authors and affiliations" hint="Do not add people who have not agreed to authorship. The corresponding author must be one of the listed authors.">
              <textarea className="input textarea mono-ish" rows={5} value={s.authors || ''} onChange={(e) => set('authors', e.target.value)} placeholder={'A. Researcher, MD | Department of Orthopaedic Surgery, University Medical Center | a.researcher@example.org\nB. Collaborator, MD, PhD | Department of Orthopaedic Surgery, University Medical Center | b.collaborator@example.org'} />
            </Field>
            {authors.length ? (
              <div className="author-preview">
                {authors.map((a, i) => (
                  <div key={i} className="author-chip"><span className="author-num">{i + 1}</span><div><strong>{a.name || 'Name not entered'}</strong><span>{a.affiliation || 'Affiliation not entered'}</span></div></div>
                ))}
              </div>
            ) : null}
            <Field label="Corresponding author" hint="Include name, postal address, and email. The blinded manuscript omits this information.">
              <textarea className="input textarea" rows={2} value={s.correspondingAuthor || ''} onChange={(e) => set('correspondingAuthor', e.target.value)} placeholder="Name, Department, Institution, full postal address. Email: …" />
            </Field>
          </div>

          <div className="form-card">
            <div className="card-heading"><span className="step-dot">04</span><div><h3>Declarations</h3><p>Used in the back matter and submission package. Leave fields as placeholders if they are not yet confirmed.</p></div></div>
            <div className="grid-2">
              <Field label="Funding">
                <textarea className="input textarea" rows={2} value={s.funding || ''} onChange={(e) => set('funding', e.target.value)} placeholder="Funder, grant number, and role of the funder — or 'None'." />
              </Field>
              <Field label="Conflict of interest">
                <textarea className="input textarea" rows={2} value={s.conflicts || ''} onChange={(e) => set('conflicts', e.target.value)} placeholder="e.g., The authors declare no conflicts of interest." />
              </Field>
            </div>
            <div className="grid-2">
              <Field label="Data availability">
                <textarea className="input textarea" rows={2} value={s.dataAvailability || ''} onChange={(e) => set('dataAvailability', e.target.value)} placeholder="Where and how the de-identified data can be obtained, or why they cannot be shared." />
              </Field>
              <Field label="Acknowledgments" optional>
                <textarea className="input textarea" rows={2} value={s.acknowledgments || ''} onChange={(e) => set('acknowledgments', e.target.value)} placeholder="People who contributed but do not meet authorship criteria, with permission." />
              </Field>
            </div>
            <Field label="AI-assisted writing disclosure" hint="Follow the target journal’s policy. Describe the tool’s role and state that the authors take responsibility for the content.">
              <textarea className="input textarea" rows={2} value={s.aiDisclosure || ''} onChange={(e) => set('aiDisclosure', e.target.value)} placeholder="e.g., An AI writing assistant was used to improve language. The authors reviewed and edited all content and take full responsibility for the manuscript." />
            </Field>
          </div>
        </div>

        <aside className="info-side">
          <div className="side-card sticky-card">
            <div className="side-card-head"><h3>Project readiness</h3><Badge tone={ready === checklist.length ? 'green' : 'gold'}>{ready}/{checklist.length}</Badge></div>
            <div className="readiness-list">
              {checklist.map((c) => (
                <div key={c.label} className={`readiness-item ${c.ok ? 'ok' : ''}`}>
                  <Icon name={c.ok ? 'CheckCircle2' : 'Circle'} size={16} />
                  <div><strong>{c.label}</strong><span>{c.hint}</span></div>
                </div>
              ))}
            </div>
            <div className="side-note"><Icon name="Info" size={15} /><span>Study Information is shared by every section. If you change the design or primary outcome after approving sections, review those sections before export.</span></div>
          </div>
        </aside>
      </div>
    </div>
  );
}
