import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getProject, dataPath } from '@/lib/db';
import { runPython } from '@/lib/py';
import { formatReferenceList, renumberProject } from '@/lib/references-format';
import { runReview } from '@/lib/review';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

const ALLOWED = ['manuscript_docx', 'manuscript_pdf', 'blinded_docx', 'title_page_docx', 'section_docx', 'tables_xlsx', 'table_xlsx', 'table_docx', 'tables_docx', 'stats_xlsx', 'stats_csv', 'analysis_code', 'references_ris', 'references_bibtex', 'checklist_csv', 'quality_report', 'figure', 'submission_zip'];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const projectId = String(body.projectId || '');
    const type = String(body.type || '');
    const options = body.options || {};
    if (!ALLOWED.includes(type)) return NextResponse.json({ error: 'Unknown export type.' }, { status: 400 });
    const project = getProject(projectId);
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    if ((type === 'figure' || type === 'table_xlsx' || type === 'table_docx') && !project.analysis) {
      return NextResponse.json({ error: 'Run the statistical analysis before exporting tables or figures.' }, { status: 400 });
    }
    // Exports use citations renumbered by first appearance, without changing the saved project.
    const exportProject = renumberProject({ ...project, study: { ...project.study, referenceStyle: options.citationStyle || project.study.referenceStyle } });
    const formattedReferences = formatReferenceList(exportProject, options.citationStyle || project.study.referenceStyle);
    let review: any;
    try { review = runReview(project); } catch (err) { review = { guideline: {}, checklist: [], groups: [] }; }
    const outputsDir = dataPath('exports', projectId);
    const result: any = await runPython('doc_engine.py', {
      action: 'export', type, project: exportProject, options, formattedReferences, review, outputsDir,
    }, 180000);
    const filePath = result.path;
    if (!filePath || !fs.existsSync(filePath)) return NextResponse.json({ error: 'The export file could not be created.' }, { status: 500 });
    const buf = fs.readFileSync(filePath);
    const fileName = String(result.fileName || path.basename(filePath)).replace(/["\r\n]/g, '');
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': result.mime || 'application/octet-stream',
        'Content-Length': String(buf.length),
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
        'X-Export-File': fileName,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Export failed.' }, { status: 400 });
  }
}
