import fs from 'fs';
import path from 'path';
import type { Reference } from './types';
import { runPython } from './py';
import { uid } from './defaults';

const UA = 'OrthoScript/1.0 (scientific manuscript workstation; mailto:research@orthoscript.local)';

function cleanDoi(value: string): string {
  return value.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').replace(/[.,;)\]]+$/, '');
}

function cleanHtml(value: any): string {
  return String(value || '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
}

function initials(given: string): string {
  return (given || '').split(/[\s.-]+/).filter(Boolean).map((p) => p[0]?.toUpperCase() || '').join('');
}

function crossrefToRef(m: any): Reference {
  const authors = (m.author || []).map((a: any) => `${a.family || ''} ${initials(a.given || '')}`.trim()).filter(Boolean);
  const year = m.issued?.['date-parts']?.[0]?.[0] || m.published?.['date-parts']?.[0]?.[0] || '';
  const pages = m.page || '';
  return {
    id: uid('ref'), authors: authors.length ? authors.join(', ') + (authors.length > 6 ? ', et al' : '') : '',
    title: cleanHtml(Array.isArray(m.title) ? m.title[0] : m.title) || '', journal: cleanHtml(Array.isArray(m['container-title']) ? m['container-title'][0] : m['container-title']) || '',
    year: String(year || ''), volume: m.volume || '', issue: m.issue || '', pages: String(pages), doi: cleanDoi(m.DOI || ''), pmid: '',
    abstract: cleanHtml(m.abstract || ''), source: 'Crossref (verified metadata)', verified: true, fullTextAvailable: false, addedAt: new Date().toISOString(),
  };
}

async function fetchJson(url: string, timeoutMs = 15000): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`Request failed with status ${res.status}.`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

async function lookupDoi(doi: string): Promise<Reference> {
  const d = cleanDoi(doi);
  const data = await fetchJson(`https://api.crossref.org/works/${encodeURIComponent(d)}`);
  if (!data?.message) throw new Error('No record was found for this DOI.');
  const ref = crossrefToRef(data.message);
  if (ref.doi && ref.doi.toLowerCase() !== d.toLowerCase()) ref.doi = d;
  return ref;
}

async function lookupPmid(pmid: string): Promise<Reference> {
  const id = pmid.replace(/\D/g, '');
  const data = await fetchJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${id}&retmode=json`);
  const rec = data?.result?.[id];
  if (!rec) throw new Error('No PubMed record was found for this PMID.');
  const authors = (rec.authors || []).map((a: any) => `${a.name || ''}`).join(', ');
  // PubMed esummary shows author names as "Smith J"; format to "Smith J" is acceptable here.
  let doi = '';
  let pmc = '';
  for (const a of rec.articleids || []) {
    if (a.idtype === 'doi') doi = cleanDoi(a.value);
    if (a.idtype === 'pmc') pmc = a.value;
  }
  return {
    id: uid('ref'), authors, title: cleanHtml(rec.title || '').replace(/\.$/, ''), journal: rec.source || '', year: String(rec.pubdate || '').slice(0, 4),
    volume: rec.volume || '', issue: rec.issue || '', pages: rec.pages || '', doi, pmid: id, abstract: '',
    source: 'PubMed (verified metadata)', verified: true, fullTextAvailable: Boolean(pmc), addedAt: new Date().toISOString(),
  };
}

async function crossrefSearch(query: string): Promise<Reference> {
  const data = await fetchJson(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(query)}&rows=1`);
  const item = data?.message?.items?.[0];
  if (!item) throw new Error('No matching bibliographic record was found. Add the reference manually.');
  const ref = crossrefToRef(item);
  ref.source = 'Crossref search (verify against the source article)';
  return ref;
}

