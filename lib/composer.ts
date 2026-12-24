import type { Project, SectionKey } from './types';
import { AI_REPLACEMENTS, CORE_APPROVAL_KEYS, SECTION_ORDER, WORD_TARGETS } from './constants';
import { SCORE_LIBRARY } from './scores';
import type { ComposerAction } from './constants';

const T = (v: any): string => (v === null || v === undefined ? '' : String(v)).trim();

function cleanBullet(line: string): string {
  return line.replace(/^\s*(?:[-*•–—]|\d+[.)])\s*/, '').trim();
}

export function toBullets(input: string): string[] {
  return T(input).split(/\r?\n+/).map(cleanBullet).filter(Boolean);
}

function cap(s: string): string {
  if (!s) return s;
  const first = s.charAt(0);
  if (first === '[' || first === '{' || /[A-Z]/.test(first)) return s;
  return first.toUpperCase() + s.slice(1);
}

export function sentence(s: string): string {
  let x = s.trim().replace(/\s+/g, ' ');
  if (!x) return '';
  if (!/[.!?\]\)]$/.test(x)) x += '.';
  return cap(x);
}

export function asSentences(input: string): string {
  return toBullets(input).map(sentence).join(' ');
}

export function improveText(input: string): string {
  let text = input || '';
  text = text.replace(/\u2014/g, ', ').replace(/\s+,/g, ',').replace(/,\s*([.;,])/g, '$1');
  for (const [re, rep] of AI_REPLACEMENTS) text = text.replace(re, rep);
  text = text
    .replace(/\bin order to\b/gi, 'to')
    .replace(/\bdue to the fact that\b/gi, 'because')
    .replace(/\bat this point in time\b/gi, 'now')
    .replace(/\ba large number of\b/gi, 'many')
    .replace(/\bhas the ability to\b/gi, 'can')
    .replace(/\bp\s*=\s*0\.000\b/gi, 'p<0.001')
    .replace(/\bP\s*=\s*0\.000\b/g, 'p<0.001')
    .replace(/\b(statistically)\s+significant\b/gi, '$1 significant')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:])/g, '$1')
    .replace(/\.{2,}/g, '.')
    .replace(/,\s*\./g, '.');
  // Capitalise the start of sentences and paragraphs, but leave citations and numbers intact.
  text = text.split(/\n/).map((line) => line.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p1, p2) => p1 + p2.toUpperCase())).join('\n');
  return text.split(/\n{3,}/).join('\n\n').trim();
}

