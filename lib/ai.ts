import type { Project, SectionKey } from './types';
import { formatReferenceList } from './references-format';
import { AI_PHRASES, SECTION_LABELS } from './constants';
import type { ComposerAction } from './constants';

export interface AIConfig { configured: boolean; provider: string; model: string; }

export function aiConfig(): AIConfig {
  const ark = process.env.ARK_API_KEY;
  const generic = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
  const configured = Boolean(ark || generic);
  const provider = process.env.AI_PROVIDER || (ark && !process.env.AI_API_KEY && !process.env.OPENAI_API_KEY ? 'BytePlus ModelArk' : 'OpenAI-compatible');
  const model = process.env.AI_MODEL || process.env.ARK_MODEL || process.env.OPENAI_MODEL || (ark ? 'doubao-seed-1-6-250615' : 'gpt-4o-mini');
  return { configured, provider, model };
}

function endpoint(): string {
  const base = process.env.AI_BASE_URL || process.env.ARK_BASE_URL || (process.env.ARK_API_KEY && !process.env.AI_API_KEY && !process.env.OPENAI_API_KEY ? 'https://ark.ap-southeast.bytepluses.com/api/v3' : 'https://api.openai.com/v1');
  return /\/chat\/completions\/?$/.test(base) ? base : `${base.replace(/\/+$/, '')}/chat/completions`;
}

function evidenceContext(project: Project): string {
  const refs = project.references || [];
  if (!refs.length) return 'No references are available. Do not include any citation or claim about prior literature.';
  return refs.map((r, i) => {
    const ev = r.evidence;
    const bits = [`[${i + 1}] ${r.authors}. ${r.title}. ${r.journal}. ${r.year}${r.volume ? `;${r.volume}` : ''}${r.pages ? `:${r.pages}` : ''}.${r.doi ? ` doi:${r.doi}` : ''}`];
    if (r.abstract) bits.push(`Abstract/available text: ${r.abstract.slice(0, 1200)}`);
    if (r.excerpt) bits.push(`Full-text excerpt (first part): ${r.excerpt.slice(0, 5000)}`);
    if (ev) {
      bits.push(`Researcher-recorded evidence (${ev.sourceLevel || 'source level not recorded'}): design=${ev.design || 'NR'}; n=${ev.sampleSize || 'NR'}; population=${ev.population || 'NR'}; intervention=${ev.intervention || 'NR'}; comparator=${ev.comparator || 'NR'}; follow-up=${ev.followup || 'NR'}; findings=${ev.findings || 'NR'}; limitations=${ev.limitations || 'NR'}; conclusions=${ev.conclusions || 'NR'}.`);
    }
    return bits.join(' ');
  }).join('\n');
}

function compactProject(project: Project): string {
  const s = project.study;
  const a = project.analysis;
  const ctx: any = {
    study: {
      title: s.title, subspecialty: s.subspecialty, pathology: s.pathology, intervention: s.intervention, design: s.design, levelOfEvidence: s.loe,
      researchQuestion: s.question, primaryOutcome: s.primaryOutcome, secondaryOutcomes: s.secondaryOutcomes, targetJournal: s.journal, english: s.language,
      referenceStyle: s.referenceStyle,
    },
    introductionInputs: project.intro,
    methodsInputs: project.methods,
    sampleSizeStatement: project.sampleSize?.statement || null,
    strengthsCandidates: (project.strengths?.candidates || []).filter((c) => c.selected),
    discussionInputs: project.discussion,
    conclusionInputs: project.conclusion,
    abstractSettings: { format: project.abstract?.format, maxWords: project.abstract?.maxWords, keywords: project.abstract?.keywords },
    references: formatReferenceList(project),
    evidenceContext: evidenceContext(project),
    analysis: a ? {
      n: a.n, groups: a.groups, generatedAt: a.generatedAt, software: a.software, config: a.config,
      narrative: a.narrative?.paragraphs,
      tables: Object.fromEntries(Object.entries(a.tables || {}).map(([k, t]) => [k, { title: t.title, rows: t.rows.map((r) => r.cells), footnotes: t.footnotes }])),
      figures: (a.figures || []).map((f, i) => ({ number: i + 1, title: f.title, caption: f.caption })),
      regression: a.regression?.diagnostics, survival: a.survival,
    } : null,
    currentSections: Object.fromEntries((['introduction', 'methods', 'results', 'discussion', 'strengths', 'conclusion', 'abstract'] as SectionKey[]).map((k) => [k, project.sections[k]?.content || ''])),
  };
  return JSON.stringify(ctx, null, 1);
}

