export interface ScoreDef {
  name: string;
  abbr: string;
  region: 'Knee' | 'Shoulder' | 'Hip' | 'Foot and ankle' | 'General health and pain';
  range: string;
  direction: string;
  citation: string | null;
  validationNote: string;
  reference?: {
    authors: string; title: string; journal: string; year: string; volume: string; issue: string; pages: string; doi: string;
  };
}

const IKDC_REF = {
  authors: 'Irrgang JJ, Anderson AF, Boland AL, et al.',
  title: 'Development and validation of the International Knee Documentation Committee subjective knee form',
  journal: 'Am J Sports Med', year: '2001', volume: '29', issue: '5', pages: '600-613', doi: '10.1177/03635465010290051301',
};
const KOOS_REF = {
  authors: 'Roos EM, Roos HP, Lohmander LS, Ekdahl C, Beynnon BD.',
  title: 'Knee Injury and Osteoarthritis Outcome Score (KOOS)—development of a self-administered outcome measure',
  journal: 'J Orthop Sports Phys Ther', year: '1998', volume: '28', issue: '2', pages: '88-96', doi: '10.2519/jospt.1998.28.2.88',
};
const LYSHOLM_REF = {
  authors: 'Lysholm J, Gillquist J.',
  title: 'Evaluation of knee ligament surgery results with special emphasis on use of a scoring scale',
  journal: 'Am J Sports Med', year: '1982', volume: '10', issue: '3', pages: '150-154', doi: '10.1177/036354658201000306',
};
const ACRSI_REF = {
  authors: 'Webster KE, Feller JA, Lambros C.',
  title: 'Development and preliminary validation of a scale to measure the psychological impact of returning to sport following anterior cruciate ligament reconstruction surgery',
  journal: 'Phys Ther Sport', year: '2008', volume: '9', issue: '1', pages: '9-15', doi: '10.1016/j.ptsp.2007.09.003',
};

const s = (
  name: string, abbr: string, region: ScoreDef['region'], range: string, direction: string,
  citation: string | null = null, validationNote = 'Validation reference is not bundled. Add and verify the original validation study before submission.',
  reference?: ScoreDef['reference'],
): ScoreDef => ({ name, abbr, region, range, direction, citation, validationNote, reference });