export function shortenText(input: string): string {
  const paras = T(input).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const kept: string[] = [];
  for (const p of paras) {
    if (/^[A-Z][A-Za-z ,&/–-]{2,45}$/.test(p) || p.startsWith('#')) { kept.push(p); continue; }
    const sents = p.replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+["”)]?|$)/g) || [p];
    kept.push(sents.slice(0, Math.max(1, Math.min(2, Math.ceil(sents.length / 2)))).join(' ').trim());
  }
  return kept.join('\n\n');
}

function fitWords(input: string, max: number): string {
  if (!max || max <= 0) return input;
  let paras = input.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const wc = () => paras.join(' ').split(/\s+/).filter(Boolean).length;
  let guard = 0;
  while (wc() > max && guard++ < 80) {
    // Choose the longest paragraph that has at least two sentences.
    const candidates = paras.map((p, i) => ({ p, i })).filter(({ p }) => {
      const s = p.match(/[^.!?]+(?:[.!?]+["”)]?|$)/g) || [];
      return s.length > 1 && !p.startsWith('Keywords:');
    }).sort((a, b) => b.p.length - a.p.length);
    if (!candidates.length) break;
    const { p } = candidates[0];
    const sents = p.match(/[^.!?]+(?:[.!?]+["”)]?|$)/g) || [p];
    // Prefer removing a middle sentence, never the last one (often carries the result).
    const removeAt = sents.length > 2 ? Math.floor(sents.length / 2) : sents.length - 2;
    sents.splice(Math.max(0, removeAt), 1);
    paras[candidates[0].i] = sents.join(' ').replace(/\s+/g, ' ').trim();
  }
  return paras.join('\n\n');
}

function wordCount(text: string): number {
  return (text || '').split(/\s+/).filter(Boolean).length;
}

function missing(parts: (string | false | null | undefined)[]): string {
  const xs = parts.filter(Boolean) as string[];
  return xs.length ? `[Missing information: ${xs.join('; ')}.]` : '';
}

function citeNumber(project: Project, refId: string): number | null {
  const idx = (project.references || []).findIndex((r) => r.id === refId);
  return idx >= 0 ? idx + 1 : null;
}

function citeList(project: Project, ids: string[] | undefined): string {
  const nums = (ids || []).map((id) => citeNumber(project, id)).filter((n): n is number => n !== null).sort((a, b) => a - b);
  if (!nums.length) return '';
  return nums.map((n) => `[${n}]`).join('');
}

function heading(title: string): string {
  return title.toUpperCase();
}

function numberedList(items: string[]): string {
  return items.map((x, i) => `(${i + 1}) ${x.replace(/[.;]+$/, '')}`).join('; ') + '.';
}

// ---------------------------------------------------------------------------
// Primary result helpers
// ---------------------------------------------------------------------------
export interface PrimaryFinding {
  label: string;
  n?: number;
  preMean?: number;
  postMean?: number;
  change?: number;
  ciLow?: number;
  ciHigh?: number;
  pPaired?: number;
  dz?: number;
  groupA?: string;
  groupB?: string;
  changeA?: number;
  changeB?: number;
  diff?: number;
  diffLow?: number;
  diffHigh?: number;
  pBetween?: number;
  adjDiff?: number;
  adjLow?: number;
  adjHigh?: number;
  pAdj?: number;
}

export function getPrimaryFinding(project: Project): PrimaryFinding | null {
  const a = project.analysis;
  if (!a) return null;
  const cfgPrimary = a.config?.outcomes?.[0];
  const label = cfgPrimary?.label || cfgPrimary?.post || 'primary outcome';
  const pairedAll = (a.paired || []).find((r: any) => r.outcome === label && r.group === 'All patients');
  const between = (a.between || []).find((r: any) => r.outcome === label);
  const groups = a.groups || [];
  const changeA = (a.paired || []).find((r: any) => r.outcome === label && r.group === groups[0]);
  const changeB = (a.paired || []).find((r: any) => r.outcome === label && r.group === groups[1]);
  return {
    label, n: pairedAll?.n,
    preMean: pairedAll?.preMean, postMean: pairedAll?.postMean, change: pairedAll?.change, ciLow: pairedAll?.ciLow, ciHigh: pairedAll?.ciHigh,
    pPaired: pairedAll?.pPaired, dz: pairedAll?.dz, groupA: groups[0], groupB: groups[1],
    changeA: changeA?.change, changeB: changeB?.change, diff: between?.diff, diffLow: between?.diffLow, diffHigh: between?.diffHigh,
    pBetween: between?.p, adjDiff: between?.adjDiff, adjLow: between?.adjLow, adjHigh: between?.adjHigh, pAdj: between?.pAdj,
  };
}

export function fmtP(p: number | null | undefined): string {
  if (p === null || p === undefined || Number.isNaN(Number(p))) return 'p not estimable';
  const v = Number(p);
  if (v < 0.001) return 'p<0.001';
  if (v > 0.999) return 'p>0.999';
  return `p=${v.toFixed(3)}`;
}

export function findingSentence(project: Project, variant: 'short' | 'full' = 'full'): string {
  const f = getPrimaryFinding(project);
  if (!f || f.change === undefined) return '[Missing information: no statistical analysis is available for the primary outcome.]';
  const fmt1 = (x?: number) => (x === undefined || x === null ? '—' : Number(x).toFixed(1));
  const base = `${f.label} changed from ${fmt1(f.preMean)} (SD ${fmt1((project.analysis as any)?.paired?.find?.((r: any) => r.outcome === f.label && r.group === 'All patients')?.preSd)}) to ${fmt1(f.postMean)} (mean change ${fmt1(f.change)}, 95% CI ${fmt1(f.ciLow)} to ${fmt1(f.ciHigh)}; ${fmtP(f.pPaired)}; dz=${f.dz !== undefined ? Number(f.dz).toFixed(2) : '—'})`;
  if (variant === 'short') {
    if (f.diff !== undefined && f.pBetween !== undefined) {
      if (Number(f.pBetween) < 0.05) return `${f.label} improved in both groups, with a larger mean change in ${Number(f.diff) < 0 ? f.groupA : f.groupB} (difference in change ${fmt1(f.diff)} points, 95% CI ${fmt1(f.diffLow)} to ${fmt1(f.diffHigh)}; ${fmtP(f.pBetween)}).`;
      return `${f.label} improved from ${fmt1(f.preMean)} to ${fmt1(f.postMean)}; the between-group difference in change was not statistically significant (difference ${fmt1(f.diff)} points, 95% CI ${fmt1(f.diffLow)} to ${fmt1(f.diffHigh)}; ${fmtP(f.pBetween)}).`;
    }
    return base + '.';
  }
  let out = base + '.';
  if (f.diff !== undefined && f.pBetween !== undefined) {
    out += ` The unadjusted difference in change between ${f.groupB} and ${f.groupA} was ${fmt1(f.diff)} points (95% CI ${fmt1(f.diffLow)} to ${fmt1(f.diffHigh)}; ${fmtP(f.pBetween)}).`;
    if (f.adjDiff !== undefined && f.adjDiff !== null) out += ` The baseline-adjusted difference was ${fmt1(f.adjDiff)} points (95% CI ${fmt1(f.adjLow)} to ${fmt1(f.adjHigh)}; ${fmtP(f.pAdj)}).`;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Introduction
// ---------------------------------------------------------------------------
function composeIntroduction(project: Project, extended = false, variant = false): string {
  const i = project.intro || ({} as any);
  const s = project.study;
  const path = T(s.pathology) || 'the clinical condition';
  const subs = T(s.subspecialty);
  const paras: string[] = [];

  // P1: background
  const p1lead = `${cap(path)}${subs ? ` is a clinical problem in ${subs.toLowerCase().replace(/\.$/, '')}` : ' is a clinical problem'}.`;
  const p1 = [p1lead, asSentences(i.clinicalProblem || ''), missing([!T(i.clinicalProblem) && 'clinical problem, its importance, and its consequences'])].filter(Boolean).join(' ');
  paras.push(p1);

  // P2: existing solutions + assigned references (first half)
  const refs = i.assignedRefs || [];
  const half = Math.ceil(refs.length / 2);
  const c2 = citeList(project, refs.slice(0, half));
  const p2lead = 'Several treatment options are available, but important limitations remain.';
  const p2 = [p2lead, asSentences(i.existingSolutions || ''), c2, missing([!T(i.existingSolutions) && 'current treatment options, their advantages, and their limitations'])].filter(Boolean).join(' ');
  paras.push(p2);

  // P3: gap + remaining references
  const c3 = citeList(project, refs.slice(half));
  const p3lead = variant ? 'Uncertainty remains about the optimal approach in this setting.' : 'Important questions remain unanswered.';
  const p3 = [p3lead, asSentences(i.knowledgeGap || ''), c3, missing([!T(i.knowledgeGap) && 'the knowledge gap and limitations of existing evidence'])].filter(Boolean).join(' ');
  paras.push(p3);

  // P4: rationale
  const intervention = T(s.intervention) || 'the intervention';
  const p4lead = `We therefore examined ${intervention} in ${path}.`;
  const p4 = [p4lead, asSentences(i.proposedSolution || ''), missing([!T(i.proposedSolution) && 'the rationale for the intervention and how it differs from previous techniques'])].filter(Boolean).join(' ');
  paras.push(p4);

  // P5: aim and hypothesis
  const aimLead = `The primary aim of this study was to ${lowerFirst(T(i.objectives) || T(s.question) || '')}`.replace(/\s+\.$/, '.');
  const aim = T(i.objectives) || T(s.question);
  const p5parts: string[] = [];
  if (aim) p5parts.push(/^the primary aim/i.test(aim) ? sentence(aim) : sentence(`${aimLead}`));
  else p5parts.push(missing(['the primary objective']));
  if (T(i.secondaryObjectives)) p5parts.push(sentence(`Secondary objectives were to ${lowerFirst(T(i.secondaryObjectives))}`));
  else if (T(s.secondaryOutcomes)) p5parts.push(sentence(`Secondary outcomes included ${T(s.secondaryOutcomes)}`));
  const hyp = T(i.hypothesis);
  if (hyp) p5parts.push(/^we hypothes/i.test(hyp) ? sentence(hyp) : sentence(`We hypothesized that ${lowerFirst(hyp)}`));
  else p5parts.push(missing(['the primary hypothesis']));
  if (T(i.secondaryHypotheses)) p5parts.push(sentence(`Secondary hypotheses were that ${lowerFirst(T(i.secondaryHypotheses))}`));
  paras.push(p5parts.join(' '));

  let text = paras.join('\n\n');
  if (T(i.notes)) text += `\n\n${sentence(T(i.notes))}`;

  const lens = WORD_TARGETS[i.length] || WORD_TARGETS.standard;
  const custom = Number(i.customWords) || 0;
  const min = i.length === 'custom' ? Math.max(0, custom - 30) : lens[0];
  const max = extended ? Math.max(lens[1], 800) : i.length === 'custom' ? custom : lens[1];
  if (max > 0) text = fitWords(text, max);
  void min;
  return text;
}

function lowerFirst(s: string): string {
  const x = s.trim().replace(/^to\s+/i, '');
  if (!x) return '';
  if (/^[A-Z]{2,}/.test(x)) return x;
  return x.charAt(0).toLowerCase() + x.slice(1);
}

// ---------------------------------------------------------------------------
// Patients and Methods
// ---------------------------------------------------------------------------
function composeMethods(project: Project, extended = false): string {
  const m = project.methods || ({} as any);
  const g = m.general || {};
  const e = m.ethics || {};
  const sel = m.selection || {};
  const stats = m.statistics || {};
  const pre = m.preoperative || {};
  const surg = m.surgical || {};
  const rad = m.radiology || {};
  const defs = m.definitions || {};
  const blocks: string[] = [];
  const add = (h: string, p: string) => { if (p && p.trim()) blocks.push(`${heading(h)}\n${p.trim()}`); };

  const design = T(g.studyDesign) || T(project.study.design) || T(m.designOption);
  // Study design and ethics
  const dp: string[] = [];
  if (project.isDemo) {
    dp.push('This demonstration project uses a synthetic, de-identified dataset created for product evaluation. It is not a real clinical study, and no ethical approval, informed consent, or trial registration applies to the synthetic data.');
  } else {
    if (design) {
      let d = `This ${lowerFirst(design)} was conducted`;
      if (T(g.centers)) d += T(g.centers).toLowerCase().includes('multi') ? ' at multiple centers' : ' at a single center';
      if (T(g.institutions)) d += ` (${T(g.institutions)})`;
      if (T(g.country)) d += ` in ${T(g.country)}`;
      d += '.';
      dp.push(d);
    } else dp.push(missing(['study design']));
    if (T(g.recruitmentPeriod)) dp.push(sentence(`Patients were recruited from ${T(g.recruitmentPeriod)}`));
    if (T(g.startDate) || T(g.endDate)) dp.push(sentence(`The study period extended from ${T(g.startDate) || 'not reported'} to ${T(g.endDate) || 'not reported'}`));
    if (T(g.loe)) dp.push(sentence(`The level of evidence was ${T(g.loe)}`));
  }
  // Ethics
  const committee = T(e.committee), approvalNo = T(e.approvalNumber), approvalDate = T(e.approvalDate);
  const irb = T(e.irb);
  if (!project.isDemo) {
    if (/yes|obtain|approv/i.test(irb) || committee) {
      if (committee) {
        let s = `The study was approved by ${committee}`;
        s += approvalNo ? ` (approval number, ${approvalNo}${approvalDate ? `; approved on ${approvalDate}` : ''})` : '';
        dp.push(s + '.');
      } else dp.push(missing(['ethics committee name', !approvalNo && 'ethical approval number', !approvalDate && 'approval date']));
    } else if (/no|not required|exempt/i.test(irb)) {
      dp.push(sentence(`Institutional review board approval was not required${committee ? ` according to ${committee}` : ''}${approvalNo ? ` (reference ${approvalNo})` : ''}`));
    } else if (/waiv/i.test(irb)) {
      dp.push(sentence(`The institutional review board approved a waiver of informed consent${committee ? ` (${committee}${approvalNo ? `, reference ${approvalNo}` : ''})` : ''}`));
    } else {
      dp.push(missing(['institutional review board approval or explicit statement that approval was not required']));
    }
    if (T(e.consent)) dp.push(sentence(`Consent: ${T(e.consent)}`));
    else dp.push(missing(['written informed consent or a waiver statement']));
    if (/yes|compl/i.test(T(e.helsinki))) dp.push('The study was conducted in accordance with the Declaration of Helsinki.');
    else dp.push(missing(['confirmation of Declaration of Helsinki compliance']));
    const reg = T(e.registration) || T(g.trialRegistration) || T(g.registration);
    if (reg) dp.push(sentence(`The study was registered as ${reg}`));
    else dp.push(missing(['trial or study registration number, if applicable']));
  }
  if (T(g.followUpPeriod) || T(g.minimumFollowUp) || T(g.meanFollowUp)) {
    const fup: string[] = [];
    if (T(g.followUpPeriod)) fup.push(`The follow-up period was ${T(g.followUpPeriod)}`);
    if (T(g.minimumFollowUp)) fup.push(`minimum follow-up was ${T(g.minimumFollowUp)}`);
    if (T(g.meanFollowUp)) fup.push(`mean or median follow-up was ${T(g.meanFollowUp)}`);
    dp.push(sentence(fup.join(', ')));
  }
  add('Study Design and Ethical Approval', dp.join(' '));

  // Patient selection
  const sp: string[] = [];
  if (T(sel.screened)) {
    let s = `A total of ${T(sel.screened)} patients were screened`;
    if (T(sel.eligible)) s += `, of whom ${T(sel.eligible)} were eligible`;
    if (T(sel.included)) s += ` and ${T(sel.included)} were included`;
    s += '.';
    if (T(sel.excluded)) s += ` Of these, ${T(sel.excluded)} patients were excluded${T(sel.exclusionReasons) ? ` because of ${lowerFirst(T(sel.exclusionReasons))}` : ''}.`;
    if (T(sel.operated)) s += ` A total of ${T(sel.operated)} patients underwent surgery.`;
    if (T(sel.lost)) s += ` ${T(sel.lost)} patients were lost to follow-up${T(sel.lossReasons) ? ` (${lowerFirst(T(sel.lossReasons))})` : ''}.`;
    if (T(sel.analyzed)) s += ` Data from ${T(sel.analyzed)} patients were available for the final analysis.`;
    sp.push(s);
  } else {
    sp.push(missing(['number of patients screened, included, lost to follow-up, and analyzed']));
  }
  const inc = toBullets(m.inclusionCriteria || '');
  const exc = toBullets(m.exclusionCriteria || '');
  if (inc.length) sp.push(`Inclusion criteria were: ${numberedList(inc)}`);
  else sp.push(missing(['inclusion criteria']));
  if (exc.length) sp.push(`Exclusion criteria were: ${numberedList(exc)}`);
  else sp.push(missing(['exclusion criteria']));
  if (!project.isDemo && m.structure === 'comparative' && T(m.retrospective?.selectionBias)) {
    sp.push(asSentences(m.retrospective.selectionBias));
    if (T(m.retrospective.matching)) sp.push(asSentences(m.retrospective.matching));
    if (T(m.retrospective.confounders)) sp.push(sentence(`Potential confounders considered were ${T(m.retrospective.confounders)}`));
    if (T(m.retrospective.indications)) sp.push(asSentences(m.retrospective.indications));
    if (T(m.retrospective.protocolChanges)) sp.push(asSentences(m.retrospective.protocolChanges));
  }
  add('Patient Selection', sp.join(' '));

  // Group allocation
  const groups = (m.groups || []).filter((gr: any) => [gr.name, gr.n, gr.procedure, gr.protocol, gr.allocation, gr.randomization, gr.blinding, gr.rehab].some((v) => T(v)));
  if (m.structure === 'comparative' && groups.length) {
    const gp: string[] = [];
    groups.forEach((gr: any, idx: number) => {
      const name = T(gr.name) || `Group ${idx + 1}`;
      let s = `${name}${T(gr.n) ? ` included ${T(gr.n)} patients` : ''}.`;
      if (T(gr.procedure)) s += ` Patients underwent ${lowerFirst(T(gr.procedure))}.`;
      if (T(gr.protocol)) s += ` ${asSentences(gr.protocol)}`;
      if (T(gr.allocation)) s += ` Allocation: ${sentence(T(gr.allocation))}`;
      if (T(gr.randomization)) s += ` Randomization: ${sentence(T(gr.randomization))}`;
      if (T(gr.concealment)) s += ` Allocation concealment: ${sentence(T(gr.concealment))}`;
      if (T(gr.blinding)) s += ` Blinding: ${sentence(T(gr.blinding))}`;
      if (T(gr.surgeonExperience) || T(gr.surgeons)) s += ` Surgical experience: ${sentence([T(gr.surgeons) && `${T(gr.surgeons)} surgeon(s)`, T(gr.surgeonExperience)].filter(Boolean).join('; '))}`;
      if (T(gr.rehab)) s += ` Rehabilitation: ${sentence(T(gr.rehab))}`;
      if (T(gr.followUp)) s += ` Follow-up: ${sentence(T(gr.followUp))}`;
      if (T(gr.concomitant)) s += ` Concomitant procedures: ${sentence(T(gr.concomitant))}`;
      if (T(gr.inclusion)) s += ` Group-specific inclusion criteria: ${sentence(T(gr.inclusion))}`;
      if (T(gr.exclusion)) s += ` Group-specific exclusion criteria: ${sentence(T(gr.exclusion))}`;
      gp.push(s);
    });
    add('Group Allocation', gp.join(' '));
  }

  // Preoperative assessment
  const preMap: [string, string][] = [
    ['demographics', 'Demographic and baseline data'], ['history', 'Medical history'], ['mechanism', 'Mechanism of injury'], ['duration', 'Duration of symptoms'],
    ['previousSurgery', 'Previous surgical procedures'], ['exam', 'Clinical examination'], ['rom', 'Range of motion'], ['stability', 'Stability testing'],
    ['strength', 'Muscle strength'], ['functional', 'Functional assessment'], ['proms', 'Preoperative patient-reported outcome measures'],
    ['radiology', 'Preoperative radiological assessment'], ['classification', 'Classification systems'], ['custom', 'Additional assessment'],
  ];
  const preParts: string[] = [];
  for (const [k, label] of preMap) {
    if (T(pre[k])) preParts.push(`${label}: ${sentence(T(pre[k]))}`);
  }
  if (preParts.length) add('Preoperative Assessment', preParts.join(' '));
  else if (m.structure === 'technique') add('Preoperative Assessment', missing(['preoperative assessment']));

  // Surgical technique
  const surgMap: [string, string][] = [
    ['anesthesia', 'Anesthesia'], ['positioning', 'Patient positioning'], ['prep', 'Surgical preparation'], ['approach', 'Surgical approach'],
    ['portals', 'Portals'], ['diagnostic', 'Diagnostic arthroscopy'], ['findings', 'Intraoperative findings'], ['graft', 'Graft selection and preparation'],
    ['implant', 'Implant type'], ['manufacturer', 'Implant manufacturer'], ['fixation', 'Fixation method'], ['instruments', 'Instruments'],
    ['steps', 'Main surgical steps'], ['concomitant', 'Concomitant procedures'], ['intraopAssessment', 'Intraoperative assessment'],
    ['closure', 'Wound closure'], ['immobilization', 'Postoperative immobilization'],
  ];
  const surgParts: string[] = [];
  for (const [k, label] of surgMap) if (T(surg[k])) surgParts.push(`${label}: ${asSentences(T(surg[k]))}`);
  const isTechnique = /techni/i.test(`${design} ${m.designOption} ${T(m.structure)}`);
  if (isTechnique) {
    const tech = m.technique || {};
    const tmap: [string, string][] = [['indications', 'Indications'], ['contraindications', 'Contraindications'], ['advantages', 'Advantages'], ['disadvantages', 'Disadvantages'], ['pearls', 'Pearls and pitfalls'], ['difficulties', 'Technical difficulties'], ['complications', 'Potential complications']];
    for (const [k, label] of tmap) if (T(tech[k])) surgParts.push(`${label}: ${asSentences(String(tech[k]))}`);
  }
  if (surgParts.length) add('Surgical Technique', surgParts.join(' '));
  else if (m.structure !== 'other' && !m.structure?.startsWith('Non-surgical')) add('Surgical Technique', missing(['surgical technique details (at minimum, anesthesia, positioning, approach, and main steps)']));

  // Rehabilitation
  const rehabParts: string[] = [];
  const phases = toBullets(m.rehab?.phases || '');
  if (phases.length) rehabParts.push(`The rehabilitation protocol was organized as follows: ${phases.map(sentence).join(' ')}`);
  if (T(m.rehab?.physiotherapy)) rehabParts.push(asSentences(m.rehab.physiotherapy));
  if (T(m.rehab?.returnCriteria)) rehabParts.push(asSentences(m.rehab.returnCriteria));
  if (rehabParts.length) add('Postoperative Rehabilitation', rehabParts.join(' '));
  else if (m.structure !== 'other') add('Postoperative Rehabilitation', missing(['postoperative rehabilitation protocol or a statement that no standardized protocol was used']));

  // Outcome measures
  const selectedScores = (m.scores || []).map((abbr: string) => SCORE_LIBRARY.find((sc) => sc.abbr === abbr)).filter(Boolean) as typeof SCORE_LIBRARY;
  const outcomeParts: string[] = [];
  if (selectedScores.length) {
    const defsText = selectedScores.map((sc) => `${sc.name} (${sc.abbr}; range ${sc.range}; ${sc.direction.toLowerCase()})`).join('; ');
    outcomeParts.push(`Clinical outcome measures included the ${defsText}.`);
    outcomeParts.push('The minimal clinically important difference (MCID), patient-acceptable symptom state (PASS), and substantial clinical benefit (SCB) were interpreted against published thresholds for the relevant population and procedure when such thresholds were available; these thresholds were not assumed to be universal.');
    const missingRefs = selectedScores.filter((sc) => !sc.reference).map((sc) => sc.abbr);
    if (missingRefs.length) outcomeParts.push(`[References needed: original validation studies for ${missingRefs.join(', ')} have not been inserted. Add and verify each reference before submission.]`);
  } else {
    outcomeParts.push(missing(['clinical outcome measures and their scoring properties']));
  }
  add('Clinical Outcome Measures', outcomeParts.join(' '));

  // Radiological assessment
  const radMap: [string, string][] = [
    ['views', 'Radiographic views'], ['mri', 'MRI sequences'], ['ct', 'CT protocol'], ['ultrasound', 'Ultrasound assessment'], ['equipment', 'Imaging equipment'],
    ['methods', 'Measurement methods'], ['classification', 'Radiological classification'], ['software', 'Measurement software'], ['version', 'Software version'],
    ['observers', 'Number of observers'], ['experience', 'Observer experience'], ['blinding', 'Blinding'], ['intraobserver', 'Intraobserver reliability'],
    ['interobserver', 'Interobserver reliability'], ['timing', 'Timing of assessments'], ['parameters', 'Radiological parameters'],
  ];
  const radParts: string[] = [];
  for (const [k, label] of radMap) if (T(rad[k])) radParts.push(`${label}: ${sentence(T(rad[k]))}`);
  if (radParts.length) add('Radiological Assessment', radParts.join(' '));
  else if (m.structure !== 'technique' && m.structure !== 'other') add('Radiological Assessment', missing(['radiological assessment methods, or a statement that no imaging was assessed']));

  // Definitions
  const defMap: [string, string][] = [
    ['primary', 'The primary outcome was defined as'], ['secondary', 'Secondary outcomes were defined as'], ['success', 'Treatment success was defined as'],
    ['failure', 'Treatment failure was defined as'], ['complications', 'Complications were defined as'], ['revision', 'Revision surgery was defined as'],
    ['reoperation', 'Reoperation was defined as'], ['recurrence', 'Recurrence was defined as'], ['union', 'Union was defined as'], ['delayedUnion', 'Delayed union was defined as'],
    ['nonunion', 'Nonunion was defined as'], ['malunion', 'Malunion was defined as'], ['rts', 'Return to sport was defined as'], ['mcid', 'Clinically meaningful improvement was defined as'],
  ];
  const defParts = defMap.filter(([k]) => T(defs[k])).map(([k, lead]) => sentence(`${lead} ${lowerFirst(T(defs[k]))}`));
  if (defParts.length) add('Definitions of Outcomes', defParts.join(' '));

  // Sample size
  const ss = project.sampleSize;
  const ssm = m.sampleSize || {};
  if (ss && T(ss.statement)) add('Sample Size Calculation', T(ss.statement));
  else if (ssm.retrospective) add('Sample Size Calculation', '[Missing information: retrospective precision or detectable-effect analysis has not been calculated. Open the sample size calculator before generating this section.]');
  else add('Sample Size Calculation', missing(['sample size calculation or a statement that the study was retrospective and no a priori calculation was performed']));

  // Statistical analysis
  const stParts: string[] = [];
  const software = [T(stats.software), T(stats.version) ? `version ${T(stats.version)}` : ''].filter(Boolean).join(' ');
  if (software) stParts.push(`Analyses were performed with ${software}${T(stats.packages) ? ` using ${T(stats.packages)}${T(stats.packageVersions) ? ` (${T(stats.packageVersions)})` : ''}` : ''}.`);
  else stParts.push(missing(['statistical software and version actually used for the analysis']));
  stParts.push(`Statistical significance was defined as a two-sided p<${T(stats.alpha) || '0.05'}, and ${T(stats.ci) || '95%'} confidence intervals were reported.`);
  if (T(stats.population)) stParts.push(sentence(`The analysis population comprised ${lowerFirst(T(stats.population))}`));
  if (T(stats.normality)) stParts.push(asSentences(stats.normality)); else stParts.push('Normality was assessed with the Shapiro-Wilk test and visual inspection of distributions; test selection was based on the study design, distributional assessment, and robustness considerations, not on the normality test alone.');
  if (T(stats.missing)) stParts.push(asSentences(stats.missing)); else stParts.push('Missing data were reported for each variable, and available-case analyses were used unless otherwise stated.');
  if (T(stats.multiplicity)) stParts.push(asSentences(stats.multiplicity));
  if (T(stats.adjustment)) stParts.push(asSentences(stats.adjustment));
  if (extended) stParts.push('Effect sizes and 95% confidence intervals were reported alongside p values, and statistical significance was distinguished from clinical relevance.');
  add('Statistical Analysis', stParts.join(' '));

  return blocks.join('\n\n');
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
function recruitmentSentence(project: Project): string {
  const sel = project.methods?.selection || {};
  const bits: string[] = [];
  if (T(sel.screened)) bits.push(`${T(sel.screened)} patients were screened`);
  if (T(sel.included)) bits.push(`${T(sel.included)} were included`);
  if (T(sel.analyzed)) bits.push(`${T(sel.analyzed)} were available for final analysis`);
  if (!bits.length) return '';
  return cap(bits.join(', ')) + '.';
}

function composeResults(project: Project, style: 'concise' | 'standard' | 'detailed' = 'standard', forceDetailed = false): string {
  const a = project.analysis;
  if (!a) return '[Statistical analysis required: upload a dataset and run the analysis before generating the Results section.]';
  const paras = a.narrative?.paragraphs || [];
  if (!paras.length) return '[No narrative output was returned by the statistical engine. Review the analysis tables.]';
  const nOutcomes = a.config?.outcomes?.length || 1;
  const patientPara = paras[0] || '';
  const outcomeParas = paras.slice(1, 1 + nOutcomes);
  const rest = paras.slice(1 + nOutcomes);
  const comp = rest.filter((p) => /^Complication outcomes/.test(p));
  const corr = rest.filter((p) => /^In unadjusted correlation/.test(p));
  const reg = rest.filter((p) => /^In the prespecified/.test(p));
  const surv = rest.filter((p) => /^Time-to-event/.test(p));
  const mcid = rest.filter((p) => /^Achievement of the minimal/.test(p));
  const calls = rest.filter((p) => /^(Individual paired|Distributions|Kaplan-Meier|The correlation matrix)/.test(p));

  const blocks: string[] = [];
  const rec = recruitmentSentence(project);
  const first = [rec, patientPara].filter(Boolean).join(' ');
  blocks.push(`${heading('Patient recruitment and baseline characteristics')}\n${style === 'concise' ? shortenText(first) : first}`);
  if (outcomeParas.length) {
    let body = outcomeParas.join(' ');
    if (style === 'concise') body = shortenText(body);
    blocks.push(`${heading(nOutcomes > 1 ? 'Primary and secondary outcomes' : 'Primary outcome')}\n${body}`);
  }
  if (comp.length) blocks.push(`${heading('Complications and treatment failure')}\n${style === 'concise' ? shortenText(comp.join(' ')) : comp.join(' ')}`);
  if (corr.length || reg.length || mcid.length) {
    const body = [...mcid, ...corr, ...reg].join(' ');
    blocks.push(`${heading('Additional analyses')}\n${style === 'concise' ? shortenText(body) : body}`);
  }
  if (surv.length) blocks.push(`${heading('Survival analysis')}\n${style === 'concise' ? shortenText(surv.join(' ')) : surv.join(' ')}`);
  if ((style === 'detailed' || forceDetailed) && calls.length) blocks.push(`${heading('Figures')}\n${calls.join(' ')}`);
  if (style === 'detailed' || forceDetailed) {
    const issues = a.quality?.issues || [];
    const q = issues.length
      ? `The data quality review identified ${issues.length} item(s) for attention, including missing values, range checks, or outliers. No original values were changed without researcher approval; details are recorded in the data quality report.`
      : 'The data quality review found no missing values, duplicate identifiers, out-of-range values, or zero-variance variables for the variables examined.';
    blocks.push(`${heading('Data quality and analysis notes')}\n${q} Analyses were performed with ${a.software}. All numerical statements in this section are linked to the accompanying tables and figures; exact values are reported in the tables.`);
  }
  return blocks.join('\n\n');
}

// ---------------------------------------------------------------------------
// Discussion
// ---------------------------------------------------------------------------
function composeDiscussion(project: Project, extended = false): string {
  const d = project.discussion || ({} as any);
  const a = project.analysis;
  const f = getPrimaryFinding(project);
  const s = project.study;
  const paras: string[] = [];
  const refNums = (ids: string[]) => citeList(project, ids);

  // P1: principal findings
  let p1 = '';
  if (a && f) {
    p1 = `${findingSentence(project, 'short')} `;
    if (T(project.conclusion?.notes)) p1 += sentence(T(project.conclusion.notes));
  } else {
    p1 = '[Missing information: no statistical analysis is available. The principal findings cannot be stated.]';
  }
  if (T(project.intro?.hypothesis)) p1 += ` The study hypothesis was that ${lowerFirst(T(project.intro.hypothesis))}.`;
  if (f && f.pBetween !== undefined) {
    if (Number(f.pBetween) < 0.05) {
      p1 += ` The between-group comparison was statistically significant; whether this supports the hypothesis depends on the prespecified direction and the study design, and the estimate should be interpreted with its confidence interval.`;
    } else {
      p1 += ` The between-group comparison was not statistically significant. This finding does not establish equivalence or absence of a clinically relevant difference.`;
    }
  }
  paras.push(p1.trim());

  // P2: interpretation notes
  if (T(d.notes)) paras.push(asSentences(d.notes));
  else paras.push('[Missing information: interpretation of the principal findings. Add short notes about likely explanations, including surgical, patient, or rehabilitation factors.]');

  // Literature comparison paragraphs
  const litRefs = (project.references || []).filter((r) => (d.selectedRefs || []).includes(r.id));
  if (litRefs.length) {
    for (const r of litRefs) {
      const num = citeNumber(project, r.id);
      if (!num) continue;
      const ev = r.evidence || {};
      const lead = `${r.authors.split(',')[0] || 'The authors'}${r.year ? ` (${r.year})` : ''}`;
      const design = T(ev.design) ? `a ${lowerFirst(T(ev.design))}` : 'a study';
      let p = `In ${design}${T(ev.sampleSize) ? ` of ${T(ev.sampleSize)}` : ''}, ${lead} ${T(ev.findings) ? `reported that ${lowerFirst(T(ev.findings))}` : 'addressed a related question'} [${num}].`;
      if (!T(ev.findings)) p += ` [The main finding has not been extracted from this article. Record it in the evidence matrix before using this comparison.]`;
      if (f) {
        p += ` The present ${f.label} result (${f.diff !== undefined && f.pBetween !== undefined ? `difference in change ${Number(f.diff).toFixed(1)} points, 95% CI ${Number(f.diffLow).toFixed(1)} to ${Number(f.diffHigh).toFixed(1)}, ${fmtP(f.pBetween)}` : `mean change ${Number(f.change).toFixed(1)} points, 95% CI ${Number(f.ciLow).toFixed(1)} to ${Number(f.ciHigh).toFixed(1)}, ${fmtP(f.pPaired)}`}) can be compared with this study only if the populations, interventions, outcome instruments, and follow-up intervals are sufficiently similar.`;
      }
      if (T(ev.limitations)) p += ` The authors' reported limitations include ${lowerFirst(T(ev.limitations))}.`;
      paras.push(p);
      if (extended) paras.push(`[Verification note: ${T(ev.sourceLevel) || 'source level not recorded'}${T(ev.sourceLocation) ? `; source location: ${T(ev.sourceLocation)}` : ''}. Numerical comparisons should be checked against the source article before submission.]`);
    }
  } else {
    paras.push('[Missing information: no clinical articles are selected for comparison. Upload up to 15 relevant articles in this module, extract their findings, and select them here. The manuscript must not cite prior clinical results that are not available for verification.]');
  }

  // Clinical implications / uncertainties
  const imp: string[] = [];
  if (T(d.clinicalImplications)) imp.push(asSentences(d.clinicalImplications));
  else imp.push('[Missing information: clinical implications and their strength relative to the study design.]');
  if (T(d.uncertainties)) imp.push(asSentences(d.uncertainties));
  paras.push(imp.join(' '));

  if (extended) {
    paras.push('The interpretation above distinguishes the observed associations from proposed explanations. The cross-sectional or retrospective elements of the design, residual confounding, and measurement limitations should be considered before these findings are applied to clinical decisions.');
  }
  return paras.join('\n\n');
}

// ---------------------------------------------------------------------------
// Strengths and limitations
// ---------------------------------------------------------------------------
function composeStrengths(project: Project): string {
  const sel = (project.strengths?.candidates || []).filter((c) => c.selected);
  const strengths = sel.filter((c) => c.id.startsWith('s_'));
  const limits = sel.filter((c) => c.id.startsWith('l_'));
  const paras: string[] = [];
  if (strengths.length) {
    let p = 'This study has several strengths. ';
    p += strengths.map((c, idx) => `${idx === 0 ? 'First' : idx === 1 ? 'Second' : idx === 2 ? 'Third' : `Another strength`}, ${lowerFirst(c.text.replace(/\.$/, ''))}${c.explanation ? ` (${lowerFirst(c.explanation.replace(/\.$/, ''))})` : ''}.`).join(' ');
    paras.push(p);
  } else paras.push('[Missing information: no study strengths are selected.]');
  if (limits.length) {
    let p = 'Several limitations should be considered. ';
    p += limits.map((c, idx) => `${idx === 0 ? 'First' : idx === 1 ? 'Second' : idx === 2 ? 'Third' : 'In addition'}, ${lowerFirst(c.text.replace(/\.$/, ''))}${c.explanation ? ` ${sentence(c.explanation)}` : ''}`).join(' ');
    paras.push(p);
  } else paras.push('[Missing information: no study limitations are selected. At least one limitation relevant to the design should be considered.]');
  return paras.join('\n\n');
}

// ---------------------------------------------------------------------------
// Conclusion
// ---------------------------------------------------------------------------
function composeConclusion(project: Project, forceExtended = false): string {
  const c = project.conclusion || ({} as any);
  const f = getPrimaryFinding(project);
  const s = project.study;
  const length = forceExtended ? 'extended' : c.length || 'standard';
  if (!f) return '[Missing information: statistical analysis is required before a conclusion can be written.]';
  const intervention = T(s.intervention) || 'The intervention';
  const path = T(s.pathology) || 'the study population';
  const design = T(s.design) || 'study';
  let one = '';
  if (f.diff !== undefined && f.pBetween !== undefined) {
    if (Number(f.pBetween) < 0.05) {
      const better = Number(f.diff) < 0 ? f.groupA : f.groupB;
      one = `In this ${lowerFirst(design)}, ${better} was associated with a larger mean change in ${f.label} than ${Number(f.diff) < 0 ? f.groupB : f.groupA} (difference in change ${Number(f.diff).toFixed(1)} points, 95% CI ${Number(f.diffLow).toFixed(1)} to ${Number(f.diffHigh).toFixed(1)}; ${fmtP(f.pBetween)}).`;
    } else {
      one = `In this ${lowerFirst(design)}, no statistically significant difference in ${f.label} change was observed between groups (difference ${Number(f.diff).toFixed(1)} points, 95% CI ${Number(f.diffLow).toFixed(1)} to ${Number(f.diffHigh).toFixed(1)}; ${fmtP(f.pBetween)}); this result does not establish equivalence.`;
    }
  } else {
    one = `Among ${f.n ?? 'the included'} patients, ${f.label} changed from ${Number(f.preMean).toFixed(1)} to ${Number(f.postMean).toFixed(1)} after ${lowerFirst(intervention)} (mean change ${Number(f.change).toFixed(1)} points, 95% CI ${Number(f.ciLow).toFixed(1)} to ${Number(f.ciHigh).toFixed(1)}; ${fmtP(f.pPaired)}).`;
  }
  if (length === 'one') return one;
  let standard = one;
  if (T(c.notes)) standard += ' ' + sentence(T(c.notes));
  else standard += ` These findings apply to ${path} treated in a ${lowerFirst(design)} setting and should be interpreted within the study's limitations.`;
  if (length === 'standard') return standard;
  let extended = standard + ` The primary outcome was ${f.label}, and the estimate of change was ${Number(f.change).toFixed(1)} points (95% CI ${Number(f.ciLow).toFixed(1)} to ${Number(f.ciHigh).toFixed(1)}).`;
  extended += ' The observational comparison should not be interpreted as evidence of causality. Residual confounding, selection effects, and the limits of the available follow-up should be considered. Prospective studies with prespecified outcomes and adequate power are needed to confirm these findings and to define which patients are most likely to benefit.';
  return extended;
}

// ---------------------------------------------------------------------------
// Abstract and keywords
// ---------------------------------------------------------------------------
export function generateKeywords(project: Project): string[] {
  const s = project.study;
  const m = project.methods || {};
  const out: string[] = [];
  const add = (x: string) => { const v = T(x); if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v); };
  add(T(s.design).replace(/^Retrospective |^Prospective /, '').replace(/ cohort$/i, ' cohort'));
  const path = T(s.pathology);
  if (path) add(path.length > 60 ? 'Knee joint' : path);
  if (/acl|anterior cruciate/i.test(`${path} ${s.intervention} ${s.title}`)) { add('Anterior cruciate ligament'); add('Anterior cruciate ligament reconstruction'); }
  const abbr = T(s.primaryOutcome).match(/\b(IKDC|KOOS|Lysholm|ACL-RSI|ASES|HOOS|KOOS-12|WOMAC|VAS|NRS|SF-36|SF-12|EQ-5D|PROMIS)\b/i);
  if (abbr) add(abbr[1].toUpperCase() === 'ACL-RSI' ? 'ACL-RSI' : abbr[1]);
  const selectedScores = (m.scores || []).slice(0, 3);
  for (const sc of selectedScores) { const def = SCORE_LIBRARY.find((x) => x.abbr === sc); if (def) add(def.abbr === 'IKDC' ? 'IKDC' : def.abbr); }
  if (/remnant/i.test(`${s.intervention} ${s.title}`)) add('Remnant preservation');
  add('Patient-reported outcome');
  add('Orthopaedic surgery');
  return out.slice(0, 8);
}

export function generateTitles(project: Project): string[] {
  const s = project.study;
  const f = getPrimaryFinding(project);
  const intervention = T(s.intervention) || 'Surgical treatment';
  const path = T(s.pathology) || 'orthopaedic disease';
  const design = T(s.design) || 'retrospective study';
  const designShort = design.replace(/^Retrospective /, 'retrospective ').replace(/^Prospective /, 'prospective ');
  const out: string[] = [];
  const add = (x: string) => { const v = x.replace(/\s+/g, ' ').replace(/\.$/, '').trim(); if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v); };
  if (T(s.title)) add(T(s.title));
  add(`${cap(intervention)} for ${lowerFirst(path)}: a ${designShort}`);
  add(`${intervention} and ${T(s.primaryOutcome) || 'clinical outcomes'} in ${path}: a ${designShort}`);
  if (f && f.pBetween !== undefined && Number(f.pBetween) < 0.05) {
    const better = Number(f.diff) < 0 ? f.groupA : f.groupB;
    add(`Greater improvement in ${f.label} with ${better}: a ${designShort}`);
  }
  add(`Clinical outcomes after ${lowerFirst(intervention)} for ${lowerFirst(path)}: a ${designShort} with ${T(project.methods?.general?.meanFollowUp) || 'follow-up'} follow-up`);
  add(`${T(s.primaryOutcome) || 'Patient-reported outcomes'} after ${lowerFirst(intervention)}: a ${designShort}`);
  return out.slice(0, 5);
}

function firstSentences(text: string, count: number): string {
  const sents = (text || '').replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+["”)]?|$)/g) || [];
  return sents.map((s) => s.trim()).filter((s) => s && !/^[A-Z ]{4,}$/.test(s)).slice(0, count).join(' ');
}

function numericSentences(paras: string[], max: number): string {
  const sents: string[] = [];
  for (const p of paras) {
    const ss = p.replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+["”)]?|$)/g) || [];
    for (const s of ss) {
      const t = s.trim();
      if (!t) continue;
      if (/(Table|Figure)\s+\d|shown in|summarized in/i.test(t) && !/\d\.\d|p[<=>]/.test(t)) continue;
      if (/\d/.test(t)) sents.push(t);
      if (sents.length >= max) break;
    }
    if (sents.length >= max) break;
  }
  return sents.join(' ');
}

function composeAbstract(project: Project, forceExtended = false): string {
  const a = project.analysis;
  if (!a) return '[Statistical analysis required: run the analysis before generating the abstract.]';
  const cfg = project.abstract || ({} as any);
  const s = project.study;
  const format = cfg.format || 'formatA';
  const intro = project.sections.introduction?.content || '';
  const methods = project.sections.methods?.content || '';
  const results = project.sections.results?.content || '';
  const conclusion = project.sections.conclusion?.content || '';
  const f = getPrimaryFinding(project);
  const introS = firstSentences(intro, 2);
  const aimS = T(project.intro?.objectives) || T(s.question) || '';
  const background = introS || '[Missing information: introduction background.]';
  const purpose = aimS ? sentence(/^to\b/i.test(aimS) ? `The purpose of this study was to ${lowerFirst(aimS)}` : aimS) : '[Missing information: study purpose.]';
  const n = a.n;
  const groupsText = a.groups?.length ? a.groups.join(' and ') : 'the study groups';
  const designText = T(s.design) || 'study';
  let methodsText = `In this ${lowerFirst(designText)}, ${n} patients were analyzed (${groupsText}). The primary outcome was ${T(s.primaryOutcome) || (project.analysis?.config?.outcomes?.[0]?.label ?? 'the primary outcome')}. `;
  const fup = T(project.methods?.general?.meanFollowUp) || T(project.methods?.general?.followUpPeriod);
  if (fup) methodsText += `Follow-up was ${lowerFirst(fup)}. `;
  const statBits: string[] = [];
  if (a.software) statBits.push(a.software.split(';').slice(0, 1).join(''));
  methodsText += 'Group comparisons and paired analyses were performed with two-sided tests and 95% confidence intervals.';
  if (T(project.methods?.statistics?.software)) methodsText = methodsText.replace('Group comparisons', `Analyses were performed with ${T(project.methods.statistics.software)}${T(project.methods.statistics.version) ? ` version ${T(project.methods.statistics.version)}` : ''}. Group comparisons`);
  let resultsText = numericSentences(a.narrative?.paragraphs || [], forceExtended ? 7 : 5);
  if (!resultsText) resultsText = '[Missing information: numerical results are not available.]';
  else if (f && Number(f.pBetween) !== undefined && f.pBetween !== null && !/difference/i.test(resultsText)) resultsText += ` ${findingSentence(project, 'short')}`;
  const conclusionText = firstSentences(conclusion, forceExtended ? 3 : 2) || '[Missing information: conclusion.]';
  const loe = T(s.loe) || '[Level of evidence not stated]';
  const kw = (cfg.keywords?.length ? cfg.keywords : generateKeywords(project)).join(', ');

  let body = '';
  if (format === 'unstructured') {
    body = `${background} ${purpose} ${methodsText} ${resultsText} ${conclusionText}`;
  } else if (format === 'formatB') {
    body = `Background: ${background}\n\nObjectives: ${purpose}\n\nMethods: ${methodsText.trim()}\n\nResults: ${resultsText.trim()}\n\nConclusions: ${conclusionText.trim()}`;
  } else if (format === 'formatC') {
    body = `Purpose: ${purpose}\n\nMethods: ${methodsText.trim()}\n\nResults: ${resultsText.trim()}\n\nConclusion: ${conclusionText.trim()}\n\nLevel of Evidence: ${loe}`;
  } else {
    body = `Background: ${background}\n\nPurpose: ${purpose}\n\nStudy Design: ${sentence(designText)}\n\nMethods: ${methodsText.trim()}\n\nResults: ${resultsText.trim()}\n\nConclusion: ${conclusionText.trim()}\n\nLevel of Evidence: ${loe}`;
  }
  body += `\n\nKeywords: ${kw || '[Keywords not generated]'}`;
  const maxWords = Math.max(80, Number(forceExtended ? Number(cfg.maxWords || 300) * 1.25 : cfg.maxWords || 300));
  let fitted = fitWords(body, maxWords);
  const maxChars = Number(cfg.maxCharacters || 0);
  if (maxChars > 0) {
    let guard = 0;
    while (fitted.length > maxChars && guard++ < 60) {
      const next = fitWords(fitted, wordCount(fitted) - 8);
      if (next === fitted) break;
      fitted = next;
    }
  }
  return fitted;
}

function composeAbstractWithGap(project: Project): string {
  const required = CORE_APPROVAL_KEYS;
  const missingKeys = required.filter((k) => !project.sections[k]?.approved);
  if (missingKeys.length) return `[Abstract locked: approve all core sections before generating the abstract. Pending: ${missingKeys.join(', ')}.]`;
  return composeAbstract(project, false);
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------
export function composeSection(
  project: Project,
  section: SectionKey,
  action: ComposerAction = 'generate',
  options?: { style?: string; variant?: number; [key: string]: any },
): string {
  const current = project.sections?.[section]?.content || '';
  if (action === 'improve' && current.trim()) return improveText(current);
  if (action === 'shorten' && current.trim()) return shortenText(current);
  const extended = action === 'expand';
  const variant = action === 'regenerate' || (options?.variant || 0) % 2 === 1;

  let out = '';
  switch (section) {
    case 'introduction': out = composeIntroduction(project, extended, variant); break;
    case 'methods': out = composeMethods(project, extended); break;
    case 'results': {
      const style = (extended ? 'detailed' : (options?.style as any) || (project as any).results?.style || 'standard') as 'concise' | 'standard' | 'detailed';
      out = composeResults(project, style, extended);
      break;
    }
    case 'discussion': out = composeDiscussion(project, extended); break;
    case 'strengths': out = composeStrengths(project); break;
    case 'conclusion': out = composeConclusion(project, extended || options?.length === 'extended'); break;
    case 'abstract':
      if (action === 'generate' || action === 'regenerate' || action === 'expand') {
        const missingKeys = CORE_APPROVAL_KEYS.filter((k) => !project.sections[k]?.approved);
        if (missingKeys.length) { out = `[Abstract locked: approve all core sections before generating the abstract. Pending: ${missingKeys.join(', ')}.]`; break; }
      }
      out = composeAbstract(project, extended);
      break;
  }
  if (action === 'regenerate' && variant) {
    out = out.replace(/^We therefore examined/m, 'In this study, we examined').replace(/^Several treatment options are available, but important limitations remain\./, 'Current treatment options provide benefit in selected patients, although limitations persist.');
  }
  return out;
}

export function manuscriptOrderText(project: Project): { key: SectionKey; label: string; content: string }[] {
  const labels: Record<SectionKey, string> = { introduction: 'Introduction', methods: 'Patients and Methods', results: 'Results', discussion: 'Discussion', strengths: 'Strengths and Limitations', conclusion: 'Conclusion', abstract: 'Abstract' };
  return SECTION_ORDER.map((key) => ({ key, label: labels[key], content: project.sections[key]?.content || '' }));
}

export function extractReferencesFromText(project: Project, section: SectionKey): { cited: number[]; missing: number[] } {
  const text = project.sections?.[section]?.content || '';
  const nums = Array.from(new Set((text.match(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g) || []).flatMap((m) => {
    const inner = m.slice(1, -1);
    const out: number[] = [];
    for (const part of inner.split(',')) {
      const range = part.trim().split(/[–-]/).map((x) => Number(x.trim()));
      if (range.length === 2 && range.every((x) => Number.isFinite(x))) { for (let i = range[0]; i <= range[1]; i++) out.push(i); }
      else if (Number.isFinite(range[0])) out.push(range[0]);
    }
    return out;
  }))).sort((a, b) => a - b);
  return { cited: nums, missing: nums.filter((n) => n < 1 || n > (project.references || []).length) };
}

export function wordCountOf(text: string): number {
  return wordCount(text);
}
