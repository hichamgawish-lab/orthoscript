export interface ChecklistItem {
  id: string;
  section: string;
  label: string;
  keywords: string[];
  optional?: boolean;
}

export interface ChecklistDef {
  id: string;
  name: string;
  version: string;
  appliesTo: string;
  items: ChecklistItem[];
}

const item = (id: string, section: string, label: string, keywords: string[], optional = false): ChecklistItem => ({ id, section, label, keywords, optional });

export const CHECKLISTS: Record<string, ChecklistDef> = {
  consort: {
    id: 'consort', name: 'CONSORT', version: '2025 checklist (abridged for this workstation)', appliesTo: 'Randomized controlled trials',
    items: [
      item('c1', 'Title and abstract', 'Title identifies the trial; abstract reports design, methods, results, and conclusions', ['randomized', 'abstract']),
      item('c2', 'Introduction', 'Scientific background and rationale; specific objectives', ['objective', 'aim']),
      item('c3', 'Methods', 'Trial design, including allocation ratio and important changes after commencement', ['randomi', 'allocation']),
      item('c4', 'Methods', 'Eligibility criteria for participants', ['inclusion', 'exclusion']),
      item('c5', 'Methods', 'Settings and locations where data were collected', ['center', 'hospital', 'institution']),
      item('c6', 'Methods', 'Interventions for each group with sufficient detail to allow replication', ['surgical technique', 'intervention', 'group']),
      item('c7', 'Methods', 'Prespecified primary and secondary outcomes, including measurement time points', ['primary outcome', 'secondary outcome']),
      item('c8', 'Methods', 'Sample size determination and explanation of any interim analyses', ['sample size', 'power']),
      item('c9', 'Methods', 'Randomization sequence generation and allocation concealment mechanism', ['randomization', 'concealment', 'sequence']),
      item('c10', 'Methods', 'Who generated the sequence, enrolled participants, and assigned interventions', ['enrolled', 'assigned', 'randomi']),
      item('c11', 'Methods', 'Blinding of participants, care providers, and outcome assessors', ['blind']),
      item('c12', 'Methods', 'Statistical methods for primary and secondary outcomes and additional analyses', ['statistical analysis', 'p <', 'p<']),
      item('c13', 'Results', 'Participant flow: numbers screened, randomized, allocated, lost, and analyzed', ['screened', 'randomi', 'lost to follow-up', 'analyzed']),
      item('c14', 'Results', 'Recruitment dates and follow-up dates', ['recruit', 'follow-up period', 'commencement']),
      item('c15', 'Results', 'Baseline demographic and clinical characteristics for each group', ['baseline', 'demographic']),
      item('c16', 'Results', 'Number of participants analyzed in each group and whether analysis followed the randomized allocation', ['analyzed', 'intention']),
      item('c17', 'Results', 'Primary and secondary outcomes with effect sizes and precision (95% CI)', ['95% ci', 'confidence interval']),
      item('c18', 'Results', 'Harms, adverse events, and complications for each group', ['complication', 'adverse']),
      item('c19', 'Discussion', 'Limitations considering sources of bias, imprecision, and multiple comparisons', ['limitation']),
      item('c20', 'Discussion', 'Trial registration number and protocol access', ['registration', 'trial registration']),
      item('c21', 'Other', 'Funding and role of funders; conflicts of interest', ['funding', 'conflict']),
      item('c22', 'Other', 'Data sharing statement and availability of protocol', ['data availability', 'data sharing'], true),
    ],
  },
  strobe: {
    id: 'strobe', name: 'STROBE', version: 'STROBE checklist (abridged for this workstation)', appliesTo: 'Observational studies',
    items: [
      item('s1', 'Title and abstract', 'Title and abstract indicate the study design and provide an informative summary', ['abstract']),
      item('s2', 'Introduction', 'Scientific background and rationale', ['background', 'rationale']),
      item('s3', 'Introduction', 'Specific objectives, including prespecified hypotheses', ['aim', 'hypothes', 'objective']),
      item('s4', 'Methods', 'Study design stated early in the paper', ['study design', 'retrospective', 'prospective']),
      item('s5', 'Methods', 'Setting, locations, and relevant dates', ['center', 'commencement', 'recruit']),
      item('s6', 'Methods', 'Eligibility criteria, sources, and selection methods for participants', ['inclusion', 'exclusion', 'screened']),
      item('s7', 'Methods', 'Clearly defined outcomes, exposures, predictors, confounders, and effect modifiers', ['outcome', 'confounder']),
      item('s8', 'Methods', 'Data sources and measurement methods for each variable', ['data collection', 'assessed', 'measurement']),
      item('s9', 'Methods', 'Efforts to address potential sources of bias', ['bias', 'matching', 'confound']),
      item('s10', 'Methods', 'Study size and how it was determined', ['sample size', 'power', 'available']),
      item('s11', 'Methods', 'Quantitative variables and how they were handled; statistical methods including subgroups and missing data', ['statistical analysis', 'missing']),
      item('s12', 'Results', 'Numbers screened, eligible, included, and analyzed; reasons for non-participation', ['screened', 'eligible', 'excluded', 'analyzed']),
      item('s13', 'Results', 'Descriptive data and number with missing data for each variable', ['baseline', 'missing']),
      item('s14', 'Results', 'Outcome data and numbers at each time point', ['follow-up', 'outcome']),
      item('s15', 'Results', 'Main results with unadjusted and adjusted estimates, 95% CIs, and p values', ['95% ci', 'adjusted']),
      item('s16', 'Results', 'Other analyses, including subgroups and interactions', ['subgroup', 'sensitivity']),
      item('s17', 'Discussion', 'Key results in relation to the study objectives', ['principal finding', 'hypothes']),
      item('s18', 'Discussion', 'Limitations discussing potential bias, imprecision, and multiplicity', ['limitation']),
      item('s19', 'Discussion', 'Cautious interpretation considering limitations and other evidence', ['interpret', 'previous stud']),
      item('s20', 'Other', 'Funding and role of funders', ['funding']),
    ],
  },
  prisma: {
    id: 'prisma', name: 'PRISMA', version: 'PRISMA 2020 checklist (abridged)', appliesTo: 'Systematic reviews and meta-analyses',
    items: [
      item('p1', 'Title', 'Title identifies the report as a systematic review', ['systematic review', 'meta-analysis']),
      item('p2', 'Abstract', 'Structured summary including background, methods, results, and implications', ['abstract']),
      item('p3', 'Introduction', 'Rationale and explicit review objectives/questions', ['objective', 'question']),
      item('p4', 'Methods', 'Eligibility criteria and information sources with search dates', ['eligibility', 'database', 'search']),
      item('p5', 'Methods', 'Search strategy, selection process, and data collection process', ['search strategy', 'screening', 'extraction']),
      item('p6', 'Methods', 'Risk-of-bias assessment and synthesis methods', ['risk of bias', 'meta-analysis', 'heterogeneity']),
      item('p7', 'Results', 'Study selection flow and characteristics of included studies', ['flow diagram', 'included studies']),
      item('p8', 'Results', 'Risk of bias and results of individual studies and syntheses', ['risk of bias', 'pooled']),
      item('p9', 'Discussion', 'Interpretation, limitations of evidence, and implications', ['limitation', 'implication']),
      item('p10', 'Other', 'Registration and protocol, funding, competing interests, data availability', ['registration', 'funding', 'conflict']),
    ],
  },
  stard: {
    id: 'stard', name: 'STARD', version: 'STARD 2015 checklist (abridged)', appliesTo: 'Diagnostic accuracy studies',
    items: [
      item('d1', 'Title and abstract', 'Identify as a diagnostic accuracy study; structured summary', ['diagnostic accuracy', 'abstract']),
      item('d2', 'Introduction', 'Research question, reference standard, and index test', ['index test', 'reference standard', 'objective']),
      item('d3', 'Methods', 'Prospective or retrospective design, eligibility, and sampling', ['prospective', 'retrospective', 'inclusion']),
      item('d4', 'Methods', 'Index test and reference standard methods, blinding, and thresholds', ['threshold', 'blind', 'reference standard']),
      item('d5', 'Results', 'Participant flow, baseline characteristics, and cross-tabulation of results', ['flow', 'baseline']),
      item('d6', 'Results', 'Diagnostic accuracy estimates with 95% CIs', ['sensitivity', 'specificity', 'auc']),
      item('d7', 'Discussion', 'Limitations, clinical applicability, and implications', ['limitation', 'applicab']),
    ],
  },
  tripod: {
    id: 'tripod', name: 'TRIPOD', version: 'TRIPOD 2015 checklist (abridged)', appliesTo: 'Prediction model studies',
    items: [
      item('t1', 'Title and abstract', 'Identify model development, validation, or both; structured summary', ['prediction model', 'abstract']),
      item('t2', 'Introduction', 'Background, rationale, and objectives', ['objective', 'background']),
      item('t3', 'Methods', 'Source of data, participants, outcome, and predictors', ['predictor', 'outcome', 'participants']),
      item('t4', 'Methods', 'Sample size, missing data, model building, and performance measures', ['sample size', 'missing', 'calibration', 'discrimination']),
      item('t5', 'Results', 'Participant flow, model specification, and model performance', ['auc', 'c-statistic', 'calibration']),
      item('t6', 'Discussion', 'Limitations, interpretation, and applicability', ['limitation', 'application']),
    ],
  },
  care: {
    id: 'care', name: 'CARE', version: 'CARE checklist (abridged)', appliesTo: 'Case reports',
    items: [
      item('ca1', 'Title', 'Key words in the title identify the case report and focus', ['case report']),
      item('ca2', 'Abstract', 'Structured summary of the case', ['abstract']),
      item('ca3', 'Introduction', 'Background and rationale for reporting the case', ['background', 'rationale']),
      item('ca4', 'Case', 'Patient information, clinical findings, timeline, and diagnostic assessment', ['case presentation', 'diagnos', 'timeline']),
      item('ca5', 'Case', 'Therapeutic intervention, follow-up, and outcomes', ['intervention', 'follow-up', 'outcome']),
      item('ca6', 'Discussion', 'Strengths and limitations, discussion, patient perspective, informed consent', ['limitation', 'consent']),
    ],
  },
  arrive: {
    id: 'arrive', name: 'ARRIVE', version: 'ARRIVE 2.0 checklist (abridged)', appliesTo: 'Animal studies',
    items: [
      item('a1', 'Title and abstract', 'Species, study design, and key findings in title/abstract', ['abstract', 'animal', 'species']),
      item('a2', 'Introduction', 'Background, objectives, and ethical statement', ['objective', 'ethics']),
      item('a3', 'Methods', 'Study design, sample size, randomization, blinding, and animal details', ['randomi', 'blind', 'sample size']),
      item('a4', 'Methods', 'Experimental procedures and outcome measures', ['procedure', 'outcome']),
      item('a5', 'Results', 'Descriptive data, numbers analyzed, and outcomes with precision', ['baseline', '95% ci']),
      item('a6', 'Discussion', 'Interpretation, limitations, and implications for translation', ['limitation', 'translat']),
    ],
  },
  tidier: {
    id: 'tidier', name: 'TIDieR', version: 'TIDieR checklist (intervention description)', appliesTo: 'Intervention reporting',
    items: [
      item('i1', 'Intervention', 'Brief name of the intervention', ['intervention', 'procedure']),
      item('i2', 'Intervention', 'Rationale, theory, or goal of the intervention', ['rationale', 'aim']),
      item('i3', 'Intervention', 'Materials and procedures used by providers', ['surgical technique', 'procedure', 'instrument']),
      item('i4', 'Intervention', 'Who provided, how, where, and when the intervention was delivered', ['surgeon', 'setting', 'delivered']),
      item('i5', 'Intervention', 'Dose, duration, and number of sessions', ['duration', 'dose', 'session']),
      item('i6', 'Intervention', 'Tailoring, modifications, and fidelity', ['tailor', 'fidelity']),
      item('i7', 'Intervention', 'Planned and actual fidelity and concomitant interventions', ['concomitant', 'fidelity']),
    ],
  },
  sampl: {
    id: 'sampl', name: 'SAMPL', version: 'SAMPL guidance (abridged)', appliesTo: 'Statistical reporting',
    items: [
      item('sa1', 'Statistical reporting', 'Describe the sample size and how it was determined', ['sample size', 'power']),
      item('sa2', 'Statistical reporting', 'Describe the software, version, and analysis population', ['spss', 'r version', 'stata', 'software', 'analysis population']),
      item('sa3', 'Statistical reporting', 'Report missing data, exclusions, and assumptions', ['missing data', 'excluded', 'assumption']),
      item('sa4', 'Statistical reporting', 'Distinguish prespecified from exploratory analyses', ['prespecified', 'exploratory', 'post hoc']),
      item('sa5', 'Statistical reporting', 'Report effect sizes, confidence intervals, and exact p values', ['95% ci', 'effect size', 'p=']),
    ],
  },
};
