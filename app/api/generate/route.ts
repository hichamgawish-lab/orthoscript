import { NextResponse } from 'next/server';
import { getProject } from '@/lib/db';
import { composeSection, generateKeywords, generateTitles } from '@/lib/composer';
import { aiConfig, generateWithAI } from '@/lib/ai';
import { CORE_APPROVAL_KEYS, SECTION_LABELS } from '@/lib/constants';
import type { SectionKey } from '@/lib/types';
import type { ComposerAction } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const SECTION_KEYS: SectionKey[] = ['introduction', 'methods', 'results', 'discussion', 'strengths', 'conclusion', 'abstract'];
const ACTIONS: ComposerAction[] = ['generate', 'regenerate', 'expand', 'shorten', 'improve'];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const projectId = String(body.projectId || '');
    const section = String(body.section || '') as SectionKey;
    const action = String(body.action || 'generate') as ComposerAction;
    const options = body.options || {};
    if (!SECTION_KEYS.includes(section)) return NextResponse.json({ error: 'Unknown manuscript section.' }, { status: 400 });
    if (!ACTIONS.includes(action)) return NextResponse.json({ error: 'Unknown writing action.' }, { status: 400 });
    const project = getProject(projectId);
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const contentActions: ComposerAction[] = ['generate', 'regenerate', 'expand'];
    if (section === 'results' && contentActions.includes(action) && !project.analysis) {
      return NextResponse.json({ error: 'Run the statistical analysis before generating the Results section. The writer will not invent numerical results.' }, { status: 409 });
    }
    if (section === 'abstract' && contentActions.includes(action)) {
      const pending = CORE_APPROVAL_KEYS.filter((k) => !project.sections[k]?.approved);
      if (pending.length) {
        return NextResponse.json({ error: `The abstract is locked until all core sections are approved. Pending: ${pending.map((k) => SECTION_LABELS[k]).join(', ')}.` }, { status: 409 });
      }
    }
    if ((action === 'shorten' || action === 'improve') && !project.sections[section]?.content?.trim()) {
      return NextResponse.json({ error: `There is no ${SECTION_LABELS[section]} text to ${action}. Generate the section first.` }, { status: 400 });
    }
    const localDraft = composeSection(project, section, action, options);
    const cfg = aiConfig();
    let mode: 'ai' | 'local' = 'local';
    let warning: string | undefined;
    let content = localDraft;
    if (cfg.configured) {
      try {
        content = await generateWithAI(project, section, action, localDraft, options);
        mode = 'ai';
      } catch (err: any) {
        warning = `The AI provider could not complete the request (${String(err?.message || 'unknown error').slice(0, 220)}). The local scientific composer draft was returned instead.`;
        content = localDraft;
        mode = 'local';
      }
    }
    return NextResponse.json({
      content, mode, warning, localDraft, action, section,
      ai: { configured: cfg.configured, provider: cfg.provider, model: cfg.model },
      suggestions: section === 'abstract' ? { keywords: generateKeywords(project), titles: generateTitles(project) } : undefined,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Text generation failed.' }, { status: 500 });
  }
}
