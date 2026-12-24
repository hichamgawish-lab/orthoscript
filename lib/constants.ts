import type { SectionKey } from './types';

export const SECTION_ORDER: SectionKey[] = ['introduction', 'methods', 'results', 'discussion', 'strengths', 'conclusion', 'abstract'];

export const SECTION_LABELS: Record<SectionKey, string> = {
  introduction: 'Introduction',
  methods: 'Patients and Methods',
  results: 'Results',
  discussion: 'Discussion',
  strengths: 'Strengths and Limitations',
  conclusion: 'Conclusion',
  abstract: 'Abstract and Keywords',
};

export const SIDEBAR_ITEMS: { key: string; label: string; icon: string; section?: SectionKey }[] = [
  { key: 'projects', label: 'My Research Projects', icon: 'FolderKanban' },
  { key: 'study', label: 'Study Information', icon: 'ClipboardList' },
  { key: 'introduction', label: 'Introduction', icon: 'BookOpenText', section: 'introduction' },
  { key: 'methods', label: 'Patients and Methods', icon: 'Stethoscope', section: 'methods' },
  { key: 'stats', label: 'Statistical Analysis', icon: 'ChartNoAxesCombined' },
  { key: 'results', label: 'Results', icon: 'FileBarChart', section: 'results' },
  { key: 'discussion', label: 'Discussion', icon: 'MessagesSquare', section: 'discussion' },
  { key: 'strengths', label: 'Strengths and Limitations', icon: 'Scale', section: 'strengths' },
  { key: 'conclusion', label: 'Conclusion', icon: 'Flag', section: 'conclusion' },
  { key: 'references', label: 'References', icon: 'Library', section: undefined },
  { key: 'abstract', label: 'Abstract and Keywords', icon: 'FileText', section: 'abstract' },
  { key: 'review', label: 'Manuscript Review', icon: 'ShieldCheck' },
  { key: 'export', label: 'Export Manuscript', icon: 'Download' },
];

export const SUBSPECIALTIES = [
  'Sports medicine and arthroscopy',
  'Knee surgery',
  'Shoulder and elbow surgery',
  'Hip preservation and arthroplasty',
  'Knee arthroplasty',
  'Foot and ankle surgery',
  'Trauma and fracture surgery',
  'Spine surgery',
  'Hand and wrist surgery',
  'Paediatric orthopaedics',
  'Orthopaedic oncology',
  'General orthopaedics',
];

export const STUDY_DESIGNS = [
  'Retrospective comparative cohort',
  'Prospective comparative cohort',
  'Randomized controlled trial',
  'Matched cohort study',
  'Case-control study',
  'Prospective case series',
  'Retrospective case series',
  'Single-arm cohort study',
  'Cross-sectional study',
  'Diagnostic accuracy study',
  'Reliability study',
  'Cadaveric study',
  'Biomechanical study',
  'Systematic review',
  'Meta-analysis',
  'Technical note',
  'Case report',
  'Noninferiority or equivalence trial',
];

export const LEVELS_OF_EVIDENCE = [
  'Level I', 'Level II', 'Level III', 'Level IV', 'Level V', 'Not applicable',
];

export const JOURNALS = [
  'The American Journal of Sports Medicine (AJSM)',
  'The Journal of Bone and Joint Surgery (JBJS)',
  'Knee Surgery, Sports Traumatology, Arthroscopy (KSSTA)',
  'Arthroscopy: The Journal of Arthroscopic & Related Surgery',
  'Clinical Orthopaedics and Related Research (CORR)',
  'The Bone & Joint Journal (BJJ)',
  'Journal of Shoulder and Elbow Surgery (JSES)',
  'Orthopaedic Journal of Sports Medicine (OJSM)',
  'International Orthopaedics',
  'Injury',
  'Other / not yet selected',
];

export const REFERENCE_STYLES = [
  { id: 'vancouver', label: 'Vancouver (numbered)' },
  { id: 'ama', label: 'AMA (numbered)' },
  { id: 'apa', label: 'APA 7th (author–date)' },
  { id: 'harvard', label: 'Harvard (author–date)' },
  { id: 'chicago', label: 'Chicago (author–date)' },
  { id: 'jbjs', label: 'JBJS numbered style' },
  { id: 'ajsm', label: 'AJSM / AMA numbered style' },
];

export const JOURNAL_NOTES: Record<string, { abstractWords: number; keywords: number; refStyle: string; note: string }> = {
  'The American Journal of Sports Medicine (AJSM)': { abstractWords: 300, keywords: 5, refStyle: 'ama', note: 'Structured abstract; AMA-style numbered references. Verify current author instructions before submission.' },
  'The Journal of Bone and Joint Surgery (JBJS)': { abstractWords: 325, keywords: 5, refStyle: 'jbjs', note: 'Structured abstract; JBJS numbered reference style. Verify current author instructions before submission.' },
  'Knee Surgery, Sports Traumatology, Arthroscopy (KSSTA)': { abstractWords: 300, keywords: 5, refStyle: 'vancouver', note: 'Structured abstract; Vancouver references. Verify current author instructions before submission.' },
  'Arthroscopy: The Journal of Arthroscopic & Related Surgery': { abstractWords: 300, keywords: 5, refStyle: 'vancouver', note: 'Structured abstract; numbered references. Verify current author instructions before submission.' },
  'Clinical Orthopaedics and Related Research (CORR)': { abstractWords: 300, keywords: 5, refStyle: 'vancouver', note: 'Structured abstract; Vancouver references. Verify current author instructions before submission.' },
  'The Bone & Joint Journal (BJJ)': { abstractWords: 300, keywords: 5, refStyle: 'vancouver', note: 'Structured abstract; Vancouver references. Verify current author instructions before submission.' },
  'Journal of Shoulder and Elbow Surgery (JSES)': { abstractWords: 300, keywords: 5, refStyle: 'ama', note: 'Structured abstract; AMA references. Verify current author instructions before submission.' },
  'Orthopaedic Journal of Sports Medicine (OJSM)': { abstractWords: 300, keywords: 5, refStyle: 'ama', note: 'Structured abstract; AMA references. Verify current author instructions before submission.' },
  'International Orthopaedics': { abstractWords: 250, keywords: 5, refStyle: 'vancouver', note: 'Structured abstract; Vancouver references. Verify current author instructions before submission.' },
  'Injury': { abstractWords: 250, keywords: 5, refStyle: 'vancouver', note: 'Structured abstract; Vancouver references. Verify current author instructions before submission.' },
};

