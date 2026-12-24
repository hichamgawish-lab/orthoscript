import type { Project, Reference } from './types';

const SECTION_ORDER: (keyof Project['sections'])[] = ['introduction', 'methods', 'results', 'discussion', 'strengths', 'conclusion', 'abstract'];

/** Renumber numeric citations in order of first appearance, appending uncited references. */
export function renumberProject(project: Project): Project {
  const refs = project.references || [];
  const order: number[] = [];
  const add = (n: number) => { if (n >= 1 && n <= refs.length && !order.includes(n)) order.push(n); };
  for (const key of SECTION_ORDER) {
    const text = project.sections[key]?.content || '';
    for (const m of text.match(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g) || []) {
      for (const part of m.slice(1, -1).split(',')) {
        const r = part.trim().split(/[–-]/).map((x) => Number(x.trim()));
        if (r.length === 2 && r.every(Number.isFinite)) for (let i = r[0]; i <= r[1]; i++) add(i);
        else if (Number.isFinite(r[0])) add(r[0]);
      }
    }
  }
  refs.forEach((_r, i) => add(i + 1));
  const map = new Map<number, number>();
  order.forEach((oldN, idx) => map.set(oldN, idx + 1));
  const remapGroup = (inner: string): string => {
    const out: number[] = [];
    for (const part of inner.split(',')) {
      const r = part.trim().split(/[–-]/).map((x) => Number(x.trim()));
      if (r.length === 2 && r.every(Number.isFinite)) { for (let i = r[0]; i <= r[1]; i++) out.push(map.get(i) ?? i); }
      else if (Number.isFinite(r[0])) out.push(map.get(r[0]) ?? r[0]);
    }
    const uniq = Array.from(new Set(out)).sort((a, b) => a - b);
    const chunks: string[] = [];
    let i = 0;
    while (i < uniq.length) {
      let j = i;
      while (j + 1 < uniq.length && uniq[j + 1] === uniq[j] + 1) j++;
      if (j - i >= 2) chunks.push(`${uniq[i]}–${uniq[j]}`);
      else for (let k = i; k <= j; k++) chunks.push(String(uniq[k]));
      i = j + 1;
    }
    return `[${chunks.join(',')}]`;
  };
  const sections = { ...project.sections };
  for (const key of SECTION_ORDER) {
    const s = sections[key];
    if (!s) continue;
    sections[key] = { ...s, content: (s.content || '').replace(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (_m, inner) => remapGroup(inner)) };
  }
  return { ...project, sections, references: order.map((oldN) => refs[oldN - 1]) };
}

export function citationCounts(project: Project): { number: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const key of SECTION_ORDER) {
    const text = project.sections[key]?.content || '';
    for (const m of text.match(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g) || []) {
      for (const part of m.slice(1, -1).split(',')) {
        const r = part.trim().split(/[–-]/).map((x) => Number(x.trim()));
        if (r.length === 2 && r.every(Number.isFinite)) for (let i = r[0]; i <= r[1]; i++) counts.set(i, (counts.get(i) || 0) + 1);
        else if (Number.isFinite(r[0])) counts.set(r[0], (counts.get(r[0]) || 0) + 1);
      }
    }
  }
  return Array.from(counts.entries()).sort((a, b) => a[0] - b[0]).map(([number, count]) => ({ number, count }));
}

function pages(ref: Reference): string {
  if (ref.pages) return ref.pages;
  return '';
}

function volumeIssue(ref: Reference): string {
  let s = '';
  if (ref.volume) s += ref.volume;
  if (ref.issue) s += `(${ref.issue})`;
  return s;
}

function cleanAuthors(ref: Reference): string {
  return (ref.authors || '').replace(/,\s*et al\.?$/i, ', et al').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
}

function authorsAPA(ref: Reference): string {
  const parts = (ref.authors || '').split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);
  // Keep "et al." and simple surname-initial pairs as supplied; APA ordering is preserved without inventing initials.
  const out = parts.map((p) => p.replace(/\bet al\.?$/i, 'et al.')).join(', ');
  return out || 'Author not listed';
}

export function formatReference(ref: Reference, style: string, n: number, includeNumber = true): string {
  const authors = cleanAuthors(ref) || 'Author not listed';
  const title = (ref.title || 'Title not listed').replace(/\.$/, '');
  const journal = ref.journal || 'Journal not listed';
  const year = ref.year || 'Year not listed';
  const vi = volumeIssue(ref);
  const pg = pages(ref);
  const doi = ref.doi ? `doi:${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : '';
  const pmid = ref.pmid ? `PMID: ${ref.pmid}` : '';
  const tail = [doi, pmid].filter(Boolean).join('. ');
  const st = (style || 'vancouver').toLowerCase();

  if (st === 'apa') {
    const base = `${authorsAPA(ref)} (${year}). ${title}. ${journal}${vi ? `, ${vi}` : ''}${pg ? `, ${pg}` : ''}.${ref.doi ? ` https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : ''}`;
    return base;
  }
  if (st === 'harvard') {
    const base = `${authors}. (${year}). ${title}. ${journal}, ${vi}${pg ? `, pp. ${pg}` : ''}.${doi ? ` ${doi}.` : ''}`;
    return base;
  }
  if (st === 'chicago') {
    const base = `${authors}. "${title}." ${journal} ${vi} (${year})${pg ? `: ${pg}` : ''}.${ref.doi ? ` https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : ''}`;
    return base;
  }
  const num = includeNumber ? `${n}. ` : '';
  if (st === 'ama' || st === 'ajsm') {
    return `${num}${authors}. ${title}. ${journal}. ${year};${vi}${pg ? `:${pg}` : ''}.${doi ? ` ${doi}.` : ''}${pmid ? ` ${pmid}.` : ''}`;
  }
  // Vancouver and JBJS-like numbered styles
  return `${num}${authors}. ${title}. ${journal}. ${year};${vi}${pg ? `:${pg}` : ''}.${tail ? ` ${tail}.` : ''}`;
}

export function formatReferenceList(project: Project, style?: string): string[] {
  const st = style || project.study.referenceStyle || 'vancouver';
  return (project.references || []).map((r, i) => formatReference(r, st, i + 1));
}

export function referenceExportData(ref: Reference, n: number) {
  const authorList = (ref.authors || '').split(/,\s*/).map((a) => a.trim()).filter(Boolean);
  return {
    n, authors: authorList, title: ref.title, journal: ref.journal, year: ref.year, volume: ref.volume || '', issue: ref.issue || '',
    pages: ref.pages || '', doi: ref.doi || '', pmid: ref.pmid || '', abstract: ref.abstract || '',
  };
}
