import type { Project, SectionKey } from './types';
import { AI_PHRASES, CORE_APPROVAL_KEYS, SECTION_LABELS, SECTION_ORDER, guidelineForDesign } from './constants';
import { CHECKLISTS, type ChecklistItem } from './checklists';
import { fmtP, getPrimaryFinding } from './composer';

export type IssueSeverity = 'error' | 'warning' | 'info' | 'pass';
export interface ReviewItem { severity: IssueSeverity; message: string; section?: string; }
export interface ReviewGroup { id: string; title: string; items: ReviewItem[]; }
export interface ReviewResult {
  generatedAt: string;
  score: number;
  counts: { errors: number; warnings: number; passed: number; info: number };
  groups: ReviewGroup[];
  guideline: { id: string; name: string; version: string; appliesTo: string };
  checklist: ChecklistResult[];
  checklistCounts: Record<string, number>;
  wordCount: number;
}

export interface ChecklistResult extends ChecklistItem { status: 'completed' | 'incomplete' | 'verify' | 'na'; evidence?: string; }

export type ChecklistStatus = 'completed' | 'incomplete' | 'verify' | 'na';

const ALL_TEXT = (project: Project): string => {
  const s = project.study;
  const declarations = [s.funding, s.conflicts, s.dataAvailability, s.registration, s.acknowledgments, s.aiDisclosure].filter(Boolean).join(' ');
  return [...SECTION_ORDER.map((k) => project.sections[k]?.content || ''), s.title, s.question, declarations, project.abstract?.keywords?.join(' ') || ''].join('\n\n');
};

function sectionText(project: Project, key: SectionKey): string {
  return project.sections?.[key]?.content || '';
}

function corpusFor(project: Project, sections: SectionKey[]): string {
  return sections.map((k) => sectionText(project, k)).join('\n\n');
}

function findNumber(text: string, patterns: RegExp[]): number | null {
  for (const p of patterns) {
    const m = text.match(p);
    if (m) { const n = Number(m[1]); if (Number.isFinite(n)) return n; }
  }
  return null;
}