const SYSTEM_PROMPT = `You are a senior academic orthopaedic surgeon, methodologist, and medical biostatistician who writes for Q1 orthopaedic journals (AJSM, JBJS, KSSTA, Arthroscopy, CORR, BJJ, JSES, OJSM, International Orthopaedics, Injury). You edit a researcher's manuscript section.

Non-negotiable rules:
- Use only the facts, numbers, references, and analysis outputs supplied in the context. Never invent, recalculate, or alter a numerical result, p value, confidence interval, sample size, group name, reference, author, or citation.
- Never invent ethics approval, trial registration, surgical steps, or study details. If a required fact is missing, write a short bracketed flag: [Missing information: ...].
- The statistical analysis was computed externally. Treat it as final. Distinguish statistical significance from clinical relevance. Do not use causal language for nonrandomized designs. Do not treat a nonsignificant difference as equivalence.
- Cite prior studies only with the supplied reference numbers in square brackets, for example [2] or [1,3]. Do not cite a reference for a claim it does not support. If only metadata is available, phrase claims cautiously and flag verification.
- Write natural, precise academic English in the requested variant (American or British). Avoid these phrases and similar filler: "delve into", "underscores the importance", "pivotal role", "testament to", "multifaceted approach", "ever-evolving landscape", "valuable insights", "paves the way", "paradigm shift", "comprehensive understanding", "promising avenue", "it is worth noting". Do not use em dashes excessively. Do not add generic introductory or concluding sentences.
- Preserve the researcher's intended meaning and all citations already present unless an action specifically asks for language editing.
- For Results: report only what the statistical outputs show. Do not interpret mechanisms or cite literature. Reference tables and figures appropriately.
- For Discussion: state principal findings, whether the hypothesis was supported, compare with supplied literature, acknowledge differences in populations/instruments/follow-up, and separate demonstrated findings from proposed explanations.
- For Conclusion: answer the aim directly; do not introduce new information or overstate certainty.
- For Abstract: keep every numerical value identical to the manuscript; stay within the word limit; follow the requested structure.
- Output only the manuscript section text (with headings when the section needs them). No preamble, no markdown code fence.`;

function actionInstruction(action: ComposerAction, section: SectionKey, options: any): string {
  const label = SECTION_LABELS[section];
  const base = `Section: ${label}. Action: ${action}.`;
  const extra: Record<string, string> = {
    generate: 'Write the complete section from the structured inputs, references, and analysis output.',
    regenerate: 'Rewrite the section from the structured inputs with a different sentence rhythm and organization, while keeping all facts and citations unchanged.',
    expand: 'Expand the current draft using only facts already in the context. Add necessary scientific detail, explanations of design choices, and linking sentences. Do not add new data or references. Length may increase by about 25–40%.',
    shorten: 'Tighten the current draft by about 25–35% without removing any numerical result, citation, key limitation, or the direct answer to the aim. Remove redundancy and filler.',
    improve: 'Improve scientific English, clarity, precision, and flow. Preserve all facts, numbers, citations, and the researcher’s meaning. Remove generic AI-style phrases. Keep a similar length.',
  };
  let out = `${base} ${extra[action] || ''}`;
  if (options?.style) out += ` Requested results style: ${options.style}.`;
  if (options?.wordTarget) out += ` Target length: about ${options.wordTarget} words.`;
  if (section === 'results') out += ' Do not include literature citations in Results.';
  if (section === 'abstract') out += ` Abstract format: ${options?.format || 'formatA'}; maximum ${options?.maxWords || 300} words; include keywords: ${(options?.keywords || []).join(', ') || 'generate 4–8'}.`;
  if (section === 'discussion') out += ' Use the researcher-recorded evidence for prior studies. State the source level when known.';
  return out;
}

export async function generateWithAI(project: Project, section: SectionKey, action: ComposerAction, localDraft: string, options: any = {}): Promise<string> {
  const cfg = aiConfig();
  if (!cfg.configured) throw new Error('No AI model key is configured.');
  const key = process.env.AI_API_KEY || process.env.ARK_API_KEY || process.env.OPENAI_API_KEY || '';
  const current = project.sections?.[section]?.content || '';
  const userMessage = `${actionInstruction(action, section, options)}

CURRENT SECTION TEXT:
"""
${current || '(empty)'}
"""

LOCAL COMPOSER DRAFT (fact-checked draft generated from the same context; use it as a basis, but improve the writing):
"""
${localDraft}
"""

PROJECT CONTEXT (author and patient identifiers excluded; no patient-level rows are sent):
${compactProject(project)}

Banned phrases to avoid: ${AI_PHRASES.join('; ')}.
Output only the ${SECTION_LABELS[section]} text.`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(endpoint(), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, signal: ctrl.signal,
      body: JSON.stringify({
        model: cfg.model, temperature: action === 'improve' || action === 'shorten' ? 0.15 : 0.3, max_tokens: 4000,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userMessage }],
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`AI provider returned ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('AI provider returned an empty response.');
    return content.trim().replace(/^```(?:markdown|text)?\s*/i, '').replace(/```$/, '').trim();
  } finally { clearTimeout(timer); }
}
