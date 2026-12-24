import type { Project, SectionKey, SectionState, StudyInfo, Reference } from './types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export const EMPTY_STUDY: StudyInfo = {
  title: '', subspecialty: '', pathology: '', intervention: '', design: '', loe: '', question: '',
  primaryOutcome: '', secondaryOutcomes: '', journal: '', language: 'American English', authors: '',
  correspondingAuthor: '', referenceStyle: 'vancouver', registration: '', funding: '', conflicts: '',
  dataAvailability: '', acknowledgments: '', aiDisclosure: '',
};

export function blankSection(): SectionState {
  return { content: '', approved: false, versions: [], updatedAt: new Date().toISOString() };
}

export function blankSections(): Record<SectionKey, SectionState> {
  return {
    introduction: blankSection(), methods: blankSection(), results: blankSection(), discussion: blankSection(),
    strengths: blankSection(), conclusion: blankSection(), abstract: blankSection(),
  };
}

export function defaultIntro() {
  return {
    clinicalProblem: '', existingSolutions: '', knowledgeGap: '', proposedSolution: '',
    objectives: '', secondaryObjectives: '', hypothesis: '', secondaryHypotheses: '',
    assignedRefs: [] as string[], length: 'standard' as const, customWords: '', notes: '',
  };
}

export function defaultGroup(index = 0) {
  return {
    name: index === 0 ? 'Group A' : `Group ${String.fromCharCode(65 + index)}`, n: '', procedure: '', protocol: '',
    inclusion: '', exclusion: '', allocation: '', randomization: '', concealment: '', blinding: '',
    surgeonExperience: '', surgeons: '', rehab: '', followUp: '', concomitant: '', notes: '',
  };
}

export function defaultMethods() {
  return {
    structure: 'comparative',
    designOption: '',
    general: {
      studyDesign: '', centers: 'Single center', institutions: '', country: '', startDate: '', endDate: '',
      recruitmentPeriod: '', dataCollectionPeriod: '', followUpPeriod: '', minimumFollowUp: '', meanFollowUp: '',
      finalFollowUpDate: '', registration: '', trialRegistration: '', loe: '',
    },
    ethics: { irb: '', committee: '', approvalNumber: '', approvalDate: '', consent: '', waiver: '', helsinki: '', registration: '' },
    selection: { screened: '', eligible: '', excluded: '', exclusionReasons: '', included: '', operated: '', lost: '', lossReasons: '', analyzed: '' },
    inclusionCriteria: '', exclusionCriteria: '',
    groups: [defaultGroup(0), defaultGroup(1)],
    retrospective: { selectionBias: '', matching: '', confounders: '', indications: '', protocolChanges: '' },
    preoperative: {
      demographics: '', history: '', mechanism: '', duration: '', previousSurgery: '', exam: '', rom: '', stability: '',
      strength: '', functional: '', proms: '', radiology: '', classification: '', custom: '',
    },
    surgical: {
      anesthesia: '', positioning: '', prep: '', approach: '', portals: '', diagnostic: '', findings: '', graft: '',
      implant: '', manufacturer: '', fixation: '', instruments: '', steps: '', concomitant: '', intraopAssessment: '',
      closure: '', immobilization: '', media: [] as string[],
    },
    technique: { indications: '', contraindications: '', advantages: '', disadvantages: '', pearls: '', difficulties: '', complications: '' },
    rehab: { phases: '', physiotherapy: '', returnCriteria: '' },
    scores: [] as string[],
    radiology: {
      views: '', mri: '', ct: '', ultrasound: '', equipment: '', methods: '', classification: '', software: '', version: '',
      observers: '', experience: '', blinding: '', intraobserver: '', interobserver: '', timing: '', parameters: '',
    },
    definitions: {
      primary: '', secondary: '', success: '', failure: '', complications: '', revision: '', reoperation: '', recurrence: '',
      union: '', delayedUnion: '', nonunion: '', malunion: '', rts: '', mcid: '',
    },
    sampleSize: {
      performed: 'No', retrospective: false, method: 'independent_means', outcomeName: '', meanDiff: '', sd: '', correlation: '',
      p1: '', p2: '', margin: '', hazardRatio: '', eventRate: '', effectSize: '', groups: '2', predictors: '1',
      alpha: '0.05', power: '80', ratio: '1', dropout: '10', availableN: '', source: 'Not specified', notes: '',
    },
    statistics: {
      software: '', version: '', packages: '', packageVersions: '', alpha: '0.05', ci: '95%', missing: '', normality: '',
      multiplicity: '', adjustment: '', population: '',
    },
  };
}

export function defaultDiscussion() {
  return { notes: '', clinicalImplications: '', uncertainties: '', assignedRefs: [] as string[], selectedRefs: [] as string[] };
}

export function defaultStrengths() {
  return { candidates: [] as { id: string; text: string; selected: boolean; explanation?: string; custom?: boolean }[] };
}

export function defaultConclusion() {
  return { length: 'standard' as const, notes: '' };
}

export function defaultAbstract() {
  return {
    format: 'formatA' as const, maxWords: '300', maxCharacters: '', keywords: [] as string[], titles: [] as string[],
    titleIndex: 0, approved: false,
  };
}

