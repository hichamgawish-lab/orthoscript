import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getProject, removeProject, saveProject } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const project = getProject(id);
  if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  return NextResponse.json({ project });
}

export async function PUT(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const existing = getProject(id);
  if (!existing) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || !body.study || !body.sections) return NextResponse.json({ error: 'Invalid project data.' }, { status: 400 });
    const next = {
      ...existing,
      ...body,
      id,
      createdAt: existing.createdAt,
      isDemo: existing.isDemo,
      updatedAt: new Date().toISOString(),
    };
    const saved = await saveProject(next);
    return NextResponse.json({ project: saved });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Could not save the project.' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const existing = getProject(id);
  if (!existing) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  await removeProject(id);
  // Remove project-scoped derived files, but never touch anything outside the data directory.
  const dataDir = path.resolve(process.cwd(), 'data');
  const targets = [path.join(dataDir, 'datasets', `${id}.csv`), path.join(dataDir, 'outputs', id), path.join(dataDir, 'exports', id)];
  for (const target of targets) {
    try {
      const resolved = path.resolve(target);
      if (resolved.startsWith(dataDir + path.sep) && fs.existsSync(resolved)) fs.rmSync(resolved, { recursive: true, force: true });
    } catch { /* best effort */ }
  }
  return NextResponse.json({ ok: true });
}
