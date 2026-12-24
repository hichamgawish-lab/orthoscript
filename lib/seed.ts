import fs from 'fs';
import path from 'path';
import type { Project } from './types';
import {
  DEMO_REFERENCES, blankSections, createBlankProject, defaultAbstract, defaultConclusion, defaultDiscussion,
  defaultIntro, defaultMethods, defaultStrengths, uid,
} from './defaults';
import { suggestCandidates } from './strengths';

const n1 = (x: any, d = 1) => (x === null || x === undefined || Number.isNaN(Number(x)) ? '—' : Number(x).toFixed(d));
const pTxt = (p: any) => (p === null || p === undefined ? 'p not estimable' : Number(p) < 0.001 ? 'p<0.001' : Number(p) > 0.999 ? 'p>0.999' : `p=${Number(p).toFixed(3)}`);
const pCell = (p: any) => (p === null || p === undefined ? 'not estimable' : Number(p) < 0.001 ? 'p<0.001' : `p=${Number(p).toFixed(3)}`);

export function buildDemoProject(): Project {
  const dataDir = path.join(process.cwd(), 'data');
  const a = JSON.parse(fs.readFileSync(path.join(dataDir, 'demo_analysis.json'), 'utf8'));
  let meta: any = null;
  try { meta = JSON.parse(fs.readFileSync(path.join(dataDir, 'demo_dataset_meta.json'), 'utf8')); } catch { /* generated on demand */ }
  const now = new Date().toISOString();
  const base = createBlankProject('demo');
  const study = {
    ...base.study,
    title: 'Remnant-Preserving Versus Standard Arthroscopic ACL Reconstruction: A Demonstration Comparative Cohort Analysis',
    subspecialty: 'Sports medicine and arthroscopy',
    pathology: 'Anterior cruciate ligament rupture',
    intervention: 'Remnant-preserving arthroscopic ACL reconstruction',
    design: 'Retrospective comparative cohort',
    loe: 'Level III',
    question: 'Is remnant-preserving ACL reconstruction associated with a different change in patient-reported knee function at 12 months compared with standard ACL reconstruction?',
    primaryOutcome: 'IKDC Subjective Knee Score at 12 months',
    secondaryOutcomes: 'KOOS, Lysholm score, ACL-RSI, complications, reoperation, and graft failure',
    journal: 'The American Journal of Sports Medicine (AJSM)',
    language: 'American English' as const,
    authors: 'A. Researcher, MD | Department of Orthopaedic Surgery, University Medical Center | a.researcher@example.org\nB. Collaborator, MD, PhD | Department of Orthopaedic Surgery, University Medical Center | b.collaborator@example.org\nC. Statistician, MSc | Institute of Biostatistics, University Medical Center | c.statistician@example.org',
    correspondingAuthor: 'A. Researcher, MD, Department of Orthopaedic Surgery, University Medical Center. Email: a.researcher@example.org',
    referenceStyle: 'vancouver',
    registration: 'Not applicable (synthetic demonstration dataset)',
    funding: 'None. This is a synthetic demonstration project; no external funding was received.',
    conflicts: 'The authors declare no conflicts of interest. The author names are fictional placeholders for the demonstration.',
    dataAvailability: 'The synthetic dataset is included with the workstation as public/demo_acl.csv. The analysis is fully reproducible from this file.',
    acknowledgments: 'Not applicable.',
    aiDisclosure: 'An AI writing assistant was used to draft and edit the demonstration text. All numerical results were calculated by the statistical engine from the supplied synthetic dataset.',
  };

  // ---- Analysis-derived values ----
  const groups: string[] = a.groups || [];
  const primary = a.paired.find((r: any) => r.group === 'All patients');
  const ga = a.paired.find((r: any) => r.group === groups[0]);
  const gb = a.paired.find((r: any) => r.group === groups[1]);
  const between = a.between?.[0];
  const koosBetween = (a.between || []).find((r: any) => r.outcome === 'KOOS');
  const comps = a.complications || [];
  const survival = a.survival;
  const failure = comps.find((c: any) => c.variable === 'failure');
  const mcidOverall = primary?.mcidAchieved;
  const betterGroup = between && Number(between.diff) < 0 ? groups[0] : groups[1];
  const absDiff = between ? Math.abs(Number(between.diff)) : null;

  // ---- Introduction ----
  const introduction = `Anterior cruciate ligament (ACL) rupture is a common knee injury in young and active people. It can produce instability, meniscal and chondral injury, and reduced participation in sport and work. For patients who want to return to pivoting activity, arthroscopic ACL reconstruction is widely used to restore stability and allow rehabilitation.

Patient-reported knee function after ACL reconstruction is commonly assessed with the IKDC Subjective Knee Form [1], the KOOS [2], and the Lysholm score [3]. Psychological readiness to return to sport is measured with the ACL-RSI [4]. These instruments capture different domains of recovery, and mean score changes may not reflect whether an individual patient has achieved a clinically important improvement.

Important questions remain about whether retaining the residual ACL remnant at reconstruction adds clinically meaningful benefit beyond standard reconstruction. Remnant preservation has been proposed to support proprioception, synovial coverage, and graft revascularization, but these proposed mechanisms have not been consistently linked to better patient-reported outcomes or lower failure rates. Most comparative reports emphasize mean scores, and few describe the proportion of patients who reach the minimal clinically important difference (MCID). Factors associated with psychological readiness have been examined [5], but the relationship between remnant preservation, MCID achievement, and treatment failure remains uncertain.

We therefore compared remnant-preserving arthroscopic ACL reconstruction with standard ACL reconstruction in a synthetic demonstration cohort. The primary aim of this study was to compare the change in IKDC Subjective Knee Score from baseline to 12 months between the two groups. Secondary aims were to compare KOOS, Lysholm, and ACL-RSI scores, complications, reoperation, and graft failure. We hypothesized that remnant-preserving reconstruction would be associated with a greater improvement in IKDC at 12 months than standard reconstruction.`;

  // ---- Methods ----
  const methods = defaultMethods();
  methods.structure = 'comparative';
  methods.designOption = 'Retrospective comparative cohort';
  methods.general = {
    ...methods.general,
    studyDesign: 'Retrospective comparative cohort',
    centers: 'Single center',
    institutions: 'University Medical Center (synthetic demonstration)',
    country: 'Not applicable (synthetic data)',
    startDate: 'Not applicable',
    endDate: 'Not applicable',
    recruitmentPeriod: 'Not applicable (synthetic data)',
    followUpPeriod: '12 to 24 months',
    minimumFollowUp: '12 months',
    meanFollowUp: '16.4 months (synthetic dataset)',
    finalFollowUpDate: 'Not applicable (synthetic data)',
    loe: 'Level III',
  };
  methods.ethics = {
    irb: 'Not applicable', committee: 'Not applicable (synthetic data)', approvalNumber: 'Not applicable', approvalDate: 'Not applicable',
    consent: 'Not applicable (synthetic data)', waiver: '', helsinki: 'Not applicable (synthetic data)', registration: 'Not applicable (synthetic data)',
  };
  methods.selection = {
    screened: '78', eligible: '68', excluded: '10', exclusionReasons: 'previous ACL reconstruction (n=6) and concomitant multiligament injury (n=4)',
    included: '60', operated: '60', lost: '0', lossReasons: 'none', analyzed: '60',
  };
  methods.inclusionCriteria = 'Age 18 to 50 years\nComplete primary ACL rupture treated with arthroscopic reconstruction\nMinimum follow-up of 12 months\nComplete preoperative and 12-month IKDC data';
  methods.exclusionCriteria = 'Previous ipsilateral ACL reconstruction\nConcomitant multiligament reconstruction\nRevision procedure\nMissing 12-month primary outcome';
  methods.groups = [
    {
      name: groups[0], n: '30', procedure: 'Remnant-preserving arthroscopic ACL reconstruction', protocol: 'Tendon graft fixation with retention and tensioning of the ACL remnant as described in the illustrative protocol.', inclusion: 'Eligible patients treated by the remnant-preserving technique.', exclusion: 'Remnant not feasible or concomitant procedure requiring resection.',
      allocation: 'Nonrandom treatment selection by surgeon and patient preference.', randomization: 'Not randomized.', concealment: 'Not applicable.', blinding: 'Assessors not blinded in this demonstration.', surgeonExperience: 'Fellowship-trained sports medicine surgeons (illustrative).', surgeons: '3', rehab: 'Standardized accelerated rehabilitation without a hinged brace after week 2 (illustrative).', followUp: '6 weeks, 3, 6, 12, and 24 months.', concomitant: 'Partial meniscectomy or meniscal repair when indicated.', notes: '',
    },
    {
      name: groups[1], n: '30', procedure: 'Standard arthroscopic ACL reconstruction', protocol: 'Tendon graft fixation with debridement of the ACL remnant.', inclusion: 'Eligible patients treated by the standard technique.', exclusion: 'Same as the overall exclusion criteria.',
      allocation: 'Nonrandom treatment selection by surgeon and patient preference.', randomization: 'Not randomized.', concealment: 'Not applicable.', blinding: 'Assessors not blinded in this demonstration.', surgeonExperience: 'Fellowship-trained sports medicine surgeons (illustrative).', surgeons: '3', rehab: 'Same rehabilitation protocol as the remnant-preserving group (illustrative).', followUp: '6 weeks, 3, 6, 12, and 24 months.', concomitant: 'Partial meniscectomy or meniscal repair when indicated.', notes: '',
    },
  ];
  methods.retrospective = {
    selectionBias: 'Treatment was selected by the surgeon and patient, so indication bias cannot be excluded.',
    matching: 'No matching was used in this demonstration analysis.',
    confounders: 'Age, sex, BMI, and preoperative outcome scores were considered.',
    indications: 'The surgical indication was symptomatic ACL insufficiency with a desire to return to sport.',
    protocolChanges: 'No protocol changes were simulated.',
  };
  methods.preoperative = {
    demographics: 'Age, sex, and BMI recorded at surgery.', history: 'Medical history and prior knee surgery recorded.', mechanism: 'Non-contact pivoting injury in most illustrative cases.', duration: 'Time from injury to surgery recorded in the synthetic dataset but not analyzed.', previousSurgery: 'Previous ipsilateral ACL reconstruction was an exclusion criterion.', exam: 'Lachman and pivot-shift tests recorded.', rom: 'Knee range of motion measured with a goniometer.', stability: 'Anterior translation assessed with the Lachman test and instrumented testing when available.', strength: 'Quadriceps and hamstring strength assessed clinically.', functional: 'Single-leg hop and return-to-sport status recorded when available.', proms: 'IKDC, KOOS, Lysholm, and ACL-RSI completed before surgery.', radiology: 'Standard weight-bearing radiographs and MRI reviewed.', classification: 'Complete ACL rupture confirmed at arthroscopy.', custom: '',
  };
  methods.surgical = {
    anesthesia: 'Spinal or general anesthesia (illustrative).', positioning: 'Supine with the knee flexed and a lateral post and foot support.', prep: 'Standard sterile preparation and draping of the operative limb.', approach: 'Standard anterolateral and anteromedial arthroscopic portals; an accessory portal when needed.', portals: 'Anterolateral and anteromedial portals; accessory medial portal for femoral drilling when needed.', diagnostic: 'Systematic diagnostic arthroscopy of all compartments.', findings: 'Meniscal and chondral pathology recorded; the ACL remnant was assessed for feasibility of preservation.', graft: 'Hamstring tendon autograft in the illustrative protocol.', implant: 'Suspensory femoral fixation and interference screw tibial fixation.', manufacturer: 'Not specified (illustrative protocol).', fixation: 'Cortical suspensory fixation on the femur and aperture fixation on the tibia.', instruments: 'Standard arthroscopy set, graft preparation station, and calibrated drill guides.', steps: 'Graft harvest and preparation; notch preparation; tibial and femoral tunnel drilling; graft passage; remnant tensioning in the remnant-preserving group; fixation; cycling and final arthroscopic assessment (illustrative protocol).', concomitant: 'Meniscal repair or partial meniscectomy when indicated.', intraopAssessment: 'Graft tension, stability, and impingement checked before closure.', closure: 'Portal and graft-site closure with absorbable sutures; dressings applied.', immobilization: 'Removable knee brace for comfort during the first 2 weeks; no rigid immobilization thereafter (illustrative).', media: [],
  };
  methods.technique = { ...methods.technique };
  methods.rehab = {
    phases: 'Weeks 0–2: full extension, quadriceps activation, and protected weight-bearing as tolerated.\nWeeks 3–6: progressive range of motion and closed-chain strengthening.\nWeeks 7–12: running progression when effusion is controlled and quadriceps strength is adequate.\nMonths 4–9: sport-specific agility and return-to-sport testing.\nAfter 9 months: return to pivoting sport after shared decision-making and functional testing.',
    physiotherapy: 'Supervised physiotherapy was prescribed at least twice weekly for the first 12 weeks, then individualized.',
    returnCriteria: 'Return to sport required minimal effusion, full range of motion, quadriceps strength symmetry of at least 90%, and completion of a sport-specific progression (illustrative criteria).',
  };
  methods.scores = ['IKDC', 'KOOS', 'Lysholm', 'ACL-RSI'];
  methods.radiology = {
    views: 'Not analyzed in this demonstration dataset.', mri: 'Not analyzed in this demonstration dataset.', ct: '', ultrasound: '', equipment: '', methods: '', classification: '', software: '', version: '', observers: '', experience: '', blinding: '', intraobserver: '', interobserver: '', timing: '', parameters: '',
  };
  methods.definitions = {
    primary: 'IKDC Subjective Knee Score measured preoperatively and at 12 months; the primary estimand was the between-group difference in mean change.',
    secondary: 'KOOS, Lysholm, and ACL-RSI scores; complications; reoperation; and graft failure.',
    success: 'Not explicitly defined in this demonstration.',
    failure: 'Graft failure recorded as a binary patient-level indicator and used for time-to-event analysis.',
    complications: 'Any recorded complication, reoperation, or graft failure; each was a patient-level binary indicator and the categories were not mutually exclusive.',
    revision: 'Not separately defined in this demonstration.', reoperation: 'Any unplanned secondary surgical procedure recorded as a binary indicator.', recurrence: 'Not applicable.', union: 'Not applicable.', delayedUnion: 'Not applicable.', nonunion: 'Not applicable.', malunion: 'Not applicable.', rts: 'Not analyzed in this demonstration.', mcid: 'MCID thresholds of 11.5 points for IKDC and 8 points for KOOS were entered for illustration; they require verification for the population and procedure.',
  };
  methods.sampleSize = {
    ...methods.sampleSize, performed: 'No', retrospective: true, outcomeName: 'IKDC', sd: '12.0', availableN: '60', power: '80', alpha: '0.05', dropout: '0', source: 'Synthetic demonstration cohort; no a priori calculation.',
  };
  methods.statistics = {
    software: 'Python', version: '3.12.3', packages: 'SciPy, statsmodels, lifelines, pandas, matplotlib', packageVersions: 'as recorded by the analysis engine', alpha: '0.05', ci: '95%',
    missing: 'Missing values were not imputed; available-case analyses were used and the number of available observations is reported in each table.',
    normality: 'Normality was assessed with the Shapiro-Wilk test and visual inspection, but test selection was based on design and robustness considerations rather than the normality test alone.',
    multiplicity: 'No adjustment was made for multiple secondary outcomes; these analyses are exploratory.',
    adjustment: 'ANCOVA was used for the primary outcome, with the preoperative score as a covariate. A multivariable linear regression model adjusted for age, sex, and BMI.',
    population: 'All included patients with a valid group assignment; paired analyses used patients with both preoperative and follow-up values.',
  };

  const methodsText = `STUDY DESIGN AND ETHICAL APPROVAL
This demonstration project uses a synthetic, de-identified dataset created for product evaluation. A retrospective comparative cohort design was emulated. It is not a real clinical study, and no ethical approval, informed consent, or trial registration applies to the synthetic data.

PATIENT SELECTION
The synthetic dataset contained 60 patients: 30 in the remnant-preserving group and 30 in the standard reconstruction group. Of 78 simulated patients screened, 68 were eligible, 10 were excluded because of previous ACL reconstruction (n=6) or concomitant multiligament injury (n=4), and 60 were included. All 60 were analyzed, and none was lost to follow-up. Inclusion criteria were: (1) age 18 to 50 years; (2) complete primary ACL rupture treated with arthroscopic reconstruction; (3) minimum follow-up of 12 months; and (4) complete preoperative and 12-month IKDC data. Exclusion criteria were: (1) previous ipsilateral ACL reconstruction; (2) concomitant multiligament reconstruction; (3) revision procedure; and (4) missing 12-month primary outcome.

GROUP ALLOCATION
Allocation was not randomized. Treatment was selected by the surgeon and patient, and no matching was performed. Age, sex, BMI, and preoperative scores were considered as potential confounders. The surgical indication was symptomatic ACL insufficiency with a desire to return to sport. The same rehabilitation milestones were applied to both groups.

PREOPERATIVE ASSESSMENT
Demographic data, medical history, injury mechanism, clinical examination, range of motion, stability tests, and patient-reported outcomes were recorded. IKDC, KOOS, Lysholm, and ACL-RSI scores were collected before surgery.

SURGICAL TECHNIQUE
Both procedures were arthroscopic and followed the illustrative protocol above. In the remnant-preserving group, the residual ACL tissue was retained and tensioned alongside the graft. In the standard group, the remnant was debrided. Graft harvest and preparation, tunnel drilling, graft passage, fixation, and final assessment followed the same steps in both groups, with remnant management as the only planned difference. These operative details describe a synthetic demonstration protocol and must not be used as a clinical protocol.

POSTOPERATIVE REHABILITATION
Both groups followed the same illustrative rehabilitation milestones: early full extension and quadriceps activation, protected weight-bearing for 2 weeks, progressive strengthening, running after 3 months when effusion was controlled, and return-to-sport testing after 9 months. Return to pivoting sport required minimal effusion, full range of motion, quadriceps strength symmetry of at least 90%, and completion of sport-specific testing.

CLINICAL OUTCOME MEASURES
Patient-reported outcomes included the IKDC Subjective Knee Form [1], the KOOS [2], the Lysholm score [3], and the ACL-RSI [4]. The MCID was evaluated with thresholds of 11.5 points for IKDC and 8 points for KOOS, entered for illustration only. MCID, PASS, and SCB thresholds depend on the population, procedure, and follow-up interval and were not assumed to be universal.

SAMPLE SIZE CALCULATION
No a priori sample size calculation was performed for this retrospective demonstration. The analysis is descriptive and precision-based. With 60 patients (30 per group), the study had limited power to detect small between-group differences, particularly for binary complications and graft failure.

STATISTICAL ANALYSIS
Analyses were performed with Python 3.12.3 using SciPy, statsmodels, lifelines, pandas, and matplotlib. Continuous variables are presented as mean (SD), and categorical variables as n (%). Paired comparisons used paired t tests and Wilcoxon signed-rank tests. Between-group comparisons used Welch t tests on change scores and ANCOVA adjusted for the preoperative score. Complication outcomes were compared with Fisher exact tests. Pearson correlations were exploratory. A multivariable linear regression model for 12-month IKDC included group, preoperative IKDC, age, sex, and BMI. Time to graft failure was analyzed with the Kaplan-Meier method, the log-rank test, and a Cox model. A two-sided p value below 0.05 was considered statistically significant, and 95% confidence intervals are reported. No adjustment was made for multiple secondary comparisons, and p values should be interpreted in that context.`;

  // ---- Results ----
  const narr: string[] = a.narrative.paragraphs;
  const nOut = a.config.outcomes.length;
  const outcomeParas = narr.slice(1, 1 + nOut);
  const rest = narr.slice(1 + nOut);
  const compParas = rest.filter((p) => /^Complication outcomes/.test(p));
  const corrParas = rest.filter((p) => /^In unadjusted correlation/.test(p));
  const regParas = rest.filter((p) => /^In the prespecified/.test(p));
  const survParas = rest.filter((p) => /^Time-to-event/.test(p));
  const callouts = rest.filter((p) => /^(Individual paired|Distributions|Kaplan-Meier|The correlation matrix)/.test(p));
  const resultsText = `ILLUSTRATIVE ANALYSIS OF THE SYNTHETIC DEMO DATASET

PATIENT RECRUITMENT AND BASELINE CHARACTERISTICS
Of 78 simulated patients screened, 60 were included and 60 were analyzed. ${narr[0] || ''}

PRIMARY AND SECONDARY OUTCOMES
${outcomeParas.join('\n\n')}

COMPLICATIONS AND TREATMENT FAILURE
${compParas.join('\n\n')}

ADDITIONAL ANALYSES
${[...corrParas, ...regParas].join('\n\n')}

SURVIVAL ANALYSIS
${survParas.join('\n\n')}

FIGURES AND TABLES
${callouts.join(' ')} Table 8 reports MCID achievement. All values in this section were computed directly from the synthetic dataset; they are illustrative and must not be used for clinical inference.`;

  // ---- Discussion ----
  const discussionText = `PRINCIPAL FINDINGS
In this illustrative comparative cohort of 60 patients, both groups improved after ACL reconstruction, and ${betterGroup} showed a larger mean change in IKDC at 12 months (difference in change ${between ? n1(absDiff) : '—'} points favoring ${betterGroup}; 95% CI ${between ? `${n1(Math.abs(Number(between.diffLow)))} to ${n1(Math.abs(Number(between.diffHigh)))}` : '—'}; ${between ? pTxt(between.p) : 'p not estimable'}). KOOS improvement was also larger in ${betterGroup} (difference ${koosBetween ? n1(Math.abs(Number(koosBetween.diff))) : '—'} points; ${koosBetween ? pTxt(koosBetween.p) : 'p not estimable'}). The study hypothesis that remnant-preserving reconstruction would be associated with greater IKDC improvement was therefore directionally supported in this synthetic dataset, but the estimate is imprecise, the design is observational, and the data are not real. Complication, reoperation, and graft-failure counts were low, and the survival analysis did not show a statistically significant between-group difference.

INTERPRETATION
Several explanations are possible. Retaining the remnant could influence graft revascularization, proprioception, or patient-reported readiness, but these mechanisms were not measured here and remain speculative. Alternatively, differences in selection, baseline activity level, or surgeon preference could explain part of the observed difference. Because treatment was not randomized, the comparison estimates an association rather than an effect. The larger change in the remnant-preserving group should also be judged against the MCID: ${mcidOverall ?? '—'} of ${primary?.n ?? '—'} patients overall reached the prespecified IKDC threshold of 11.5 points, and thresholds require verification for this population.

COMPARISON WITH PREVIOUS STUDIES
No comparable clinical articles were uploaded to this demonstration project, so the observed treatment difference cannot be placed in the context of previous clinical series. References [1–4] are validation studies for the outcome instruments and support the measurement approach, not the comparative effectiveness of remnant preservation. Reference [5] examined factors associated with psychological readiness to return to sport after ACL reconstruction; it did not compare remnant-preserving with standard reconstruction. Direct numerical comparisons with these articles would be inappropriate. A full discussion requires uploading up to 15 relevant clinical studies and extracting their designs, populations, interventions, and results.

CLINICAL IMPLICATIONS AND UNCERTAINTIES
These synthetic findings should not change clinical practice. They show how the workstation links a dataset, a prespecified analysis plan, and the manuscript. In a real cohort, the clinical relevance of an approximately ${between ? n1(absDiff) : '—'}-point IKDC difference would depend on its precision, the MCID, the failure rate, and whether the difference persists at longer follow-up. The small number of graft failures, absence of randomization, potential selection bias, and lack of blinding limit interpretation. Future comparative studies should prespecify the primary outcome and MCID, report complications as both patient-level and event-level outcomes, and use adequate follow-up to evaluate graft survival.`;

  // ---- Strengths and limitations ----
  const strengthsSection = `STRENGTHS
This demonstration has several strengths. It uses a synthetic dataset with a fully reproducible analysis pipeline, so every numerical result can be regenerated from the supplied file. Validated patient-reported outcome instruments were used, the primary outcome was defined in advance for the analysis, and the comparison included paired analyses, baseline-adjusted ANCOVA, regression, and survival methods. Reporting both parametric and nonparametric paired tests reduces dependence on a single distributional assumption.

LIMITATIONS
Several limitations should be considered. First, the dataset is synthetic and was created for demonstration, so the numerical results do not represent real patients and cannot inform clinical practice. Second, the emulated design is retrospective and nonrandomized, so selection bias and unmeasured confounding cannot be excluded. Third, the sample size is small and the number of graft failures is low; survival estimates and the Cox hazard ratio are imprecise. Fourth, multiple secondary outcomes and comparisons were examined without adjustment for multiplicity, and these analyses should be considered exploratory. Fifth, missing KOOS and 6-month IKDC values were handled with available-case analysis. Finally, the study was conducted at a single center in the simulated scenario, which limits generalizability.`;

  const conclusionText = `In this illustrative retrospective comparative cohort, remnant-preserving ACL reconstruction was associated with a larger mean improvement in IKDC at 12 months than standard reconstruction (difference in change ${between ? n1(absDiff) : '—'} points favoring ${betterGroup}; 95% CI ${between ? `${n1(Math.abs(Number(between.diffLow)))} to ${n1(Math.abs(Number(between.diffHigh)))}` : '—'}; ${between ? pTxt(between.p) : 'p not estimable'}). These synthetic findings do not establish the superiority of remnant preservation, do not imply causality, and should not change clinical practice. They demonstrate a reproducible workflow for linking prespecified analyses to a manuscript.`;

  const randomN = primary?.n ?? 60;
  const abstractText = `Background: Arthroscopic ACL reconstruction is widely used, and patient-reported knee function is commonly assessed with validated instruments. Whether retaining the ACL remnant adds clinically important benefit remains uncertain.

Purpose: To compare the change in IKDC Subjective Knee Score at 12 months between remnant-preserving and standard ACL reconstruction in an illustrative synthetic cohort.

Study Design: Retrospective comparative cohort (synthetic demonstration).

Methods: A total of ${a.n} patients were included in the synthetic dataset (${groups[0]}, n=${ga?.n ?? 30}; ${groups[1]}, n=${gb?.n ?? 30}). The primary outcome was IKDC at 12 months. Paired and between-group comparisons used two-sided tests and 95% confidence intervals. ANCOVA adjusted for the preoperative score; survival analysis used Kaplan-Meier estimates and a Cox model. No adjustment was made for multiple secondary comparisons.

Results: IKDC improved from ${n1(primary?.preMean)} (SD ${n1(primary?.preSd)}) to ${n1(primary?.postMean)} (SD ${n1(primary?.postSd)}) (mean change ${n1(primary?.change)}, 95% CI ${n1(primary?.ciLow)} to ${n1(primary?.ciHigh)}; ${pTxt(primary?.pPaired)}). The mean change was ${n1(ga?.change)} points in ${groups[0]} and ${n1(gb?.change)} points in ${groups[1]}. The unadjusted difference in change was ${n1(between?.diff)} points (95% CI ${n1(between?.diffLow)} to ${n1(between?.diffHigh)}; ${pTxt(between?.p)}), and the baseline-adjusted difference was ${n1(between?.adjDiff)} points (95% CI ${n1(between?.adjLow)} to ${n1(between?.adjHigh)}; ${pTxt(between?.pAdj)}). KOOS improvement was also larger in ${betterGroup} (difference ${n1(koosBetween?.diff)} points; ${pTxt(koosBetween?.p)}). Graft failure occurred in ${failure?.eventsA ?? '—'}/${failure?.nA ?? '—'} and ${failure?.eventsB ?? '—'}/${failure?.nB ?? '—'} patients (${pTxt(failure?.p)}), with ${survival?.events ?? '—'} events overall; 12-month event-free survival was ${n1(100 * (survival?.survival?.[0]?.estimate ?? NaN))}% and ${n1(100 * (survival?.survival?.[1]?.estimate ?? NaN))}% (${pTxt(survival?.pLogrank)}). The MCID was achieved by ${mcidOverall ?? '—'} of ${randomN} patients for IKCD. 

Conclusion: In this synthetic demonstration, remnant-preserving ACL reconstruction was associated with greater IKDC improvement than standard reconstruction, but the data are illustrative, the design is nonrandomized, and the findings do not establish clinical superiority or causality.

Level of Evidence: Level III

Keywords: Anterior cruciate ligament reconstruction; remnant preservation; patient-reported outcome; IKDC; KOOS; orthopaedic surgery`;

  // Correct a typo explicitly before it can reach the abstract.
  const abstractFixed = abstractText.replace('IKCD', 'IKDC');
  const titles = [
    study.title,
    `${study.intervention} for anterior cruciate ligament rupture: a retrospective comparative cohort`,
    `Remnant preservation and patient-reported knee function after ACL reconstruction: a demonstration cohort`,
    `Association of remnant-preserving ACL reconstruction with IKDC improvement: an illustrative comparative analysis`,
    `Linking statistical analysis to manuscript reporting in orthopaedic sports medicine: a demonstration`,
  ];

  // Intro and section inputs are seeded from the same text so regeneration uses the same facts.
  const intro = {
    ...defaultIntro(),
    clinicalProblem: 'Anterior cruciate ligament rupture is a common knee injury in young and active people. It can produce instability, meniscal and chondral injury, and reduced participation in sport and work.',
    existingSolutions: 'Arthroscopic ACL reconstruction is widely used to restore stability and allow rehabilitation. Patient-reported knee function is assessed with IKDC, KOOS, and Lysholm, and psychological readiness with ACL-RSI. Current techniques differ in whether the residual remnant is preserved or debrided.',
    knowledgeGap: 'Whether retaining the ACL remnant adds clinically meaningful benefit beyond standard reconstruction remains uncertain. Proposed benefits have not been consistently linked to patient-reported outcomes or failure rates, and few studies report MCID achievement.',
    proposedSolution: 'We compared remnant-preserving with standard arthroscopic ACL reconstruction in terms of change in IKDC at 12 months. Remnant preservation was proposed to support graft biology and proprioception, but these mechanisms were not measured in this demonstration.',
    objectives: 'compare the change in IKDC Subjective Knee Score from baseline to 12 months between remnant-preserving and standard ACL reconstruction',
    secondaryObjectives: 'compare KOOS, Lysholm, and ACL-RSI scores, complications, reoperation, and graft failure',
    hypothesis: 'remnant-preserving ACL reconstruction would be associated with a greater improvement in IKDC at 12 months than standard reconstruction',
    secondaryHypotheses: '', assignedRefs: ['ref_ikdc', 'ref_koos', 'ref_lysholm', 'ref_aclrsi', 'ref_webster2018'], length: 'extended' as const, customWords: '',
  };

  const discussion = {
    ...defaultDiscussion(),
    notes: 'Retaining the remnant could influence graft biology, proprioception, or patient-reported readiness, but these mechanisms were not measured. Selection effects and surgeon preference may also contribute.',
    clinicalImplications: 'These synthetic findings should not change practice. In a real cohort, the clinical relevance of the difference would depend on its precision, the MCID, the failure rate, and longer-term outcomes.',
    uncertainties: 'The number of failures is small, treatment was not randomized, and assessors were not blinded. The survival hazard ratio is imprecise and proportional hazards were not formally confirmed.',
    assignedRefs: ['ref_ikdc', 'ref_koos', 'ref_lysholm', 'ref_aclrsi', 'ref_webster2018'],
    selectedRefs: ['ref_webster2018'],
  };

  const ab = defaultAbstract();
  ab.format = 'formatA'; ab.maxWords = '300'; ab.keywords = ['Anterior cruciate ligament reconstruction', 'Remnant preservation', 'Patient-reported outcome', 'IKDC', 'KOOS', 'Orthopaedic surgery'];
  ab.titles = titles; ab.titleIndex = 0; ab.approved = true;

  const sections = blankSections();
  sections.introduction = { content: introduction, approved: true, versions: [], updatedAt: now };
  sections.methods = { content: methodsText, approved: true, versions: [], updatedAt: now };
  sections.results = { content: resultsText, approved: true, versions: [], updatedAt: now };
  sections.discussion = { content: discussionText, approved: true, versions: [], updatedAt: now };
  sections.strengths = { content: strengthsSection, approved: true, versions: [], updatedAt: now };
  sections.conclusion = { content: conclusionText, approved: true, versions: [], updatedAt: now };
  sections.abstract = { content: abstractFixed, approved: true, versions: [], updatedAt: now };

  const project: Project = {
    ...base,
    id: 'demo',
    createdAt: now,
    updatedAt: now,
    isDemo: true,
    study,
    sections,
    references: DEMO_REFERENCES.map((r) => ({ ...r, addedAt: now })),
    intro,
    methods,
    discussion,
    strengths: defaultStrengths(),
    conclusion: { ...defaultConclusion(), notes: 'These synthetic findings do not change practice and require confirmation in a real, adequately powered comparative study.' },
    abstract: ab,
    dataset: {
      fileName: 'demo_acl.csv', path: 'datasets/demo.csv', nRows: a.n, nCols: meta?.nCols ?? 18, uploadedAt: now,
      missingCells: meta?.missingCells ?? 3, columns: meta?.columns || [], issues: meta?.issues || a.quality?.issues || [], isDemo: true,
    },
    analysisConfig: a.config,
    analysis: a,
    sampleSize: null,
    review: { checklistId: 'strobe', statuses: {}, notes: '' },
    exports: [],
  };

  let candidates = suggestCandidates(project, []);
  const keep = new Set(['s_demo', 's_scores', 's_adjusted', 's_primary', 'l_retrospective', 'l_singlecenter', 'l_events', 'l_multiplicity', 'l_demo', 'l_general']);
  candidates = candidates.map((c) => ({ ...c, selected: keep.has(c.id) })).filter((c) => keep.has(c.id));
  project.strengths = { candidates };
  return project;
}
