'use client';

import React, { useMemo, useState } from 'react';
import type { Project } from '@/lib/types';
import { SCORE_LIBRARY, SCORE_REGIONS, MCID_NOTE, type ScoreDef } from '@/lib/scores';
import { getAt, setAt } from '@/lib/client';
import { uid } from '@/lib/defaults';
import { Badge, Btn, Collapse, Field, Icon, PageTitle } from './ui';
import EditorSection from './EditorSection';
import SampleSizeCalculator from './SampleSizeCalculator';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;

const STRUCTURES = [
  { value: 'single', title: 'Single-group study', desc: 'Preoperative–postoperative comparison, prospective or retrospective case series, single-arm cohort.', icon: 'Activity' },
  { value: 'comparative', title: 'Comparative study', desc: 'Two or more groups, randomized trial, comparative cohort, matched cohort, case–control, noninferiority.', icon: 'Scale' },
  { value: 'technique', title: 'Surgical technique article', desc: 'Technical note, novel technique, modification, or technique with illustrative cases.', icon: 'Stethoscope' },
  { value: 'other', title: 'Additional design', desc: 'Cross-sectional, diagnostic accuracy, reliability, cadaveric, biomechanical, systematic review, or meta-analysis.', icon: 'Microscope' },
];
const DESIGN_OPTIONS: Record<string, string[]> = {
  single: ['Preoperative versus postoperative comparison', 'Prospective case series', 'Prospective single-arm cohort study', 'Retrospective case series'],
  comparative: ['Two-group comparison', 'Three-group comparison', 'Multiple-group comparison', 'Randomized controlled trial', 'Prospective comparative cohort', 'Retrospective comparative cohort', 'Matched cohort study', 'Case-control study', 'Noninferiority or equivalence study'],
  technique: ['Technical note', 'Novel surgical technique', 'Modification of an existing technique', 'Surgical technique with illustrative cases'],
  other: ['Cross-sectional study', 'Diagnostic accuracy study', 'Reliability study', 'Cadaveric study', 'Biomechanical study', 'Systematic review', 'Meta-analysis'],
};

const ETHICS_IRB = ['', 'Yes — approved by an institutional review board or ethics committee', 'No — approval was not required', 'Waiver of consent approved'];
const CONSENT = ['', 'Written informed consent was obtained from all participants', 'Waiver of informed consent was approved', 'Not applicable — synthetic or fully anonymized data'];
const HELSINKI = ['', 'Yes — the study was conducted in accordance with the Declaration of Helsinki', 'No', 'Not applicable — synthetic or fully anonymized data'];
const SOFTWARE = ['', 'IBM SPSS Statistics', 'R', 'Stata', 'SAS', 'GraphPad Prism', 'Python', 'JASP', 'Jamovi', 'Other'];

