import { NextResponse } from 'next/server';
import { lookupReference, parseBibtex, parseReferenceFile, parseRis, verifyReference } from '@/lib/references';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const fd = await req.formData();
      const file = fd.get('file');
      const action = String(fd.get('action') || 'parse_file');
      if (action === 'pdf_extract' && file && typeof file !== 'string') {
        // Used only for literature extraction without creating a reference.
        const buf = Buffer.from(await (file as File).arrayBuffer());
        const fs = await import('fs');
        const path = await import('path');
        const { runPython } = await import('@/lib/py');
        const { uid } = await import('@/lib/defaults');
        const tmp = path.join(process.cwd(), 'data', 'uploads', `${uid('lit')}-${Date.now()}.pdf`);
        fs.mkdirSync(path.dirname(tmp), { recursive: true });
        fs.writeFileSync(tmp, buf);
        try {
          const out = await runPython('doc_engine.py', { action: 'pdf_extract', path: tmp }, 60000);
          return NextResponse.json({ extraction: out });
        } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
      }
      if (!file || typeof file === 'string') return NextResponse.json({ error: 'No file was uploaded.' }, { status: 400 });
      const buf = Buffer.from(await (file as File).arrayBuffer());
      if (buf.length > 25 * 1024 * 1024) return NextResponse.json({ error: 'The file is larger than 25 MB.' }, { status: 400 });
      const parsed = await parseReferenceFile((file as File).name || 'reference', buf);
      return NextResponse.json(parsed);
    }
    const body = await req.json();
    const action = String(body.action || 'lookup');
    if (action === 'lookup') {
      const reference = await lookupReference(String(body.query || ''));
      return NextResponse.json({ references: [reference], notes: [reference.verified ? `Metadata retrieved from ${reference.source}.` : 'Metadata require manual verification.'] });
    }
    if (action === 'verify') {
      if (!body.reference) return NextResponse.json({ error: 'No reference supplied.' }, { status: 400 });
      const reference = await verifyReference(body.reference);
      return NextResponse.json({ reference });
    }
    if (action === 'parse') {
      const text = String(body.text || '');
      if (/^\s*@\w+\s*\{/m.test(text)) {
        const refs = parseBibtex(text);
        return NextResponse.json({ references: refs, notes: [`Parsed ${refs.length} BibTeX record(s). Verify metadata before submission.`] });
      }
      if (/^TY\s+-/m.test(text)) {
        const refs = parseRis(text);
        return NextResponse.json({ references: refs, notes: [`Parsed ${refs.length} RIS record(s). Verify metadata before submission.`] });
      }
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length > 1) {
        const refs = [];
        const notes: string[] = [];
        for (const line of lines.slice(0, 30)) {
          try { const r = await lookupReference(line); refs.push(r); } catch { notes.push(`Could not resolve: ${line.slice(0, 80)}`); }
        }
        if (!refs.length) return NextResponse.json({ error: 'No records could be resolved. Check the DOI, PMID, or citation text.', notes }, { status: 400 });
        return NextResponse.json({ references: refs, notes: [...notes, 'Verify all imported metadata before submission.'] });
      }
      const reference = await lookupReference(text);
      return NextResponse.json({ references: [reference], notes: [] });
    }
    return NextResponse.json({ error: 'Unknown reference action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Reference lookup failed.' }, { status: 400 });
  }
}