export async function lookupReference(input: string): Promise<Reference> {
  const q = input.trim();
  if (!q) throw new Error('Enter a DOI, PMID, PubMed link, or citation text.');
  const doiMatch = q.match(/10\.\d{4,9}\/[^\s"<>]+/i);
  if (doiMatch) return lookupDoi(doiMatch[0]);
  const pmidMatch = q.match(/(?:pubmed\.ncbi\.nlm\.nih\.gov\/|PMID[:\s]*)(\d{5,9})/i);
  if (pmidMatch) return lookupPmid(pmidMatch[1]);
  if (/^\d{5,9}$/.test(q)) return lookupPmid(q);
  // A plain URL or bibliographic string: try Crossrefbibliographic search.
  return crossrefSearch(q.replace(/^https?:\/\/\S+$/i, (u) => u).replace(/[<>]/g, ' '));
}

export function parseRis(text: string): Reference[] {
  const records = text.replace(/\r/g, '').split(/\nER\s*-/).map((r) => r.trim()).filter(Boolean);
  const out: Reference[] = [];
  for (const rec of records) {
    const tags: Record<string, string[]> = {};
    for (const line of rec.split('\n')) {
      const m = line.match(/^([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/);
      if (!m) continue;
      (tags[m[1]] ||= []).push(m[2].trim());
    }
    const authors = (tags.AU || []).map((a) => {
      if (a.includes(',')) { const [last, first] = a.split(',').map((x) => x.trim()); return `${last} ${initials(first)}`.trim(); }
      return a;
    });
    const start = (tags.SP || [''])[0]; const end = (tags.EP || [''])[0];
    const title = (tags.TI || tags.T1 || [''])[0];
    if (!title && !authors.length) continue;
    out.push({
      id: uid('ref'), authors: authors.join(', '), title, journal: (tags.JO || tags.JF || tags.T2 || [''])[0], year: (tags.PY || tags.Y1 || [''])[0]?.slice(0, 4) || '',
      volume: (tags.VL || [''])[0], issue: (tags.IS || [''])[0], pages: start ? (end ? `${start}-${end}` : start) : '', doi: cleanDoi((tags.DO || [''])[0] || ''), pmid: (tags.PMID || [''])[0] || '',
      abstract: (tags.AB || tags.N2 || [''])[0] || '', source: 'RIS import (verify metadata)', verified: false, fullTextAvailable: false, addedAt: new Date().toISOString(),
    });
  }
  return out;
}

function bibValue(body: string, field: string): string {
  const re = new RegExp(`${field}\\s*=\\s*(?:\\{([\\s\\S]*?)\\}|"([\\s\\S]*?)"|(\\d+))\\s*,?`, 'i');
  const m = body.match(re);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

function bibAuthors(raw: string): string {
  return raw.split(/\s+and\s+/i).map((a) => {
    const t = a.trim();
    if (t.includes(',')) { const [last, first] = t.split(',').map((x) => x.trim()); return `${last} ${initials(first)}`.trim(); }
    const parts = t.split(/\s+/); return parts.length > 1 ? `${parts[parts.length - 1]} ${initials(parts.slice(0, -1).join(' '))}` : t;
  }).join(', ');
}

export function parseBibtex(text: string): Reference[] {
  const out: Reference[] = [];
  const entries = text.match(/@\w+\s*\{[\s\S]*?\n?\}/g) || [];
  for (const entry of entries) {
    const body = entry.slice(entry.indexOf('{') + 1);
    const title = bibValue(body, 'title'); const authors = bibAuthors(bibValue(body, 'author'));
    if (!title && !authors) continue;
    out.push({
      id: uid('ref'), authors, title, journal: bibValue(body, 'journal') || bibValue(body, 'booktitle'), year: bibValue(body, 'year'),
      volume: bibValue(body, 'volume'), issue: bibValue(body, 'number') || bibValue(body, 'issue'), pages: bibValue(body, 'pages').replace(/--/g, '-'),
      doi: cleanDoi(bibValue(body, 'doi')), pmid: bibValue(body, 'pmid'), abstract: bibValue(body, 'abstract') || '',
      source: 'BibTeX import (verify metadata)', verified: false, fullTextAvailable: false, addedAt: new Date().toISOString(),
    });
  }
  return out;
}

export async function parseReferenceFile(fileName: string, buffer: Buffer): Promise<{ references: Reference[]; notes: string[] }> {
  const ext = path.extname(fileName).toLowerCase();
  const notes: string[] = [];
  if (ext === '.ris' || ext === '.txt' && /^TY\s+-/m.test(buffer.toString('utf8').slice(0, 200))) {
    const refs = parseRis(buffer.toString('utf8'));
    return { references: refs, notes: refs.length ? [`Imported ${refs.length} RIS record(s). Verify metadata before submission.`] : ['No RIS records were found.'] };
  }
  if (ext === '.bib' || ext === '.bibtex') {
    const refs = parseBibtex(buffer.toString('utf8'));
    return { references: refs, notes: refs.length ? [`Imported ${refs.length} BibTeX record(s). Verify metadata before submission.`] : ['No BibTeX records were found.'] };
  }
  if (ext === '.pdf') {
    const uploadDir = path.join(process.cwd(), 'data', 'uploads');
    fs.mkdirSync(uploadDir, { recursive: true });
    const tmp = path.join(uploadDir, `${uid('upload')}-${Date.now()}.pdf`);
    fs.writeFileSync(tmp, buffer);
    let extracted: any;
    try {
      extracted = await runPython('doc_engine.py', { action: 'pdf_extract', path: tmp }, 60000);
    } catch (err: any) {
      fs.rmSync(tmp, { recursive: true, force: true });
      throw new Error(`Could not read the PDF: ${err.message}`);
    }
    const text: string = extracted?.text || '';
    const doiMatch = text.match(/10\.\d{4,9}\/[^\s"<>)]+/i);
    const pmidMatch = text.match(/PMID[:\s]*(\d{5,9})/i);
    let ref: Reference | null = null;
    if (doiMatch) {
      try { ref = await lookupDoi(doiMatch[0]); notes.push('DOI was found in the PDF and metadata were verified through Crossref.'); } catch { notes.push('A DOI was found in the PDF but Crossref lookup failed. Metadata were extracted from the PDF and require verification.'); }
    }
    if (!ref && pmidMatch) {
      try { ref = await lookupPmid(pmidMatch[1]); notes.push('PMID was found in the PDF and metadata were verified through PubMed.'); } catch { notes.push('A PMID was found in the PDF but PubMed lookup failed.'); }
    }
    if (!ref) {
      const lines = text.split(/\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 12);
      const title = lines.slice(0, 8).find((l) => l.length > 25 && !/^(doi|http|www\.|received|accepted|published|©|copyright)/i.test(l)) || cleanHtml(extracted?.metadata?.title || '') || lines[0] || 'Title not extracted';
      const yearMatch = text.match(/\b(19|20)\d{2}\b/);
      ref = {
        id: uid('ref'), authors: cleanHtml(extracted?.metadata?.author || '') || '', title: title.replace(/\s+/g, ' ').slice(0, 300), journal: cleanHtml(extracted?.metadata?.subject || ''),
        year: yearMatch ? yearMatch[0] : '', volume: '', issue: '', pages: '', doi: '', pmid: '', abstract: '', source: 'PDF upload (metadata incomplete; verify against the article)',
        verified: false, fullTextAvailable: true, addedAt: new Date().toISOString(),
      };
      notes.push('No DOI or PMID was found. Title, authors, and journal were extracted heuristically from the PDF and must be verified and completed manually.');
    }
    ref.fullTextAvailable = true;
    ref.excerpt = text.slice(0, 12000);
    fs.rmSync(tmp, { recursive: true, force: true });
    return { references: [ref], notes };
  }
  throw new Error('Unsupported file type. Upload a PDF article, RIS file, or BibTeX file.');
}

export async function verifyReference(ref: Reference): Promise<Reference> {
  try {
    let found: Reference | null = null;
    if (ref.doi) found = await lookupDoi(ref.doi);
    else if (ref.pmid) found = await lookupPmid(ref.pmid);
    else if (ref.title) found = await crossrefSearch(`${ref.authors} ${ref.title} ${ref.journal} ${ref.year}`);
    if (!found) return { ...ref, verified: false };
    return {
      ...ref, authors: ref.authors || found.authors, title: ref.title || found.title, journal: ref.journal || found.journal, year: ref.year || found.year,
      volume: ref.volume || found.volume, issue: ref.issue || found.issue, pages: ref.pages || found.pages, doi: ref.doi || found.doi, pmid: ref.pmid || found.pmid,
      abstract: ref.abstract || found.abstract, verified: true, source: ref.doi || ref.pmid ? `${found.source}` : 'Crossref search (verify against the source article)',
    };
  } catch {
    return { ...ref, verified: false };
  }
}