function sentencesOf(text: string): string[] {
  return (text || '').replace(/\s+/g, ' ').match(/[^.!?]+(?:[.!?]+["”)]?|$)/g)?.map((s) => s.trim()).filter(Boolean) || [];
}

function pValueIn(text: string, label?: string): number | null {
  if (!label) return null;
  const re = new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^.]*?p\\s*(<|=|>)\\s*(0?\\.\\d+)`, 'i');
  const m = text.match(re);
  if (!m) return null;
  if (m[1] === '<') return 0.0005;
  return Number(m[2]);
}

function citedNumbers(text: string): number[] {
  const nums = new Set<number>();
  for (const m of text.match(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g) || []) {
    for (const part of m.slice(1, -1).split(',')) {
      const r = part.trim().split(/[–-]/).map((x) => Number(x.trim()));
      if (r.length === 2 && r.every(Number.isFinite)) for (let i = r[0]; i <= r[1]; i++) nums.add(i);
      else if (Number.isFinite(r[0])) nums.add(r[0]);
    }
  }
  return Array.from(nums).sort((a, b) => a - b);
}

export function runReview(project: Project): ReviewResult {
  const a = project.analysis;
  const f = getPrimaryFinding(project);
  const sections = project.sections;
  const all = ALL_TEXT(project);
  const consistency: ReviewItem[] = [];
  const methodology: ReviewItem[] = [];
  const language: ReviewItem[] = [];
  const references: ReviewItem[] = [];

  // ---- Scientific consistency ----
  const overall = [sectionText(project, 'introduction'), sectionText(project, 'methods'), sectionText(project, 'results'), sectionText(project, 'discussion'), sectionText(project, 'strengths'), sectionText(project, 'conclusion')].join('\n');
  const abs = sectionText(project, 'abstract');
  if (a) {
    const nResults = findNumber(overall, [/A total of (\d+) patients were included/i, /(\d+) patients were included in the analysis/i, /Among (\d+) patients/i]);
    const nAbstract = findNumber(abs, [/A total of (\d+) patients were included/i, /(\d+) patients were analyzed/i, /Among (\d+) patients/i]);
    if (nResults !== null && nResults !== a.n) consistency.push({ severity: 'error', message: `Results text reports n=${nResults}, but the current analysis includes n=${a.n}. Regenerate or update the Results section.`, section: 'Results' });
    else if (nResults !== null && nResults === a.n) consistency.push({ severity: 'pass', message: `The Results section reports the same sample size as the analysis (n=${a.n}).`, section: 'Results' });
    if (nAbstract !== null && nAbstract !== a.n) consistency.push({ severity: 'error', message: `The Abstract reports n=${nAbstract}, but the analysis includes n=${a.n}.`, section: 'Abstract' });
    else if (nAbstract !== null) consistency.push({ severity: 'pass', message: `The Abstract sample size matches the analysis (n=${nAbstract}).`, section: 'Abstract' });
    if (nAbstract === null && abs) consistency.push({ severity: 'warning', message: 'The Abstract does not state the analyzed sample size in a recognizable form.', section: 'Abstract' });

    if (f && f.change !== undefined) {
      const changeStr = Number(f.change).toFixed(1);
      const pStr = fmtP(f.pPaired).replace('p', '');
      const resHasChange = new RegExp(`(mean change|change) ${changeStr.replace('.', '\\.')}`, 'i').test(sectionText(project, 'results')) || new RegExp(`${changeStr.replace('.', '\\.')}\\s*\\(`, 'i').test(sectionText(project, 'results'));
      if (!resHasChange) consistency.push({ severity: 'warning', message: `The current primary-outcome mean change (${changeStr} points) was not found in the Results text. Regenerate Results after changing the analysis.`, section: 'Results' });
      else consistency.push({ severity: 'pass', message: `The primary-outcome mean change in Results matches the current analysis (${changeStr} points).`, section: 'Results' });
      const absHasChange = new RegExp(changeStr.replace('.', '\\.')).test(abs) || new RegExp(Number(f.postMean).toFixed(1).replace('.', '\\.')).test(abs);
      if (abs && !absHasChange) consistency.push({ severity: 'warning', message: `The Abstract does not contain a numerical value from the current primary-outcome finding (${changeStr} points).`, section: 'Abstract' });
      else if (abs && absHasChange) consistency.push({ severity: 'pass', message: 'The Abstract contains the primary-outcome numerical result from the current analysis.', section: 'Abstract' });
    }
    if (f && f.pBetween !== undefined) {
      const pRun = pValueIn(sectionText(project, 'results'), f.label);
      if (pRun !== null && Math.abs(pRun - (f.pBetween < 0.001 ? 0.0005 : f.pBetween)) > 0.002) {
        consistency.push({ severity: 'error', message: `The p value reported for ${f.label} in Results (${pRun}) differs from the current analysis (${fmtP(f.pBetween)}).`, section: 'Results' });
      }
    }
    const groupsInResults = (a.groups || []).every((g: string) => sectionText(project, 'results').includes(g) || sectionText(project, 'methods').includes(g));
    if (!groupsInResults) consistency.push({ severity: 'error', message: 'One or more group names from the current analysis do not appear in the manuscript text.', section: 'Methods / Results' });
    if ((a.config?.outcomes?.length || 0) > 0) {
      const primaryLabel = a.config.outcomes[0].label || a.config.outcomes[0].post;
      const mentioned = (sectionText(project, 'abstract') + sectionText(project, 'results') + sectionText(project, 'conclusion')).toLowerCase().includes(String(primaryLabel).toLowerCase());
      if (!mentioned) consistency.push({ severity: 'warning', message: `The primary outcome (${primaryLabel}) is not clearly identified in the Abstract, Results, and Conclusion.` });
    }
  } else {
    consistency.push({ severity: 'warning', message: 'No statistical analysis is stored. Numerical consistency cannot be verified.' });
  }
  if (/p\s*=\s*0\.000\b/i.test(all)) consistency.push({ severity: 'error', message: 'The manuscript contains "p = 0.000". Report "p<0.001" instead.' });
  if (CORE_APPROVAL_KEYS.every((k) => sections[k]?.approved)) consistency.push({ severity: 'pass', message: 'All core manuscript sections are approved.' });
  else consistency.push({ severity: 'warning', message: `Sections awaiting approval: ${CORE_APPROVAL_KEYS.filter((k) => !sections[k]?.approved).map((k) => SECTION_LABELS[k]).join(', ')}.` });
  for (const k of SECTION_ORDER) {
    if (!sections[k]?.content?.trim()) consistency.push({ severity: k === 'abstract' ? 'warning' : 'error', message: `${SECTION_LABELS[k]} has no text.`, section: SECTION_LABELS[k] });
  }
  if (!f && sections.conclusion?.content?.trim()) consistency.push({ severity: 'warning', message: 'A conclusion exists, but no statistical analysis is available to verify it.' });
  if (f && f.pBetween !== undefined && Number(f.pBetween) >= 0.05) {
    const concl = sectionText(project, 'conclusion');
    if (/\b(superior|better than|more effective|equivalent|no difference)\b/i.test(concl) && !/not (establish|prove|demonstrate) equivalence/i.test(concl)) {
      consistency.push({ severity: 'error', message: 'The Conclusion appears to claim superiority or equivalence despite a nonsignificant between-group comparison.', section: 'Conclusion' });
    } else if (/\b(no statistically significant|not statistically significant|did not differ significantly)\b/i.test(concl)) {
      consistency.push({ severity: 'pass', message: 'The Conclusion describes the nonsignificant between-group result without claiming equivalence.', section: 'Conclusion' });
    }
  }
  if (f && f.pBetween !== undefined && Number(f.pBetween) < 0.05) {
    const concl = sectionText(project, 'conclusion');
    if (/\b(caused?|proves?|confirms?)\b/i.test(concl)) consistency.push({ severity: 'error', message: 'The Conclusion contains causal or definitive language that an observational comparison cannot support.', section: 'Conclusion' });
  }
  const aims = `${project.study.question} ${project.intro?.objectives || ''}`.toLowerCase();
  const conclText = sectionText(project, 'conclusion').toLowerCase();
  if (aims.trim() && conclText.trim()) {
    const keyTerm = (project.analysis?.config?.outcomes?.[0]?.label || project.study.primaryOutcome || '').toLowerCase().split(/\s+/)[0];
    if (keyTerm && keyTerm.length > 2 && !conclText.includes(keyTerm)) consistency.push({ severity: 'warning', message: 'The Conclusion may not directly address the primary outcome or research question. Check that it answers the aim.', section: 'Conclusion' });
    else consistency.push({ severity: 'pass', message: 'The Conclusion refers to the primary outcome or research question.', section: 'Conclusion' });
  }

  // ---- Reference integrity ----
  const refs = project.references || [];
  if (!refs.length) references.push({ severity: 'warning', message: 'No references have been added. Statements that require support must be flagged before submission.' });
  for (const k of [...SECTION_ORDER, 'abstract' as SectionKey]) {
    const nums = citedNumbers(sectionText(project, k));
    const missing = nums.filter((n) => n < 1 || n > refs.length);
    if (missing.length) references.push({ severity: 'error', message: `${SECTION_LABELS[k]} cites reference number(s) ${missing.join(', ')} with no matching reference entry.`, section: SECTION_LABELS[k] });
  }
  const citedAll = new Set<number>();
  for (const k of SECTION_ORDER) for (const n of citedNumbers(sectionText(project, k))) citedAll.add(n);
  const uncited = refs.map((r, i) => ({ r, n: i + 1 })).filter(({ n }) => !citedAll.has(n));
  if (uncited.length) references.push({ severity: 'info', message: `Uncited references: ${uncited.map((u) => `[${u.n}] ${u.r.authors.split(',')[0]} ${u.r.year}`).join('; ')}.` });
  else if (refs.length) references.push({ severity: 'pass', message: `All ${refs.length} references are cited at least once in the manuscript.` });
  const incomplete = refs.map((r, i) => ({ r, n: i + 1 })).filter(({ r }) => !r.authors || !r.title || !r.journal || !r.year);
  if (incomplete.length) references.push({ severity: 'warning', message: `References with missing bibliographic fields: ${incomplete.map((u) => `[${u.n}]`).join(', ')}.` });
  const unverified = refs.map((r, i) => ({ r, n: i + 1 })).filter(({ r }) => !r.verified);
  if (unverified.length) references.push({ severity: 'info', message: `References not yet verified against a bibliographic source: ${unverified.map((u) => `[${u.n}]`).join(', ')}.` });
  const seen = new Map<string, number>();
  for (let i = 0; i < refs.length; i++) {
    const key = (refs[i].doi || refs[i].title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!key) continue;
    if (seen.has(key)) references.push({ severity: 'warning', message: `Possible duplicate references: [${seen.get(key)}] and [${i + 1}].` });
    else seen.set(key, i + 1);
  }
  if (refs.length && !unverified.length && !incomplete.length) references.push({ severity: 'pass', message: 'All references have complete core fields and are marked as verified.' });
  for (const r of refs) {
    if (r.evidence && !r.evidence.verified && (project.discussion?.selectedRefs || []).includes(r.id)) {
      references.push({ severity: 'warning', message: `Evidence extracted from reference [${refs.indexOf(r) + 1}] has not been verified against the source article.` });
    }
  }

  // ---- Methodology ----
  if (!project.study.design) methodology.push({ severity: 'error', message: 'Study design is not stated in Study Information.' });
  else methodology.push({ severity: 'pass', message: `Study design is stated: ${project.study.design}.` });
  if (!project.study.loe) methodology.push({ severity: 'warning', message: 'Level of evidence is not stated.' });
  if (!project.study.primaryOutcome && !project.methods?.definitions?.primary) methodology.push({ severity: 'warning', message: 'The primary outcome is not clearly defined.' });
  else methodology.push({ severity: 'pass', message: 'A primary outcome is identified.' });
  if (!project.sampleSize?.statement && !(project.methods?.sampleSize?.retrospective && a)) methodology.push({ severity: 'warning', message: 'No sample size or detectable-effect statement is stored. Complete the calculator in Patients and Methods.' });
  else methodology.push({ severity: 'pass', message: 'A sample size or detectable-effect statement is available.' });
  if (!project.isDemo) {
    const e = project.methods?.ethics || {};
    if (!e.committee && !e.irb) methodology.push({ severity: 'error', message: 'Ethics approval details are missing. Do not submit without verified approval information.', section: 'Methods' });
    else methodology.push({ severity: 'pass', message: 'Ethics approval information is recorded in the Methods builder.' });
  }
  if (!project.methods?.statistics?.software) methodology.push({ severity: 'warning', message: 'Statistical software is not stated. Report the software actually used for the analysis.' });
  if (a && Number(a.quality?.missingCells || 0) > 0) {
    if (!/missing/i.test(sectionText(project, 'methods') + sectionText(project, 'results'))) methodology.push({ severity: 'warning', message: 'The dataset contains missing values, but the manuscript does not describe how they were handled.' });
    else methodology.push({ severity: 'info', message: `The dataset has ${a.quality.missingCells} missing cells. Confirm that missing-data handling is reported consistently.` });
  }
  if (a && (a.config?.outcomes?.length || 0) > 1 && !project.methods?.statistics?.multiplicity) methodology.push({ severity: 'warning', message: 'Multiple outcomes were tested, but no multiplicity strategy is described. State whether secondary analyses are exploratory.' });
  if (a && a.regression?.warnings?.length) for (const w of a.regression.warnings) methodology.push({ severity: 'warning', message: `Regression diagnostics: ${w}` });
  if (a?.survival && (a.survival.hr === null || a.survival.hr === undefined)) methodology.push({ severity: 'info', message: 'The Cox model was not estimable (for example, too few events). The manuscript should state this rather than reporting a hazard ratio.' });
  if (a && (project.study.design || '').toLowerCase().includes('retrospective') && !a.regression && !(project.methods?.retrospective?.confounders)) methodology.push({ severity: 'warning', message: 'Potential confounding in this retrospective comparison is not addressed by regression or a stated confounder list.' });
  const designL = (project.study.design || '').toLowerCase();
  if (/random/.test(designL) && !/randomi/i.test(sectionText(project, 'methods'))) methodology.push({ severity: 'warning', message: 'The design is labeled as randomized, but the Methods text does not describe randomization.' });
  if (/techni/.test(designL) && !/surgical technique/i.test(sectionText(project, 'methods'))) methodology.push({ severity: 'warning', message: 'The study is a technique report, but no surgical technique description was found.' });
  if (project.analysisConfig?.eventVar && !a?.survival) methodology.push({ severity: 'info', message: 'A time-to-event variable was selected, but no survival analysis output is stored.' });

  // ---- Language ----
  const lower = all.toLowerCase();
  const foundPhrases = AI_PHRASES.filter((p) => lower.includes(p.toLowerCase()));
  if (foundPhrases.length) language.push({ severity: 'warning', message: `Generic AI-style expressions found: ${foundPhrases.map((p) => `"${p.trim()}"`).join(', ')}. Replace them with plain scientific wording.` });
  else if (all.trim()) language.push({ severity: 'pass', message: 'No phrases from the workstation’s generic AI-expression list were detected.' });
  const emDashes = (all.match(/\u2014/g) || []).length;
  if (emDashes > 3) language.push({ severity: 'info', message: `${emDashes} em dashes were found. Use them sparingly.` });
  const longSents = SECTION_ORDER.flatMap((k) => sentencesOf(sectionText(project, k)).map((s) => ({ k, s }))).filter(({ s }) => s.split(/\s+/).length > 45);
  if (longSents.length) language.push({ severity: 'info', message: `${longSents.length} sentence(s) exceed 45 words. Consider splitting them for readability.` });
  const sents = new Map<string, number>();
  for (const s of sentencesOf(all)) {
    const norm = s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    if (norm.length > 45) sents.set(norm, (sents.get(norm) || 0) + 1);
  }
  const repeated = Array.from(sents.entries()).filter(([, c]) => c > 1).map(([s]) => s);
  if (repeated.length) language.push({ severity: 'warning', message: `${repeated.length} sentence(s) are repeated verbatim across the manuscript.` });
  const repeatedOpen = SECTION_ORDER.flatMap((k) => sentencesOf(sectionText(project, k)).filter((s) => /^(These findings|This study|The present study|In this study)/i.test(s)).map((s) => ({ k, s })));
  if (repeatedOpen.length > 3) language.push({ severity: 'info', message: `${repeatedOpen.length} sentences begin with a similar "This study / These findings" construction. Vary openings where it improves clarity.` });
  if (/\bvery\s+\w+|\bextremely\s+\w+|\bremarkably\b|\bnovel and innovative\b/gi.test(all)) language.push({ severity: 'info', message: 'Intensifying adjectives (very, extremely, remarkably) were found. Keep adjectives only where they carry information.' });
  if (/\b(proves?|proven|definitively|certainly)\b/i.test(all)) language.push({ severity: 'warning', message: 'Definitive or absolute wording (proves, proven, definitively) was found. Scientific claims should match the design and precision of the estimates.' });
  if (/\b(significant|significantly)\b/i.test(all) && !/clinically (important|meaningful|significant)|clinical (importance|relevance)|MCID|minimal clinically important/i.test(all)) language.push({ severity: 'info', message: 'Statistical significance is discussed, but clinical significance is not clearly distinguished. Add an explicit statement about clinical relevance.' });
  if (!language.some((i) => i.severity === 'warning' || i.severity === 'info') && all.trim()) language.push({ severity: 'pass', message: 'No language warnings from the automated checks were detected.' });

  // ---- Reporting checklist ----
  const gid = project.review?.checklistId || guidelineForDesign(project.study.design || '');
  const guideline = CHECKLISTS[gid] || CHECKLISTS.strobe;
  const checklist = buildChecklist(project, gid);
  const checklistCounts = countStatuses(checklist);
  const autoFailed = checklist.filter((c) => c.status === 'incomplete');
  if (autoFailed.length) methodology.push({ severity: 'info', message: `${autoFailed.length} ${guideline.name} checklist item(s) have no matching evidence in the manuscript text. Review the checklist in this panel.` });

  // ---- Score ----
  const allGroups = [
    { id: 'scientific', title: 'Scientific consistency', items: consistency },
    { id: 'methodology', title: 'Methodological review', items: methodology },
    { id: 'language', title: 'Language and style', items: language },
    { id: 'references', title: 'Reference integrity', items: references },
  ];
  let errors = 0, warnings = 0, passed = 0, info = 0;
  for (const g of allGroups) for (const it of g.items) {
    if (it.severity === 'error') errors++;
    else if (it.severity === 'warning') warnings++;
    else if (it.severity === 'pass') passed++;
    else info++;
  }
  const score = Math.max(0, Math.min(100, Math.round(100 - errors * 9 - warnings * 3.5 - info * 0.5)));
  const words = ALL_TEXT(project).split(/\s+/).filter(Boolean).length;
  return { generatedAt: new Date().toISOString(), score, counts: { errors, warnings, passed, info }, groups: allGroups, guideline: { id: guideline.id, name: guideline.name, version: guideline.version, appliesTo: guideline.appliesTo }, checklist, checklistCounts, wordCount: words };
}

export function countStatuses(list: ChecklistResult[]): Record<string, number> {
  const counts: Record<string, number> = { completed: 0, incomplete: 0, verify: 0, na: 0, total: list.length };
  for (const c of list) counts[c.status] = (counts[c.status] || 0) + 1;
  return counts;
}

export function buildChecklist(project: Project, checklistId: string): ChecklistResult[] {
  const def = CHECKLISTS[checklistId];
  if (!def) return [];
  const corpus = ALL_TEXT(project).toLowerCase() + '\n' + (project.study.design || '').toLowerCase() + '\n' + (project.study.title || '').toLowerCase();
  const saved = project.review?.checklistId === checklistId ? project.review?.statuses || {} : {};
  return def.items.map((it) => {
    if (saved[it.id]) return { ...it, status: saved[it.id] as ChecklistStatus };
    const hit = it.keywords.find((k) => corpus.includes(k.toLowerCase()));
    return { ...it, status: (hit ? 'verify' : 'incomplete') as ChecklistStatus, evidence: hit ? `Matched text: “${hit}”` : 'No matching evidence found in manuscript text' };
  });
}

export function suggestedChecklistId(project: Project): string {
  return guidelineForDesign(project.study.design || '');
}
