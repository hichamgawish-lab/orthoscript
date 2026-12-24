import { NextResponse } from 'next/server';
import { listProjects, mutateDb } from '@/lib/db';
import { createBlankProject, sectionProgress } from '@/lib/defaults';
import { uid } from '@/lib/defaults';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const projects = listProjects();
  const summaries = projects.map((p) => ({
    id: p.id, isDemo: p.isDemo || false, createdAt: p.createdAt, updatedAt: p.updatedAt,
    title: p.study?.title || 'Untitled research project', subspecialty: p.study?.subspecialty || '', design: p.study?.design || '', journal: p.study?.journal || '',
    progress: sectionProgress(p), approvedCount: Object.values(p.sections || {}).filter((s) => s?.approved).length,
    references: p.references?.length || 0, datasetRows: p.dataset?.nRows || 0, hasAnalysis: Boolean(p.analysis),
    resultsPresent: Boolean(p.sections?.results?.content?.trim()), abstractApproved: Boolean(p.sections?.abstract?.approved),
  }));
  return NextResponse.json({ projects: summaries });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const title = String(body.title || '').trim();
    if (!title) return NextResponse.json({ error: 'Enter a preliminary study title.' }, { status: 400 });
    if (title.length > 300) return NextResponse.json({ error: 'The title is too long.' }, { status: 400 });
    const id = uid('proj');
    const project = createBlankProject(id);
    project.study.title = title;
    project.study.subspecialty = String(body.subspecialty || '').trim();
    project.study.design = String(body.design || '').trim();
    project.study.journal = String(body.journal || '').trim();
    project.study.loe = String(body.loe || '').trim();
    project.study.language = body.language === 'British English' ? 'British English' : 'American English';
    project.results = { style: 'standard', notes: '' } as any;
    await mutateDb((db) => { db.projects.unshift(project); });
    return NextResponse.json({ project }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Could not create the project.' }, { status: 500 });
  }
}