export const AI_PHRASES = [
  'delve into', 'underscores the importance', 'a pivotal role', 'a testament to', 'a multifaceted approach',
  'in the ever-evolving landscape', 'offers valuable insights', 'paves the way', 'a paradigm shift',
  'a comprehensive understanding', 'promising avenue', 'it is worth noting', 'notably,', 'furthermore,',
  'moreover,', 'in conclusion,', 'in summary,', 'crucial role', 'groundbreaking', 'revolutionary',
  'unprecedented', 'seamless', 'robust and comprehensive', 'holistic',
];

export const AI_REPLACEMENTS: [RegExp, string][] = [
  [/\bdelve into\b/gi, 'examine'], [/\bunderscores the importance\b/gi, 'highlights'], [/\ba pivotal role\b/gi, 'an important role'],
  [/\ba testament to\b/gi, 'evidence of'], [/\ba multifaceted approach\b/gi, 'a combined approach'], [/\bin the ever-evolving landscape\b/gi, 'in current practice'],
  [/\boffers valuable insights\b/gi, 'provides information'], [/\bpaves the way\b/gi, 'supports'], [/\ba paradigm shift\b/gi, 'a change in approach'],
  [/\ba comprehensive understanding\b/gi, 'a clear understanding'], [/\bpromising avenue\b/gi, 'potential approach'], [/\bit is worth noting( that)?\b/gi, ''],
  [/\bcrucial role\b/gi, 'important role'], [/\bgroundbreaking\b/gi, 'new'], [/\brevolutionary\b/gi, 'new'], [/\bunprecedented\b/gi, 'uncommon'],
  [/\bnotably,\s*/gi, ''], [/\bfurthermore,\s*/gi, ''], [/\bmoreover,\s*/gi, 'In addition, '], [/\bin conclusion,\s*/gi, ''], [/\bin summary,\s*/gi, ''],
];

export const COMPOSER_ACTIONS = ['generate', 'regenerate', 'expand', 'shorten', 'improve'] as const;
export type ComposerAction = (typeof COMPOSER_ACTIONS)[number];

export const CORE_APPROVAL_KEYS: SectionKey[] = ['introduction', 'methods', 'results', 'discussion', 'strengths', 'conclusion'];

export const WORD_TARGETS: Record<string, [number, number]> = {
  concise: [200, 300], standard: [350, 500], extended: [500, 800], custom: [0, 0],
};

export const REPORTING_GUIDELINES = [
  { id: 'consort', label: 'CONSORT 2025', for: 'Randomized controlled trials' },
  { id: 'strobe', label: 'STROBE', for: 'Observational studies' },
  { id: 'prisma', label: 'PRISMA 2020', for: 'Systematic reviews and meta-analyses' },
  { id: 'stard', label: 'STARD 2015', for: 'Diagnostic accuracy studies' },
  { id: 'tripod', label: 'TRIPOD 2015', for: 'Prediction model studies' },
  { id: 'care', label: 'CARE', for: 'Case reports' },
  { id: 'arrive', label: 'ARRIVE 2.0', for: 'Animal studies' },
  { id: 'tidier', label: 'TIDieR', for: 'Intervention description' },
  { id: 'sampl', label: 'SAMPL', for: 'Statistical reporting' },
];

export function guidelineForDesign(design: string): string {
  const d = (design || '').toLowerCase();
  if (d.includes('random')) return 'consort';
  if (d.includes('systematic') || d.includes('meta-analysis')) return 'prisma';
  if (d.includes('diagnostic accuracy')) return 'stard';
  if (d.includes('prediction')) return 'tripod';
  if (d.includes('case report')) return 'care';
  if (d.includes('animal')) return 'arrive';
  return 'strobe';
}

export const COMMON_SECTION_HELP: Record<string, string> = {
  introduction: 'Write short ideas, not paragraphs. The composer expands them into a four-paragraph funnel and flags missing information.',
  methods: 'Complete the study-design steps. Only fields relevant to the selected design are shown. Generated text never adds unverified ethics, registration, or surgical details.',
  discussion: 'Upload up to 15 clinical articles. Claims about prior studies are cited only when the article content is available; otherwise the text flags the gap.',
  strengths: 'Select only items that genuinely apply. Each selected limitation includes an explanation of how it may affect interpretation.',
  conclusion: 'The conclusion answers the study aim. It does not introduce new results or claim equivalence from a nonsignificant test.',
  abstract: 'The abstract is generated only after the core sections are approved. Every number is taken from the manuscript and statistical output.',
};

export const DEFAULT_REFERENCE_STYLE = 'vancouver';
