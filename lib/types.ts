export type SectionKey = 'introduction' | 'methods' | 'results' | 'discussion' | 'strengths' | 'conclusion' | 'abstract';

export interface Version {
  id: string;
  content: string;
  label: string;
  createdAt: string;
}

export interface SectionState {
  content: string;
  approved: boolean;
  versions: Version[];
  updatedAt: string;
}

export interface ReferenceEvidence {
  design?: string;
  level?: string;
  sampleSize?: string;
  population?: string;
  intervention?: string;
  comparator?: string;
  followup?: string;
  outcomes?: string;
  findings?: string;
  complications?: string;
  limitations?: string;
  conclusions?: string;
  sourceLevel?: 'Full text' | 'Abstract' | 'Metadata only';
  sourceLocation?: string;
  verified?: boolean;
}

export interface Reference {
  id: string;
  authors: string;
  title: string;
  journal: string;
  year: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  pmid?: string;
  abstract?: string;
  excerpt?: string;
  source: string;
  verified: boolean;
  fullTextAvailable?: boolean;
  evidence?: ReferenceEvidence;
  addedAt?: string;
}

export interface StudyInfo {
  title: string;
  subspecialty: string;
  pathology: string;
  intervention: string;
  design: string;
  loe: string;
  question: string;
  primaryOutcome: string;
  secondaryOutcomes: string;
  journal: string;
  language: 'American English' | 'British English';
  authors: string;
  correspondingAuthor: string;
  referenceStyle: string;
  registration?: string;
  funding?: string;
  conflicts?: string;
  dataAvailability?: string;
  acknowledgments?: string;
  aiDisclosure?: string;
}

export interface DatasetMeta {
  fileName: string;
  path: string;
  nRows: number;
  nCols: number;
  uploadedAt: string;
  missingCells: number;
  columns: { name: string; type: string; missing: number; missingPct: number; unique: number; label: string; unit: string }[];
  issues: { severity: string; variable: string | null; message: string }[];
  isDemo?: boolean;
}

export interface TableColumn {
  key: string;
  label: string;
  align?: string;
}

export interface ResultTable {
  id: string;
  title: string;
  columns: TableColumn[];
  rows: { cells: string[]; isHeader?: boolean }[];
  footnotes: string[];
}

export interface ResultFigure {
  id: string;
  title: string;
  caption: string;
  files: { png: string; svg: string; pdf: string };
}

export interface AnalysisResult {
  generatedAt: string;
  software: string;
  engineVersion: string;
  config: AnalysisConfig;
  groups: string[];
  n: number;
  quality: { issues: { severity: string; variable: string | null; message: string }[]; missingCells: number };
  tables: Record<string, ResultTable>;
  tableOrder: string[];
  figures: ResultFigure[];
  narrative: { paragraphs: string[]; wordCount: number };
  paired?: any[];
  between?: any[];
  complications?: any[];
  regression?: any;
  survival?: any;
  correlation?: any;
  audit: string[];
}

export interface OutcomePair {
  label: string;
  pre: string;
  post: string;
  mcid?: string | number | null;
}

export interface AnalysisConfig {
  groupVar: string;
  idVar?: string;
  outcomes: OutcomePair[];
  timeVar?: string;
  eventVar?: string;
  complicationVars?: string[];
  correlationVars?: string[];
  baselineVars?: string[];
  confounders?: string[];
  landmark?: string | number;
  [key: string]: any;
}

export interface Project {
  id: string;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
  study: StudyInfo;
  sections: Record<SectionKey, SectionState>;
  references: Reference[];
  intro: {
    clinicalProblem: string;
    existingSolutions: string;
    knowledgeGap: string;
    proposedSolution: string;
    objectives: string;
    secondaryObjectives: string;
    hypothesis: string;
    secondaryHypotheses: string;
    assignedRefs: string[];
    length: 'concise' | 'standard' | 'extended' | 'custom';
    customWords?: string;
    notes?: string;
  };
  methods: any;
  discussion: {
    notes: string;
    clinicalImplications: string;
    uncertainties: string;
    assignedRefs: string[];
    selectedRefs: string[];
  };
  strengths: {
    candidates: { id: string; text: string; selected: boolean; explanation?: string; custom?: boolean }[];
  };
  conclusion: {
    length: 'one' | 'standard' | 'extended';
    notes: string;
  };
  abstract: {
    format: 'formatA' | 'formatB' | 'formatC' | 'unstructured';
    maxWords: string;
    maxCharacters: string;
    keywords: string[];
    titles: string[];
    titleIndex: number;
    approved: boolean;
  };
  dataset?: DatasetMeta;
  analysisConfig?: AnalysisConfig;
  analysis?: AnalysisResult;
  sampleSize?: any;
  results?: { style?: string; notes?: string; formatOptions?: Record<string, any> };
  exportOptions?: Record<string, any>;
  review?: { checklistId?: string; statuses?: Record<string, string>; lastRun?: string; notes?: string };
  exports?: { id: string; label: string; fileName: string; createdAt: string; size?: number }[];
}

export interface DB {
  projects: Project[];
}