export const SCORE_LIBRARY: ScoreDef[] = [
  // Knee
  s('International Knee Documentation Committee Subjective Knee Form', 'IKDC', 'Knee', '0–100', 'Higher = better knee function', 'Irrgang et al., 2001', 'Bundled reference available.', IKDC_REF),
  s('Knee Injury and Osteoarthritis Outcome Score', 'KOOS', 'Knee', '0–100 per subscale', 'Higher = better; 100 = no symptoms', 'Roos et al., 1998', 'Bundled reference available.', KOOS_REF),
  s('KOOS-12 Short Form', 'KOOS-12', 'Knee', '0–100', 'Higher = better', null),
  s('Lysholm Knee Scoring Scale', 'Lysholm', 'Knee', '0–100', 'Higher = better', 'Lysholm & Gillquist, 1982', 'Bundled reference available.', LYSHOLM_REF),
  s('Tegner Activity Scale', 'Tegner', 'Knee', '0–10', 'Higher = higher activity level', null),
  s('Marx Activity Rating Scale', 'Marx', 'Knee', '0–16', 'Higher = more frequent high-demand activity', null),
  s('Kujala Anterior Knee Pain Scale', 'Kujala', 'Knee', '0–100', 'Higher = less pain and better function', null),
  s('Western Ontario and McMaster Universities Osteoarthritis Index', 'WOMAC', 'Knee', '0–96 raw (often normalized 0–100)', 'Higher = worse symptoms and function', null),
  s('Knee Society Score', 'KSS', 'Knee', '0–100 knee and 0–100 function (2011 version)', 'Higher = better', null),
  s('Oxford Knee Score', 'OKS', 'Knee', '0–48', 'Higher = better; 48 = best', null),
  s('ACL Return to Sport after Injury Scale', 'ACL-RSI', 'Knee', '0–100', 'Higher = better psychological readiness', 'Webster et al., 2008', 'Bundled reference available.', ACRSI_REF),
  s('Cincinnati Knee Rating System', 'CKRS', 'Knee', '0–100', 'Higher = better', null),
  s('Lower Extremity Functional Scale', 'LEFS', 'Knee', '0–80', 'Higher = better function', null),
  // Shoulder
  s('American Shoulder and Elbow Surgeons Shoulder Score', 'ASES', 'Shoulder', '0–100', 'Higher = better', null),
  s('Constant-Murley Shoulder Score', 'CMS', 'Shoulder', '0–100', 'Higher = better', null),
  s('University of California, Los Angeles Shoulder Score', 'UCLA', 'Shoulder', '0–35', 'Higher = better', null),
  s('Shoulder Pain and Disability Index', 'SPADI', 'Shoulder', '0–100 (percentage)', 'Higher = worse pain and disability', null),
  s('Subjective Shoulder Value', 'SSV', 'Shoulder', '0–100', 'Higher = better; percent of normal shoulder', null),
  s('Western Ontario Shoulder Instability Index', 'WOSI', 'Shoulder', '0–2100', 'Higher = worse quality of life', null),
  s('Rowe Shoulder Score', 'Rowe', 'Shoulder', '0–100', 'Higher = better', null),
  s('Oxford Shoulder Score', 'OSS', 'Shoulder', '0–48', 'Higher = better; 48 = best', null),
  s('Disabilities of the Arm, Shoulder and Hand', 'DASH', 'Shoulder', '0–100', 'Higher = greater disability', null),
  s('QuickDASH', 'QuickDASH', 'Shoulder', '0–100', 'Higher = greater disability', null),
  // Hip
  s('Harris Hip Score', 'HHS', 'Hip', '0–100', 'Higher = better', null),
  s('Modified Harris Hip Score', 'mHHS', 'Hip', '0–100', 'Higher = better', null),
  s('Oxford Hip Score', 'OHS', 'Hip', '0–48', 'Higher = better; 48 = best', null),
  s('Hip disability and Osteoarthritis Outcome Score', 'HOOS', 'Hip', '0–100 per subscale', 'Higher = better', null),
  s('International Hip Outcome Tool, 12-item', 'iHOT-12', 'Hip', '0–100', 'Higher = better', null),
  s('International Hip Outcome Tool, 33-item', 'iHOT-33', 'Hip', '0–100', 'Higher = better', null),
  s('Hip Outcome Score', 'HOS', 'Hip', '0–100', 'Higher = better', null),
  // Foot and ankle
  s('American Orthopaedic Foot & Ankle Society Score', 'AOFAS', 'Foot and ankle', '0–100', 'Higher = better', null),
  s('Foot and Ankle Outcome Score', 'FAOS', 'Foot and ankle', '0–100 per subscale', 'Higher = better', null),
  s('Foot and Ankle Ability Measure', 'FAAM', 'Foot and ankle', '0–100 per subscale', 'Higher = better', null),
  s('Olerud-Molander Ankle Score', 'OMAS', 'Foot and ankle', '0–100', 'Higher = better', null),
  s('Oxford Ankle Foot Questionnaire', 'OxAFQ', 'Foot and ankle', '0–100 (transformed)', 'Higher = worse', null),
  // General
  s('Visual Analogue Scale for pain', 'VAS', 'General health and pain', '0–100 mm or 0–10', 'Higher = worse pain', null),
  s('Numeric Rating Scale for pain', 'NRS', 'General health and pain', '0–10', 'Higher = worse pain', null),
  s('EuroQol Five-Dimension Five-Level', 'EQ-5D-5L', 'General health and pain', 'Index utility varies by value set; VAS 0–100', 'Higher utility/VAS = better health', null),
  s('12-Item Short Form Health Survey', 'SF-12', 'General health and pain', '0–100 (PCS and MCS)', 'Higher = better', null),
  s('36-Item Short Form Health Survey', 'SF-36', 'General health and pain', '0–100 per domain', 'Higher = better', null),
  s('Patient-Reported Outcomes Measurement Information System', 'PROMIS', 'General health and pain', 'T-score: mean 50, SD 10', 'Higher = more of the measured construct; direction depends on domain', null),
];

export const SCORE_REGIONS = ['Knee', 'Shoulder', 'Hip', 'Foot and ankle', 'General health and pain'] as const;

export const MCID_NOTE = 'MCID, PASS, and SCB thresholds are population-, procedure-, and time-specific. Enter a threshold only when a supporting study for the relevant population is available.';