export function parseAuthors(text: string): { name: string; affiliation: string; email: string }[] {
  return (text || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split('|').map((p) => p.trim());
    return { name: parts[0] || '', affiliation: parts[1] || '', email: parts[2] || '' };
  });
}

export function createBlankProject(id: string, partial?: Partial<Project> & { title?: string; subspecialty?: string; design?: string; journal?: string }): Project {
  const now = new Date().toISOString();
  const study: StudyInfo = {
    ...EMPTY_STUDY,
    ...(partial?.study || {}),
  };
  if (partial?.title && !study.title) study.title = partial.title;
  if (partial?.subspecialty && !study.subspecialty) study.subspecialty = partial.subspecialty;
  if (partial?.design && !study.design) study.design = partial.design;
  if (partial?.journal && !study.journal) study.journal = partial.journal;
  return {
    id, createdAt: now, updatedAt: now, study,
    sections: blankSections(), references: [], intro: defaultIntro(), methods: defaultMethods(), discussion: defaultDiscussion(),
    strengths: defaultStrengths(), conclusion: defaultConclusion(), abstract: defaultAbstract(), exports: [],
    ...partial,
  };
}

export const DEMO_REFERENCES: Reference[] = [
  {
    id: 'ref_ikdc', authors: 'Irrgang JJ, Anderson AF, Boland AL, et al.', title: 'Development and validation of the International Knee Documentation Committee subjective knee form',
    journal: 'Am J Sports Med', year: '2001', volume: '29', issue: '5', pages: '600-613', doi: '10.1177/03635465010290051301', pmid: '11573922',
    source: 'Crossref (verified metadata)', verified: true, fullTextAvailable: false,
    abstract: 'Development and validation of the IKDC Subjective Knee Form for patients with a variety of knee conditions.',
  },
  {
    id: 'ref_koos', authors: 'Roos EM, Roos HP, Lohmander LS, Ekdahl C, Beynnon BD.', title: 'Knee Injury and Osteoarthritis Outcome Score (KOOS)—development of a self-administered outcome measure',
    journal: 'J Orthop Sports Phys Ther', year: '1998', volume: '28', issue: '2', pages: '88-96', doi: '10.2519/jospt.1998.28.2.88', pmid: '9699158',
    source: 'Crossref (verified metadata)', verified: true, fullTextAvailable: false,
    abstract: 'Development of a self-administered knee outcome measure covering pain, symptoms, activities of daily living, sport and recreation, and knee-related quality of life.',
  },
  {
    id: 'ref_lysholm', authors: 'Lysholm J, Gillquist J.', title: 'Evaluation of knee ligament surgery results with special emphasis on use of a scoring scale',
    journal: 'Am J Sports Med', year: '1982', volume: '10', issue: '3', pages: '150-154', doi: '10.1177/036354658201000306', pmid: '6895318',
    source: 'Crossref (verified metadata)', verified: true, fullTextAvailable: false,
    abstract: 'Description and use of a scoring scale for the evaluation of knee ligament surgery results.',
  },
  {
    id: 'ref_aclrsi', authors: 'Webster KE, Feller JA, Lambros C.', title: 'Development and preliminary validation of a scale to measure the psychological impact of returning to sport following anterior cruciate ligament reconstruction surgery',
    journal: 'Phys Ther Sport', year: '2008', volume: '9', issue: '1', pages: '9-15', doi: '10.1016/j.ptsp.2007.09.003', pmid: '19083698',
    source: 'Crossref (verified metadata)', verified: true, fullTextAvailable: false,
    abstract: 'Development and preliminary validation of the ACL-RSI scale for psychological readiness to return to sport after ACL reconstruction.',
  },
  {
    id: 'ref_webster2018', authors: 'Webster KE, Nagelli CV, Hewett TE, Feller JA.', title: 'Factors Associated With Psychological Readiness to Return to Sport After Anterior Cruciate Ligament Reconstruction Surgery',
    journal: 'Am J Sports Med', year: '2018', volume: '46', issue: '7', pages: '1545-1550', doi: '10.1177/0363546518773757', pmid: '29791191',
    source: 'Crossref (verified metadata)', verified: true, fullTextAvailable: false,
    abstract: 'Cross-sectional analysis of factors associated with psychological readiness to return to sport after ACL reconstruction.',
    evidence: {
      design: 'Cross-sectional study', level: 'Level IV', sampleSize: 'Not extracted', population: 'Patients after ACL reconstruction', intervention: 'Not applicable',
      comparator: 'Not applicable', followup: 'Not applicable', outcomes: 'ACL-RSI', findings: 'Examined factors associated with psychological readiness to return to sport after ACL reconstruction.',
      complications: 'Not reported in metadata', limitations: 'Full text not available in this workspace; only metadata and abstract-level information are recorded.',
      conclusions: 'Psychological readiness is a measurable construct after ACL reconstruction.', sourceLevel: 'Abstract', verified: false,
    },
  },
];

export function sectionProgress(project: Project): number {
  const keys: SectionKey[] = ['introduction', 'methods', 'results', 'discussion', 'strengths', 'conclusion', 'abstract'];
  const done = keys.filter((k) => project.sections[k]?.approved).length;
  return Math.round((done / keys.length) * 100);
}
