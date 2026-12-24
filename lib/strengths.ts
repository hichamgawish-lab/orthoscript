import type { Project } from './types';

export interface StrengthCandidate {
  id: string;
  text: string;
  selected: boolean;
  explanation?: string;
  custom?: boolean;
}

function num(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function suggestCandidates(project: Project, preserve: StrengthCandidate[] = []): StrengthCandidate[] {
  const m = project.methods || {};
  const d = `${project.study.design || ''} ${m.general?.studyDesign || ''} ${m.designOption || ''}`.toLowerCase();
  const groups: any[] = m.groups || [];
  const a = project.analysis;
  const out: StrengthCandidate[] = [];
  const add = (id: string, text: string, explanation?: string) => out.push({ id, text, selected: true, explanation });

  if (project.isDemo) {
    add('s_demo', 'The demonstration uses a synthetic dataset with a fully reproducible analysis pipeline.', 'All results can be regenerated from the supplied file.');
  }
  if (d.includes('random')) {
    add('s_randomization', 'Random allocation reduced the risk of selection bias at baseline.', 'Randomization supports causal interpretation, provided allocation concealment and blinding are adequate.');
    add('s_prospective', 'Prospective enrollment and follow-up limited recall and selection bias.');
  } else if (d.includes('prospective')) {
    add('s_prospective', 'Prospective data collection standardized assessment and reduced recall bias.');
  }
  if ((m.general?.centers || '').toLowerCase().includes('multi')) add('s_multicenter', 'Multicenter recruitment increased the diversity of the sample and the generalizability of the findings.');
  if (groups.some((g) => /blind/i.test(g.blinding || '')) || /blind/i.test(m.radiology?.blinding || '')) add('s_blinding', 'Outcome assessment was blinded or independent of group allocation.', 'Blinding limits detection bias, particularly for subjective or radiological outcomes.');
  if ((m.scores || []).length) add('s_scores', 'Validated patient-reported outcome measures were used to assess knee function and symptoms.', 'Use of validated instruments supports comparison with published studies and interpretation of score changes.');
  if (project.sampleSize?.statement || (m.sampleSize?.performed === 'Yes')) add('s_samplesize', 'The sample size or detectable effect was defined before the analysis.');
  if ((a?.regression || a?.between?.[0]?.adjDiff !== undefined) && !d.includes('random')) add('s_adjusted', 'Multivariable or baseline-adjusted analyses were used to account for measured confounders.', 'Adjustment reduces, but does not eliminate, confounding by measured variables.');
  if (a?.survival?.events !== undefined) add('s_survival', 'Time-to-event outcomes were analyzed with Kaplan-Meier estimates and Cox regression rather than only aggregate proportions.');
  if ((m.radiology?.observers || m.radiology?.interobserver) && !project.isDemo) add('s_radiology', 'Radiological assessment included observer-based measurement and reliability assessment.');
  if ((m.surgical?.steps || '').length > 40) add('s_technique', 'The surgical procedure was described with a standardized, reproducible technique.');
  if ((m.followUpPeriod || m.general?.followUpPeriod || m.general?.minimumFollowUp) && !project.isDemo) add('s_followup', 'A defined follow-up schedule allowed outcomes to be assessed at consistent time points.');
  if ((a?.config?.outcomes?.length || 0) === 1 && (m.definitions?.primary || project.study.primaryOutcome)) add('s_primary', 'A single primary outcome was defined to limit the risk of selective reporting.');

  const n = a?.n ?? 0;
  if (d.includes('retrospective') || d.includes('case-control') || d.includes('matched')) {
    add('l_retrospective', 'The retrospective design is susceptible to selection bias and unmeasured confounding.', 'Treatment allocation was not random, so between-group differences cannot be attributed to the intervention.');
  }
  if (!d.includes('multi')) add('l_singlecenter', 'The study was conducted at a single center, which may limit generalizability.', 'Institutional case mix, surgical expertise, and rehabilitation practices may differ elsewhere.');
  if (a && n > 0 && n < 100) add('l_samplesize', 'The sample size was small, limiting precision and the ability to detect modest between-group differences.', 'Wide confidence intervals and low event counts increase the risk of type II error and unstable subgroup estimates.');
  if (!d.includes('random') && !d.includes('case report')) add('l_norandom', 'Treatments were not randomly assigned, so residual confounding may affect the comparisons.', 'Baseline-adjusted estimates depend on adequate measurement and correct model specification.');
  if (!groups.some((g) => /blind/i.test(g.blinding || '')) && !/blind/i.test(m.radiology?.blinding || '')) add('l_noblinding', 'Blinding of patients, surgeons, or outcome assessors was not documented.', 'Lack of blinding may introduce detection bias for patient-reported and image-based outcomes.');
  const lost = num(m.selection?.lost);
  if (lost > 0) add('l_loss', `${lost} patients were lost to follow-up, which may introduce attrition bias.`, 'Loss to follow-up can bias estimates if the reasons for attrition are related to the outcome.');
  if ((a?.quality?.missingCells || 0) > 0 || Number(project.dataset?.missingCells || 0) > 0) add('l_missing', 'Missing outcome and covariate data required available-case analysis.', 'Available-case analysis may bias estimates if data are not missing completely at random.');
  if ((a?.config?.outcomes?.length || 0) > 1 || (a?.complications?.length || 0) > 1) add('l_multiplicity', 'Multiple outcomes and comparisons were examined without routine adjustment for multiplicity.', 'Unadjusted secondary and subgroup comparisons increase the risk of type I error and should be interpreted as exploratory.');
  if (a?.survival?.events !== undefined && a.survival.events < 10) add('l_events', 'The number of time-to-event outcomes was low, limiting the precision of survival estimates and the Cox model.', 'Hazard ratios from models with few events are unstable and sensitive to the proportional hazards assumption.');
  if (project.isDemo) add('l_demo', 'The dataset is synthetic and was created for demonstration, so the numerical results do not represent real patients and cannot inform clinical practice.', 'The pipeline and tables are functional, but all clinical estimates are illustrative.');
  if (a && !d.includes('random')) add('l_general', 'Associations observed in this cohort should not be interpreted as causal effects.', 'Without randomization, unmeasured confounding and indication bias remain plausible explanations.');
  if (a?.survival && a.survival.hr !== null && a.survival.hr !== undefined) add('l_ph', 'The proportional hazards assumption was not formally confirmed for the survival model.', 'Violation of proportional hazards can make a single hazard ratio misleading; time-varying effects may be present.');

  // Merge with existing candidates so researcher choices and custom items survive.
  const old = new Map(preserve.map((c) => [c.id, c]));
  const merged = out.map((c) => {
    const prev = old.get(c.id);
    return prev ? { ...c, selected: prev.selected, text: prev.custom ? prev.text : c.text } : c;
  });
  for (const c of preserve) {
    if (c.custom || !out.some((x) => x.id === c.id)) merged.push(c);
  }
  return merged;
}

export function candidateSummary(project: Project): { strengths: number; limitations: number; selected: number } {
  const sel = (project.strengths?.candidates || []).filter((c) => c.selected);
  return { strengths: sel.filter((c) => c.id.startsWith('s_')).length, limitations: sel.filter((c) => c.id.startsWith('l_')).length, selected: sel.length };
}
