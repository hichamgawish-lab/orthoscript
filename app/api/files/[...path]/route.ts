import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MIME: Record<string, string> = {
  '.png': 'image/png', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.tif': 'image/tiff', '.tiff': 'image/tiff',
  '.csv': 'text/csv; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.zip': 'application/zip', '.ris': 'application/x-research-info-systems', '.bib': 'text/plain; charset=utf-8',
};

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  const outputs = path.resolve(process.cwd(), 'data', 'outputs');
  const target = path.resolve(outputs, ...(segments || []));
  if (!target.startsWith(outputs + path.sep) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 });
  }
  const buf = fs.readFileSync(target);
  const ext = path.extname(target).toLowerCase();
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': String(buf.length),
      'Cache-Control': 'private, max-age=0, must-revalidate',
      'Content-Disposition': 'inline',
    },
  });
}
