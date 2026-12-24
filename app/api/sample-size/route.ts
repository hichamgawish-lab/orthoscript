import { NextResponse } from 'next/server';
import { getProject, mutateDb } from '@/lib/db';
import { runPython } from '@/lib/py';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const projectId = String(body.projectId || '');
    const project = getProject(projectId);
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    const config = { ...(body.config || {}) };
    const numericKeys = ['meanDiff', 'sd', 'correlation', 'p1', 'p2', 'margin', 'hazardRatio', 'eventRate', 'effectSize', 'groups', 'predictors', 'alpha', 'power', 'ratio', 'dropout', 'availableN'];
    for (const k of numericKeys) {
      if (config[k] !== '' && config[k] !== null && config[k] !== undefined) config[k] = Number(config[k]);
    }
    if (config.retrospective) config.retrospective = true;
    if (config.retrospective && (config.availableN === '' || config.availableN === null || config.availableN === undefined)) config.availableN = project.dataset?.nRows || project.analysis?.n || 0;
    const result: any = await runPython('stats_engine.py', { action: 'sample_size', config }, 30000);
    await mutateDb((db) => {
      const p = db.projects.find((x) => x.id === projectId);
      if (!p) throw new Error('Project not found.');
      p.sampleSize = { ...result, config, generatedAt: new Date().toISOString() };
      if (p.methods?.sampleSize) {
        p.methods.sampleSize = {
          ...p.methods.sampleSize,
          method: config.method || p.methods.sampleSize.method,
          retrospective: Boolean(config.retrospective),
          outcomeName: config.outcomeName ?? p.methods.sampleSize.outcomeName,
          meanDiff: config.meanDiff ?? p.methods.sampleSize.meanDiff,
          sd: config.sd ?? p.methods.sampleSize.sd,
          alpha: config.alpha ?? p.methods.sampleSize.alpha,
          power: config.power ?? p.methods.sampleSize.power,
          dropout: config.dropout ?? p.methods.sampleSize.dropout,
          availableN: config.availableN ?? p.methods.sampleSize.availableN,
          source: config.source ?? p.methods.sampleSize.source,
          performed: config.retrospective ? 'No' : 'Yes',
        };
      }
      p.updatedAt = new Date().toISOString();
    });
    return NextResponse.json({ result });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Sample size calculation failed.' }, { status: 400 });
  }
}