export default function MethodsBuilder({ project, onUpdate, toast, onNavigate }: { project: Project; onUpdate: Upd; toast: ToastFn; onNavigate: (k: string) => void }) {
  const m = project.methods || {};
  const structure = m.structure || 'comparative';
  const designOption = m.designOption || '';
  const isTechnique = structure === 'technique' || /techni/i.test(designOption);
  const isComparative = structure === 'comparative';
  const isRetrospective = /retrospective|matched|case-control/i.test(`${designOption} ${project.study.design || ''}`);
  const isRandomized = /randomi/i.test(designOption);
  const [open, setOpen] = useState<Set<string>>(new Set(['design', 'general']));
  const [scoreQuery, setScoreQuery] = useState('');
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const set = (path: string, value: any) => onUpdate((p) => ({ ...p, methods: setAt(p.methods, path, value) }));
  const val = (path: string): any => getAt(m, path) ?? '';

  const input = (path: string, label: string, placeholder = '', hint?: string, type = 'text') => (
    <Field label={label} hint={hint}><input type={type} className="input" value={val(path)} onChange={(e) => set(path, e.target.value)} placeholder={placeholder} /></Field>
  );
  const area = (path: string, label: string, placeholder = '', rows = 2, hint?: string) => (
    <Field label={label} hint={hint}><textarea className="input textarea" rows={rows} value={val(path)} onChange={(e) => set(path, e.target.value)} placeholder={placeholder} /></Field>
  );
  const select = (path: string, label: string, options: string[], hint?: string) => (
    <Field label={label} hint={hint}><select className="input" value={val(path)} onChange={(e) => set(path, e.target.value)}>{options.map((o, i) => <option key={i} value={o}>{o || 'Select…'}</option>)}</select></Field>
  );

  function chooseStructure(v: string) {
    onUpdate((p) => {
      let next = setAt(p.methods, 'structure', v);
      if (v === 'comparative' && (!next.groups || next.groups.length < 2)) {
        next = setAt(next, 'groups', [
          { name: 'Group A', n: '', procedure: '', protocol: '', inclusion: '', exclusion: '', allocation: '', randomization: '', concealment: '', blinding: '', surgeonExperience: '', surgeons: '', rehab: '', followUp: '', concomitant: '', notes: '' },
          { name: 'Group B', n: '', procedure: '', protocol: '', inclusion: '', exclusion: '', allocation: '', randomization: '', concealment: '', blinding: '', surgeonExperience: '', surgeons: '', rehab: '', followUp: '', concomitant: '', notes: '' },
        ]);
      }
      return { ...p, methods: next };
    });
  }

  function chooseDesign(opt: string) {
    onUpdate((p) => {
      let next = setAt(p.methods, 'designOption', opt);
      next = setAt(next, 'general.studyDesign', opt);
      const s = { ...p.study, design: p.study.design || opt };
      return { ...p, study: s, methods: next };
    });
  }

  const groups: any[] = m.groups || [];
  function addGroup() {
    if (groups.length >= 6) { toast('A maximum of six groups is supported in this form.', 'info'); return; }
    const letter = String.fromCharCode(65 + groups.length);
    set('groups', [...groups, { name: `Group ${letter}`, n: '', procedure: '', protocol: '', inclusion: '', exclusion: '', allocation: '', randomization: '', concealment: '', blinding: '', surgeonExperience: '', surgeons: '', rehab: '', followUp: '', concomitant: '', notes: '' }]);
  }
  function removeGroup(idx: number) {
    if (groups.length <= 2) { toast('A comparative study needs at least two groups.', 'info'); return; }
    set('groups', groups.filter((_, i) => i !== idx));
  }

  // Score library
  const selectedScores: string[] = m.scores || [];
  const filteredScores = useMemo(() => {
    const q = scoreQuery.trim().toLowerCase();
    return SCORE_LIBRARY.filter((s) => !q || `${s.name} ${s.abbr} ${s.region}`.toLowerCase().includes(q));
  }, [scoreQuery]);
  function toggleScore(sc: ScoreDef) {
    const has = selectedScores.includes(sc.abbr);
    let addedRef = false;
    onUpdate((p) => {
      const scores = has ? selectedScores.filter((x) => x !== sc.abbr) : [...selectedScores, sc.abbr];
      let refs = p.references || [];
      if (!has && sc.reference && !refs.some((r) => (r.doi && r.doi.toLowerCase() === sc.reference!.doi.toLowerCase()) || r.title === sc.reference!.title)) {
        refs = [...refs, { id: uid('ref'), authors: sc.reference.authors, title: sc.reference.title, journal: sc.reference.journal, year: sc.reference.year, volume: sc.reference.volume, issue: sc.reference.issue, pages: sc.reference.pages, doi: sc.reference.doi, source: 'Bundled validation reference (Crossref metadata)', verified: true, fullTextAvailable: false, addedAt: new Date().toISOString() }];
        addedRef = true;
      }
      return { ...p, references: refs, methods: { ...p.methods, scores } };
    });
    if (!has) toast(addedRef ? `${sc.abbr} selected. Its validation reference was added to References (verify that it is the version you intend to cite).` : sc.reference ? `${sc.abbr} selected. Its bundled validation reference was already in References.` : `${sc.abbr} selected. No validation reference is bundled for this score; add and verify the original validation study.`, sc.reference ? 'success' : 'info');
  }

  const flow = m.selection || {};
  const flowSteps = [
    { label: 'Screened', value: flow.screened },
    { label: 'Eligible', value: flow.eligible },
    { label: 'Excluded', value: flow.excluded, sub: flow.exclusionReasons },
    { label: `Included${isRandomized ? ' and randomized' : ''}`, value: flow.included },
    { label: 'Underwent procedure / allocated', value: flow.operated || groups.map((g: any) => `${g.name || 'Group'}: ${g.n || '—'}`).join(' · ') },
    { label: 'Lost to follow-up', value: flow.lost, sub: flow.lossReasons },
    { label: 'Final analysis', value: flow.analyzed },
  ];

  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 3 · Patients and Methods builder</div>
        <h2>Choose the design. The questions change with it.</h2>
        <p>Only relevant steps appear. Open a step, fill in what you know, and leave uncertain fields blank. Blank fields become flags, not invented facts.</p>
      </div>

      <Collapse title={<><span className="step-dot">1</span>Study design</>} subtitle="Select one structure and the specific design." open={open.has('design')} onToggle={() => toggle('design')}>
        <div className="structure-grid">
          {STRUCTURES.map((s) => (
            <button type="button" key={s.value} className={`structure-card ${structure === s.value ? 'active' : ''}`} onClick={() => chooseStructure(s.value)}>
              <span className="structure-icon"><Icon name={s.icon} size={19} /></span>
              <span className="structure-text"><strong>{s.title}</strong><em>{s.desc}</em></span>
              <span className="radio-dot" />
            </button>
          ))}
        </div>
        <div className="field">
          <span className="field-label">Specific design option</span>
          <div className="chip-options">
            {(DESIGN_OPTIONS[structure] || []).map((opt) => (
              <button type="button" key={opt} className={`chip-option ${designOption === opt ? 'active' : ''}`} onClick={() => chooseDesign(opt)}>{opt}</button>
            ))}
          </div>
          <span className="field-hint">This selects the default Methods structure and the reporting guideline suggestion in Manuscript Review.</span>
        </div>
      </Collapse>

      <Collapse title={<><span className="step-dot">2</span>General study characteristics</>} subtitle="Setting, dates, follow-up, registration, and level of evidence." open={open.has('general')} onToggle={() => toggle('general')}>
        <div className="grid-2">
          <Field label="Centers"><select className="input" value={val('general.centers')} onChange={(e) => set('general.centers', e.target.value)}><option value="">Select…</option><option>Single center</option><option>Multicenter</option><option>National registry</option><option>International multicenter</option></select></Field>
          {input('general.institutions', 'Participating institution(s)', 'e.g., University Medical Center, Sports Clinic')}
        </div>
        <div className="grid-2">
          {input('general.country', 'Country', 'e.g., Germany')}
          {input('general.loe', 'Level of evidence', 'e.g., Level III')}
        </div>
        <div className="grid-3">
          {input('general.startDate', 'Study commencement', '', undefined, 'date')}
          {input('general.endDate', 'Study completion', '', undefined, 'date')}
          {input('general.recruitmentPeriod', 'Recruitment period', 'e.g., January 2019 to December 2021')}
        </div>
        <div className="grid-2">
          {input('general.dataCollectionPeriod', 'Data collection period', 'e.g., 2019–2023')}
          {input('general.followUpPeriod', 'Follow-up period', 'e.g., 12 to 24 months')}
        </div>
        <div className="grid-3">
          {input('general.minimumFollowUp', 'Minimum follow-up', 'e.g., 12 months')}
          {input('general.meanFollowUp', 'Mean or median follow-up', 'e.g., 16.4 months')}
          {input('general.finalFollowUpDate', 'Final follow-up date', '', undefined, 'date')}
        </div>
        <div className="grid-2">
          {input('general.registration', 'Study registration number', 'Do not invent a number.')}
          {input('general.trialRegistration', 'Clinical trial registration', 'Registry and number, if applicable.')}
        </div>
      </Collapse>

      <Collapse title={<><span className="step-dot">3</span>Ethical considerations</>} subtitle="Never generated unless you enter verified details." open={open.has('ethics')} onToggle={() => toggle('ethics')}>
        {project.isDemo ? <div className="hint-box"><Icon name="Info" size={16} /><div>This demo project uses synthetic data. Ethical approval, consent, and Declaration of Helsinki fields are intentionally marked not applicable in the Methods text.</div></div> : null}
        {select('ethics.irb', 'Institutional Review Board / ethics approval', ETHICS_IRB)}
        <div className="grid-2">
          {input('ethics.committee', 'Ethics committee name', 'e.g., Institutional Review Board, University Hospital')}
          {input('ethics.approvalNumber', 'Ethical approval number', 'Approval / reference number')}
        </div>
        <div className="grid-2">
          {input('ethics.approvalDate', 'Approval date', '', undefined, 'date')}
          {select('ethics.consent', 'Written informed consent', CONSENT)}
        </div>
        <div className="grid-2">
          {select('ethics.helsinki', 'Declaration of Helsinki', HELSINKI)}
          {input('ethics.registration', 'Trial registration (ethics section)', 'Registry, number, date')}
        </div>
        {area('ethics.waiver', 'Consent waiver or additional ethics notes', 'e.g., Waiver of consent approved for retrospective review of de-identified records (reference …).', 2)}
      </Collapse>

      <Collapse title={<><span className="step-dot">4</span>Patient selection</>} subtitle="Counts, exclusions, and a recruitment flow preview." open={open.has('selection')} onToggle={() => toggle('selection')}>
        <div className="grid-3">
          {input('selection.screened', 'Patients screened', '0', undefined, 'number')}
          {input('selection.eligible', 'Eligible', '0', undefined, 'number')}
          {input('selection.excluded', 'Excluded', '0', undefined, 'number')}
        </div>
        {area('selection.exclusionReasons', 'Reasons for exclusion', 'e.g., previous ACL reconstruction (n=6); multiligament injury (n=4)', 2)}
        <div className="grid-3">
          {input('selection.included', 'Included', '0', undefined, 'number')}
          {input('selection.operated', 'Operated / treated', '0', undefined, 'number')}
          {input('selection.lost', 'Lost to follow-up', '0', undefined, 'number')}
        </div>
        {area('selection.lossReasons', 'Reasons for loss to follow-up', 'e.g., moved away (n=2); declined further participation (n=1)', 2)}
        {input('selection.analyzed', 'Available for final analysis', '0', undefined, 'number')}
        <div className="flow-wrap">
          <div className="flow-head"><strong>{isRandomized ? 'CONSORT-style' : 'Participant'} flow preview</strong><Badge tone="outline">Auto-generated from counts</Badge></div>
          <div className="flow-diagram">
            {flowSteps.map((s, i) => (
              <React.Fragment key={s.label}>
                <div className={`flow-box ${s.label === 'Final analysis' ? 'final' : ''} ${s.label === 'Excluded' || s.label === 'Lost to follow-up' ? 'side' : ''}`}>
                  <span>{s.label}</span><strong>{String(s.value || '—')}</strong>{s.sub ? <em>{s.sub}</em> : null}
                </div>
                {i < flowSteps.length - 1 ? <div className="flow-arrow"><Icon name="ArrowDownToLine" size={14} /></div> : null}
              </React.Fragment>
            ))}
          </div>
          <p className="flow-note">The flow diagram is a preview only. Update counts here and regenerate the Methods text. A figure export is not generated automatically.</p>
        </div>
        {area('inclusionCriteria', 'Inclusion criteria (one per line)', 'Age 18 to 50 years\nComplete primary ACL rupture\nMinimum follow-up of 12 months', 3)}
        {area('exclusionCriteria', 'Exclusion criteria (one per line)', 'Previous ipsilateral ACL reconstruction\nConcomitant multiligament reconstruction\nRevision procedure', 3)}
      </Collapse>

      {isComparative ? (
        <Collapse title={<><span className="step-dot">5</span>Group allocation</>} subtitle={`${groups.length} group card(s). Add, edit, or remove groups.`} open={open.has('groups')} onToggle={() => toggle('groups')} badge={<Badge tone="outline">{groups.length} groups</Badge>}>
          {groups.map((g: any, idx: number) => (
            <div key={idx} className="group-card">
              <div className="group-card-head"><span className="group-letter">{String.fromCharCode(65 + idx)}</span><strong>{g.name || `Group ${idx + 1}`}</strong>{groups.length > 2 ? <button type="button" className="icon-btn danger" onClick={() => removeGroup(idx)} title="Remove group"><Icon name="Trash2" size={15} /></button> : null}</div>
              <div className="grid-2">
                <Field label="Group name"><input className="input" value={val(`groups.${idx}.name`)} onChange={(e) => set(`groups.${idx}.name`, e.target.value)} /></Field>
                <Field label="Number of patients"><input type="number" className="input" value={val(`groups.${idx}.n`)} onChange={(e) => set(`groups.${idx}.n`, e.target.value)} /></Field>
              </div>
              {area(`groups.${idx}.procedure`, 'Surgical procedure or treatment', 'e.g., Remnant-preserving arthroscopic ACL reconstruction', 2)}
              {area(`groups.${idx}.protocol`, 'Treatment protocol', 'Graft, fixation, and key protocol details.', 2)}
              <div className="grid-2">
                {area(`groups.${idx}.inclusion`, 'Group-specific inclusion criteria', 'Optional', 2)}
                {area(`groups.${idx}.exclusion`, 'Group-specific exclusion criteria', 'Optional', 2)}
              </div>
              <div className="grid-2">
                <Field label="Allocation method"><input className="input" value={val(`groups.${idx}.allocation`)} onChange={(e) => set(`groups.${idx}.allocation`, e.target.value)} placeholder="e.g., Random or surgeon preference" /></Field>
                <Field label="Randomization method"><input className="input" value={val(`groups.${idx}.randomization`)} onChange={(e) => set(`groups.${idx}.randomization`, e.target.value)} placeholder="e.g., Computer-generated 1:1 sequence" /></Field>
              </div>
              <div className="grid-2">
                <Field label="Allocation concealment"><input className="input" value={val(`groups.${idx}.concealment`)} onChange={(e) => set(`groups.${idx}.concealment`, e.target.value)} placeholder="e.g., Sequentially numbered sealed envelopes" /></Field>
                <Field label="Blinding"><input className="input" value={val(`groups.${idx}.blinding`)} onChange={(e) => set(`groups.${idx}.blinding`, e.target.value)} placeholder="e.g., Outcome assessor blinded; surgeon not blinded" /></Field>
              </div>
              <div className="grid-3">
                <Field label="Number of surgeons"><input className="input" value={val(`groups.${idx}.surgeons`)} onChange={(e) => set(`groups.${idx}.surgeons`, e.target.value)} /></Field>
                <Field label="Surgeon experience"><input className="input" value={val(`groups.${idx}.surgeonExperience`)} onChange={(e) => set(`groups.${idx}.surgeonExperience`, e.target.value)} placeholder="e.g., Fellowship-trained; >200 procedures" /></Field>
                <Field label="Follow-up schedule"><input className="input" value={val(`groups.${idx}.followUp`)} onChange={(e) => set(`groups.${idx}.followUp`, e.target.value)} placeholder="e.g., 6 weeks, 3, 6, 12 months" /></Field>
              </div>
              {area(`groups.${idx}.rehab`, 'Rehabilitation protocol', 'Group-specific rehabilitation, if different.', 2)}
              {area(`groups.${idx}.concomitant`, 'Concomitant procedures', 'e.g., Meniscal repair when indicated.', 2)}
            </div>
          ))}
          <Btn size="sm" variant="secondary" icon="Plus" onClick={addGroup}>Add group</Btn>
          {isRetrospective ? (
            <div className="sub-card">
              <div className="sub-card-head"><Icon name="AlertTriangle" size={16} /><strong>Retrospective design considerations</strong></div>
              {area('retrospective.selectionBias', 'Potential selection bias', 'How were patients selected into each group?', 2)}
              {area('retrospective.matching', 'Matching methods', 'e.g., Propensity-score matching with caliper 0.2; variables included.', 2)}
              {area('retrospective.confounders', 'Confounding variables', 'e.g., Age, sex, BMI, preoperative score, meniscal status.', 2)}
              {area('retrospective.indications', 'Differences in treatment indications', 'Why did surgeons choose one treatment over another?', 2)}
              {area('retrospective.protocolChanges', 'Changes in protocols over time', 'Surgeon learning curve, implant changes, rehabilitation changes.', 2)}
            </div>
          ) : null}
        </Collapse>
      ) : null}

      <Collapse title={<><span className="step-dot">6</span>Preoperative assessment</>} subtitle="Demographics, history, examination, scores, and imaging." open={open.has('preop')} onToggle={() => toggle('preop')}>
        {area('preoperative.demographics', 'Demographic characteristics', 'e.g., Age, sex, BMI, dominant side, smoking status.', 2)}
        <div className="grid-2">
          {area('preoperative.history', 'Medical history', 'Relevant comorbidity and prior treatment.', 2)}
          {area('preoperative.mechanism', 'Mechanism of injury', 'e.g., Non-contact pivoting injury during sport.', 2)}
        </div>
        <div className="grid-2">
          {area('preoperative.duration', 'Duration of symptoms', 'e.g., Median 4 months from injury to surgery.', 2)}
          {area('preoperative.previousSurgery', 'Previous surgical procedures', 'Include prior ipsilateral or contralateral surgery.', 2)}
        </div>
        <div className="grid-2">
          {area('preoperative.exam', 'Clinical examination', 'e.g., Effusion, alignment, gait, neurovascular status.', 2)}
          {area('preoperative.rom', 'Range of motion', 'How measured and in which position.', 2)}
        </div>
        <div className="grid-2">
          {area('preoperative.stability', 'Stability tests', 'e.g., Lachman, pivot shift, instrumented laxity.', 2)}
          {area('preoperative.strength', 'Muscle strength', 'e.g., Quadriceps and hamstring strength; dynamometry.', 2)}
        </div>
        <div className="grid-2">
          {area('preoperative.functional', 'Functional assessment', 'e.g., Single-leg hop tests, return-to-sport status.', 2)}
          {area('preoperative.proms', 'Preoperative patient-reported outcomes', 'Scores and timing of assessment.', 2)}
        </div>
        <div className="grid-2">
          {area('preoperative.radiology', 'Radiological assessment', 'Views, sequences, and findings recorded before surgery.', 2)}
          {area('preoperative.classification', 'Classification systems', 'e.g., ACL tear location, meniscal tear classification.', 2)}
        </div>
        {area('preoperative.custom', 'Additional assessment variables', 'One per line.', 2)}
      </Collapse>

      <Collapse title={<><span className="step-dot">7</span>Surgical technique</>} subtitle="Write short bullets. The writer never invents a missing step." open={open.has('surgical')} onToggle={() => toggle('surgical')}>
        <div className="grid-2">
          {area('surgical.anesthesia', 'Anesthesia', 'e.g., Spinal anesthesia with sedation.', 2)}
          {area('surgical.positioning', 'Patient positioning', 'e.g., Supine with lateral post and foot support.', 2)}
        </div>
        <div className="grid-2">
          {area('surgical.prep', 'Surgical preparation and draping', 'e.g., Standard sterile preparation of the operative limb.', 2)}
          {area('surgical.approach', 'Surgical approach', 'e.g., Arthroscopic, standard portals.', 2)}
        </div>
        <div className="grid-2">
          {area('surgical.portals', 'Arthroscopic portals', 'Names, order, and any accessory portal.', 2)}
          {area('surgical.diagnostic', 'Diagnostic arthroscopy', 'Systematic assessment of compartments.', 2)}
        </div>
        {area('surgical.findings', 'Intraoperative findings', 'e.g., Meniscal tear, chondral lesion, remnant quality.', 2)}
        <div className="grid-2">
          {area('surgical.graft', 'Graft selection and preparation', 'e.g., Hamstring autograft, diameter, preparation technique.', 2)}
          {area('surgical.fixation', 'Fixation method', 'Femoral and tibial fixation.', 2)}
        </div>
        <div className="grid-2">
          {area('surgical.implant', 'Implant type', 'e.g., Cortical suspensory button; interference screw.', 2)}
          {area('surgical.manufacturer', 'Implant manufacturer', 'Only if known; do not guess.', 2)}
        </div>
        {area('surgical.instruments', 'Surgical instruments', 'Specific guides, drills, or arthroscopic equipment.', 2)}
        {area('surgical.steps', 'Main surgical steps (one per line)', 'e.g., Graft harvest and preparation\nNotch preparation\nTibial and femoral tunnel drilling\nGraft passage and fixation', 4)}
        <div className="grid-2">
          {area('surgical.concomitant', 'Concomitant procedures', 'e.g., Meniscal repair or partial meniscectomy.', 2)}
          {area('surgical.intraopAssessment', 'Intraoperative assessment', 'e.g., Graft tension, impingement, stability.', 2)}
        </div>
        <div className="grid-2">
          {area('surgical.closure', 'Wound closure', 'e.g., Absorbable sutures; dressings.', 2)}
          {area('surgical.immobilization', 'Postoperative immobilization', 'e.g., Removable brace for 2 weeks.', 2)}
        </div>
        <div className="hint-box subtle"><Icon name="ImageIcon" size={16} /><div>Surgical photographs and illustrations should be uploaded as separate figure files through your journal submission system. This workspace does not yet attach intraoperative media to the manuscript package.</div></div>
        {isTechnique ? (
          <div className="sub-card">
            <div className="sub-card-head"><Icon name="Stethoscope" size={16} /><strong>Technique article sections</strong></div>
            {area('technique.indications', 'Indications', '', 2)}
            {area('technique.contraindications', 'Contraindications', '', 2)}
            <div className="grid-2">
              {area('technique.advantages', 'Advantages', '', 2)}
              {area('technique.disadvantages', 'Disadvantages', '', 2)}
            </div>
            <div className="grid-2">
              {area('technique.pearls', 'Pearls and pitfalls', '', 2)}
              {area('technique.difficulties', 'Technical difficulties', '', 2)}
            </div>
            {area('technique.complications', 'Potential complications', '', 2)}
          </div>
        ) : null}
      </Collapse>

      <Collapse title={<><span className="step-dot">8</span>Postoperative rehabilitation</>} subtitle="Timeline, restrictions, progression, and return to sport." open={open.has('rehab')} onToggle={() => toggle('rehab')}>
        {area('rehab.phases', 'Rehabilitation timeline (one phase per line)', 'Weeks 0–2: …\nWeeks 3–6: …\nWeeks 7–12: …\nMonths 4–9: …', 5, 'Include immobilization, weight-bearing, range-of-motion restrictions, physiotherapy, and strengthening in each phase.')}
        {area('rehab.physiotherapy', 'Physiotherapy and progression criteria', 'Frequency, supervised vs unsupervised, criteria to progress.', 2)}
        {area('rehab.returnCriteria', 'Return to work, running, and sport criteria', 'Time-based and criterion-based milestones.', 2)}
      </Collapse>

      <Collapse title={<><span className="step-dot">9</span>Clinical outcome measures</>} subtitle="Search the orthopedic score library. Selected scores appear in Methods." open={open.has('scores')} onToggle={() => toggle('scores')} badge={<Badge tone="outline">{selectedScores.length} selected</Badge>}>
        {selectedScores.length ? (
          <div className="selected-scores">
            {selectedScores.map((abbr) => {
              const sc = SCORE_LIBRARY.find((s) => s.abbr === abbr);
              if (!sc) return null;
              return (
                <div key={abbr} className="score-card">
                  <div className="score-card-top"><div><strong>{sc.abbr}</strong><span>{sc.name}</span></div><button type="button" className="icon-btn danger" onClick={() => toggleScore(sc)} aria-label={`Remove ${sc.abbr}`}><Icon name="X" size={15} /></button></div>
                  <div className="score-meta"><span><em>Range</em>{sc.range}</span><span><em>Direction</em>{sc.direction}</span></div>
                  <p className={sc.reference ? 'ok-note' : 'warn-note'}>{sc.citation ? `Validation: ${sc.citation}. ` : ''}{sc.validationNote}</p>
                </div>
              );
            })}
          </div>
        ) : <div className="empty-mini">No outcome scores selected yet. Search below.</div>}
        <div className="search-wrap"><Icon name="Search" size={16} /><input className="input search-input" value={scoreQuery} onChange={(e) => setScoreQuery(e.target.value)} placeholder="Search IKDC, KOOS, ASES, Harris, PROMIS…" /></div>
        <div className="score-list">
          {SCORE_REGIONS.map((region) => {
            const items = filteredScores.filter((s) => s.region === region);
            if (!items.length) return null;
            return (
              <div key={region} className="score-group">
                <div className="score-region">{region}</div>
                {items.map((sc) => {
                  const active = selectedScores.includes(sc.abbr);
                  return (
                    <button type="button" key={sc.abbr} className={`score-row ${active ? 'active' : ''}`} onClick={() => toggleScore(sc)}>
                      <span className="score-abbr">{sc.abbr}</span><span className="score-name">{sc.name}<em>{sc.range} · {sc.direction}</em></span>
                      <span className={`score-add ${active ? 'added' : ''}`}><Icon name={active ? 'Check' : 'Plus'} size={14} />{active ? 'Added' : 'Add'}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!filteredScores.length ? <div className="empty-mini">No scores match “{scoreQuery}”.</div> : null}
        </div>
        <div className="hint-box subtle"><Icon name="Info" size={16} /><div>{MCID_NOTE} The Methods writer does not insert a numerical MCID unless you enter one in the definitions or analysis plan.</div></div>
      </Collapse>

      <Collapse title={<><span className="step-dot">10</span>Radiological assessment</>} subtitle="Views, measurements, observers, and reliability." open={open.has('radiology')} onToggle={() => toggle('radiology')}>
        <div className="grid-2">
          {area('radiology.views', 'Radiographic views', 'e.g., Weight-bearing AP, lateral, Merchant view.', 2)}
          {area('radiology.mri', 'MRI sequences', 'e.g., 3-T; sagittal T2 fat-suppressed, coronal PD.', 2)}
        </div>
        <div className="grid-2">
          {area('radiology.ct', 'CT protocol', 'Only if CT was used.', 2)}
          {area('radiology.ultrasound', 'Ultrasound assessment', 'Only if ultrasound was used.', 2)}
        </div>
        <div className="grid-2">
          {input('radiology.equipment', 'Imaging equipment', 'Manufacturer and model')}
          {input('radiology.software', 'Measurement software', 'e.g., OsiriX / Sectra / syngo.via')}
        </div>
        <div className="grid-2">
          {input('radiology.version', 'Software version', 'Version actually used')}
          {input('radiology.observers', 'Number of observers', 'e.g., 2 fellowship-trained surgeons')}
        </div>
        <div className="grid-2">
          {input('radiology.experience', 'Observer experience', 'e.g., >5 years, >200 measurements')}
          {input('radiology.blinding', 'Blinding', 'e.g., Independent observer blinded to clinical outcome')}
        </div>
        {area('radiology.methods', 'Measurement methods', 'How each parameter was measured, landmarks, and averages.', 2)}
        {area('radiology.classification', 'Radiological classification', 'Classification system and definitions.', 2)}
        <div className="grid-2">
          {input('radiology.intraobserver', 'Intraobserver reliability', 'e.g., ICC with 95% CI')}
          {input('radiology.interobserver', 'Interobserver reliability', 'e.g., ICC and kappa')}
        </div>
        <div className="grid-4">
          {input('radiology.timing', 'Timing of assessments', 'e.g., Preoperative, 6 and 12 months')}
        </div>
        {area('radiology.parameters', 'Radiological parameters (one per line)', 'HKA; MPTA; LDFA; JLCA; mechanical axis deviation\nPosterior tibial slope; patellar height indices\nTT-TG; TT-PCL; femoral anteversion; tibial torsion\nTunnel widening; graft signal intensity; fracture union; implant migration; radiolucent lines', 4)}
      </Collapse>

      <Collapse title={<><span className="step-dot">11</span>Definitions of outcomes</>} subtitle="Define success, failure, complications, and clinically meaningful change explicitly." open={open.has('definitions')} onToggle={() => toggle('definitions')}>
        <div className="hint-box"><Icon name="ShieldCheck" size={16} /><div>No definition is imposed automatically. Anything left blank is omitted and flagged where the design requires it.</div></div>
        {area('definitions.primary', 'Primary outcome definition', 'Score, time point, and estimand.', 2)}
        {area('definitions.secondary', 'Secondary outcomes', 'Outcome measures and time points.', 2)}
        {area('definitions.success', 'Treatment success', '', 2)}
        {area('definitions.failure', 'Treatment failure', 'e.g., Graft rupture, revision, or reoperation.', 2)}
        {area('definitions.complications', 'Complications', 'Include how patients and events are counted.', 2)}
        <div className="grid-2">
          {area('definitions.revision', 'Revision surgery', '', 2)}
          {area('definitions.reoperation', 'Reoperation', 'Any unplanned procedure versus procedure related to the index operation.', 2)}
        </div>
        <div className="grid-2">
          {area('definitions.recurrence', 'Recurrence', '', 2)}
          {area('definitions.rts', 'Return to sport', 'Definition, timing, and clearance method.', 2)}
        </div>
        <div className="grid-4">
          {area('definitions.union', 'Union', '', 2)}
          {area('definitions.delayedUnion', 'Delayed union', '', 2)}
          {area('definitions.nonunion', 'Nonunion', '', 2)}
          {area('definitions.malunion', 'Malunion', '', 2)}
        </div>
        {area('definitions.mcid', 'Clinically meaningful improvement', 'MCID, PASS, or SCB threshold, the instrument, the time point, and the source. Do not assume a universal threshold.', 2)}
      </Collapse>

      <Collapse title={<><span className="step-dot">12</span>Sample size calculation</>} subtitle="A priori calculation or transparent retrospective precision analysis." open={open.has('samplesize')} onToggle={() => toggle('samplesize')} badge={project.sampleSize?.statement ? <Badge tone="green">Calculated</Badge> : undefined}>
        <SampleSizeCalculator project={project} onUpdate={onUpdate} toast={toast} />
      </Collapse>

      <Collapse title={<><span className="step-dot">13</span>Statistical methodology</>} subtitle="Report the software actually used and the prespecified analysis approach." open={open.has('stats')} onToggle={() => toggle('stats')}>
        <div className="grid-2">
          <Field label="Statistical software"><select className="input" value={val('statistics.software')} onChange={(e) => set('statistics.software', e.target.value)}>{SOFTWARE.map((s, i) => <option key={i} value={s}>{s || 'Select software…'}</option>)}</select></Field>
          {input('statistics.version', 'Software version', 'e.g., 29.0.2 / 4.4.1 / 3.12.3')}
        </div>
        <div className="grid-2">
          {input('statistics.packages', 'Statistical packages', 'e.g., SciPy, statsmodels, lifelines, pandas')}
          {input('statistics.packageVersions', 'Package versions', 'e.g., as recorded by the analysis engine')}
        </div>
        <div className="grid-2">
          {input('statistics.alpha', 'Significance threshold', 'Two-sided, default 0.05')}
          {input('statistics.ci', 'Confidence interval', 'Default 95%')}
        </div>
        {area('statistics.missing', 'Missing data management', 'e.g., No imputation; available-case analysis; number analyzed per comparison reported.', 2)}
        {area('statistics.normality', 'Normality assessment', 'e.g., Shapiro-Wilk and Q-Q plots; test choice based on design and robustness, not the normality test alone.', 2)}
        {area('statistics.multiplicity', 'Multiple comparison correction', 'e.g., Holm correction for secondary outcomes; exploratory analyses labeled as such.', 2)}
        {area('statistics.adjustment', 'Confounder adjustment', 'e.g., ANCOVA with baseline score; multivariable model adjusted for age, sex, BMI.', 2)}
        {area('statistics.population', 'Statistical analysis population', 'e.g., All included patients with a valid group; available pairs for paired analyses.', 2)}
      </Collapse>

      <div className="soft-row"><Btn size="sm" variant="ghost" icon="ChartNoAxesCombined" onClick={() => onNavigate('stats')}>Open Statistical Analysis</Btn><Btn size="sm" variant="ghost" icon="FileBarChart" onClick={() => onNavigate('results')}>Open Results</Btn></div>
    </div>
  );

  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 3" title="Patients and Methods Builder" icon="Stethoscope" sub="Design-specific questions, structured surgical technique, outcome measures, sample size, and statistical methodology." />
      <EditorSection project={project} section="methods" onUpdate={onUpdate} toast={toast} left={left} generateLabel="Generate Patients and Methods"
        generateHint="Only completed fields are written. Missing ethics, registration, surgical steps, or sample size details are flagged in the draft." />
    </div>
  );
}
