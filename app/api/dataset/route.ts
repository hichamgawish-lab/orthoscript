import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getProject, datasetFilePath, dataPath, mutateDb } from '@/lib/db';
import { runPython } from '@/lib/py';
import { uid } from '@/lib/defaults';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const ALLOWED = ['.csv', '.tsv', '.txt', '.xlsx', '.xls', '.sav'];

export async function GET(req: Request) {
  const projectId = new URL(req.url).searchParams.get('projectId') || '';
  const project = getProject(projectId);
  if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  if (!project.dataset) return NextResponse.json({ dataset: null, preview: null });
  const file = datasetFilePath(project);
  if (!file || !fs.existsSync(file)) return NextResponse.json({ error: 'The stored dataset file is missing. Upload the dataset again.' }, { status: 404 });
  try {
    const res = await runPython('stats_engine.py', { action: 'inspect_dataset', inputPath: file, fileName: project.dataset.fileName });
    // Apply researcher-defined labels and units without changing the stored file.
    const overrides = new Map((project.dataset.columns || []).map((c) => [c.name, c]));
    const columns = (res.columns || []).map((c: any) => {
      const o = overrides.get(c.name);
      return o ? { ...c, label: o.label || '', unit: o.unit || '' } : c;
    });
    return NextResponse.json({ dataset: project.dataset, preview: { ...res, columns } });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Could not inspect the dataset.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const fd = await req.formData();
    const projectId = String(fd.get('projectId') || '');
    const project = getProject(projectId);
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    const useDemo = String(fd.get('demo') || '') === 'true';
    let inputPath = '';
    let fileName = '';
    let isDemo = false;
    if (useDemo) {
      inputPath = path.join(process.cwd(), 'public', 'demo_acl.csv');
      fileName = 'demo_acl.csv';
      isDemo = true;
      if (!fs.existsSync(inputPath)) return NextResponse.json({ error: 'The bundled demo dataset is missing.' }, { status: 400 });
    } else {
      const file = fd.get('file');
      if (!file || typeof file === 'string') return NextResponse.json({ error: 'Choose a CSV, TSV, XLSX, XLS, or SAV file.' }, { status: 400 });
      const original = (file as File).name || 'dataset.csv';
      const ext = path.extname(original).toLowerCase();
      if (!ALLOWED.includes(ext)) return NextResponse.json({ error: `Unsupported file type "${ext || 'unknown'}". Supported formats: CSV, TSV, XLSX, XLS, and SAV. Use the "Clear warning" rule: if a format cannot be parsed, the app tells you and does not simulate a result.` }, { status: 400 });
      const buf = Buffer.from(await (file as File).arrayBuffer());
      if (buf.length > 25 * 1024 * 1024) return NextResponse.json({ error: 'The dataset is larger than 25 MB. Split the file or upload a reduced analysis table.' }, { status: 400 });
      const safe = original.replace(/[^A-Za-z0-9._-]/g, '_');
      const upload = dataPath('uploads', `${projectId}-${Date.now()}-${safe}`);
      fs.writeFileSync(upload, buf);
      inputPath = upload;
      fileName = original;
    }
    const outputPath = dataPath('datasets', `${projectId}.csv`);
    const res: any = await runPython('stats_engine.py', { action: 'inspect_dataset', inputPath, outputPath, fileName });
    const dataset = {
      fileName, path: `datasets/${projectId}.csv`, nRows: res.nRows, nCols: res.nCols, uploadedAt: new Date().toISOString(),
      missingCells: res.missingCells || 0, columns: res.columns || [], issues: res.issues || [], isDemo,
    };
    await mutateDb((db) => {
      const p = db.projects.find((x) => x.id === projectId);
      if (!p) throw new Error('Project not found.');
      p.dataset = dataset;
      delete p.analysis;
      p.updatedAt = new Date().toISOString();
    });
    return NextResponse.json({ dataset, preview: res, warning: 'The original uploaded file was preserved. Results from any earlier dataset were cleared.' });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Dataset upload failed.' }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const projectId = String(body.projectId || '');
    const changes: { name: string; label?: string; unit?: string }[] = Array.isArray(body.columns) ? body.columns : [];
    const updated = await mutateDb((db) => {
      const p = db.projects.find((x) => x.id === projectId);
      if (!p) throw new Error('Project not found.');
      if (!p.dataset) throw new Error('No dataset is loaded.');
      const map = new Map(changes.map((c) => [c.name, c]));
      p.dataset.columns = (p.dataset.columns || []).map((c) => {
        const ch = map.get(c.name);
        return ch ? { ...c, label: String(ch.label ?? c.label ?? '').slice(0, 120), unit: String(ch.unit ?? c.unit ?? '').slice(0, 40) } : c;
      });
      p.updatedAt = new Date().toISOString();
      return p.dataset;
    });
    return NextResponse.json({ dataset: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Could not update variable metadata.' }, { status: 400 });
  }
}
