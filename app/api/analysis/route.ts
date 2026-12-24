import { NextResponse } from 'next/server';
import fs from 'fs';
import { datasetFilePath, dataPath, getProject, mutateDb } from '@/lib/db';
import { runPython } from '@/lib/py';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const projectId = String(body.projectId || '');
    const project = getProject(projectId);
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    if (!project.dataset) return NextResponse.json({ error: 'Upload or load a dataset before running the analysis.' }, { status: 400 });
    const dsPath = datasetFilePath(project);
    if (!dsPath || !fs.existsSync(dsPath)) return NextResponse.json({ error: 'The dataset file is missing. Upload it again.' }, { status: 400 });
    const cfg = { ...(body.config || {}) };
    if (!Array.isArray(cfg.outcomes) || !cfg.outcomes.length) return NextResponse.json({ error: 'Add at least one preoperative and postoperative outcome pair.' }, { status: 400 });
    if (!cfg.groupVar) return NextResponse.json({ error: 'Select a group variable.' }, { status: 400 });
    cfg.outcomes = cfg.outcomes.map((o: any) => ({
      label: String(o.label || o.post || 'Outcome'), pre: String(o.pre || ''), post: String(o.post || ''),
      mcid: o.mcid === '' || o.mcid === null || o.mcid === undefined ? null : Number(o.mcid),
    })).filter((o: any) => o.pre && o.post);
    if (!cfg.outcomes.length) return NextResponse.json({ error: 'Each outcome pair needs a preoperative and a postoperative column.' }, { status: 400 });
    cfg.style = {
      palette: cfg.style?.palette || 'navy_teal', dpi: Number(cfg.style?.dpi || 300), width: Number(cfg.style?.width || 6.5),
      height: Number(cfg.style?.height || 4.2), fontSize: Number(cfg.style?.fontSize || 9), showPoints: cfg.style?.showPoints !== false,
    };
    const outputsDir = dataPath('outputs', projectId, 'figures');
    const analysis: any = await runPython('stats_engine.py', {
      action: 'full_analysis', datasetPath: dsPath, projectId, outputsDir, config: cfg,
    }, 180000);
    const saved = await mutateDb((db) => {
      const p = db.projects.find((x) => x.id === projectId);
      if (!p) throw new Error('Project not found.');
      p.analysis = analysis;
      p.analysisConfig = cfg;
      p.updatedAt = new Date().toISOString();
      return p;
    });
    return NextResponse.json({
      analysis, updatedAt: saved.updatedAt,
      notice: 'Analysis completed. If Results text already exists, review whether it is consistent with the new output before generating or replacing it.',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'The statistical analysis failed.' }, { status: 400 });
  }
}
