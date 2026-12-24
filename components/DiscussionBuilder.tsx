'use client';

import React, { useMemo, useRef, useState } from 'react';
import type { Project, Reference, ReferenceEvidence } from '@/lib/types';
import { apiJson } from '@/lib/client';
import { uid } from '@/lib/defaults';
import { Badge, Btn, Field, Icon, PageTitle } from './ui';
import EditorSection from './EditorSection';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;

const MAX_ARTICLES = 15;

function defaultEvidence(ref: Reference): ReferenceEvidence {
  return {
    design: '', level: '', sampleSize: '', population: '', intervention: '', comparator: '', followup: '', outcomes: '',
    findings: '', complications: '', limitations: '', conclusions: '', sourceLocation: '',
    sourceLevel: ref.fullTextAvailable ? 'Full text' : (ref.abstract || ref.excerpt ? 'Abstract' : 'Metadata only'), verified: false,
  };
}

function EvidenceEditor({ refItem, index, onChange, onRemove }: { refItem: Reference; index: number; onChange: (ev: ReferenceEvidence) => void; onRemove: () => void }) {
  const ev = refItem.evidence || defaultEvidence(refItem);
  const set = (key: keyof ReferenceEvidence, value: any) => onChange({ ...ev, [key]: value });
  const area = (key: keyof ReferenceEvidence, label: string, placeholder: string, rows = 2) => (
    <Field label={label}><textarea className="input textarea" rows={rows} value={String(ev[key] ?? '')} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} /></Field>
  );
  const input = (key: keyof ReferenceEvidence, label: string, placeholder: string) => (
    <Field label={label}><input className="input" value={String(ev[key] ?? '')} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} /></Field>
  );
  return (
    <div className="evidence-body">
      <div className="evidence-source">
        <div>
          <span className={`source-badge ${ev.sourceLevel === 'Full text' ? 'full' : ev.sourceLevel === 'Abstract' ? 'abstract' : 'meta'}`}><Icon name={ev.sourceLevel === 'Full text' ? 'FileText' : ev.sourceLevel === 'Abstract' ? 'Quote' : 'Info'} size={13} />{ev.sourceLevel || 'Metadata only'}</span>
          {refItem.doi ? <a className="inline-link tiny" href={`https://doi.org/${refItem.doi.replace(/^https?:\/\/doi\.org\//i, '')}`} target="_blank" rel="noreferrer">Open DOI <Icon name="ExternalLink" size={12} /></a> : null}
          {refItem.excerpt ? <span className="tiny muted">Full-text excerpt stored ({Math.round(refItem.excerpt.length / 1000)}k characters) for cautious extraction.</span> : null}
        </div>
        <button type="button" className="icon-btn danger" onClick={onRemove} title="Remove this article from the Discussion matrix"><Icon name="Trash2" size={15} /></button>
      </div>
      {!refItem.fullTextAvailable && !refItem.abstract && !refItem.excerpt ? <div className="hint-box subtle"><Icon name="AlertTriangle" size={15} /><div>Only bibliographic metadata are available. The writer will not attribute findings to this article until you record them from the source.</div></div> : null}
      <div className="grid-2">
        {input('design', 'Study design', 'e.g., Retrospective comparative cohort')}
        <Field label="Level of evidence"><select className="input" value={String(ev.level || '')} onChange={(e) => set('level', e.target.value)}><option value="">Select…</option><option>Level I</option><option>Level II</option><option>Level III</option><option>Level IV</option><option>Level V</option><option>Not applicable</option></select></Field>
      </div>
      <div className="grid-3">
        {input('sampleSize', 'Sample size', 'e.g., 84 patients (42 per group)')}
        {input('followup', 'Follow-up duration', 'e.g., 24 months')}
        {input('level', 'Population', 'e.g., Adults undergoing primary ACLR')}
      </div>
      <div className="grid-2">
        {input('intervention', 'Intervention / index group', 'Procedure, technique, or exposure')}
        {input('comparator', 'Comparator / control', 'e.g., Standard reconstruction')}
      </div>
      {input('outcomes', 'Outcome measures', 'e.g., IKDC, KOOS, graft failure')}
      {area('findings', 'Main findings and numerical results', 'Record the findings exactly as reported, with the time point. Do not paste unverified claims.', 3)}
      {area('complications', 'Complications / adverse events', 'Reported complications and reoperations.', 2)}
      {area('limitations', 'Limitations stated by the authors', 'Do not add limitations the authors did not report unless you label them as your appraisal.', 2)}
      {area('conclusions', 'Conclusions stated by the authors', '', 2)}
      <div className="grid-2">
        <Field label="Source level"><select className="input" value={String(ev.sourceLevel || 'Metadata only')} onChange={(e) => set('sourceLevel', e.target.value as any)}><option>Full text</option><option>Abstract</option><option>Metadata only</option></select></Field>
        {input('sourceLocation', 'Source location (page / table / section)', 'e.g., Table 2, p. 1548')}
      </div>
      <label className="verify-check"><input type="checkbox" checked={Boolean(ev.verified)} onChange={(e) => set('verified', e.target.checked)} /><span><strong>I checked this extraction against the source</strong><em>Only verified extractions count as confirmed comparisons. Unverified entries are flagged in the draft and in Manuscript Review.</em></span></label>
    </div>
  );
}

export default function DiscussionBuilder({ project, onUpdate, toast, onNavigate }: { project: Project; onUpdate: Upd; toast: ToastFn; onNavigate: (k: string) => void }) {
  const d = project.discussion;
  const [openRef, setOpenRef] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [lookup, setLookup] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (key: string, value: any) => onUpdate((p) => ({ ...p, discussion: { ...p.discussion, [key]: value } }));
  const refs = project.references || [];
  const matrixRefs = useMemo(() => refs.filter((r) => r.evidence || r.fullTextAvailable || r.excerpt || (d.selectedRefs || []).includes(r.id)), [refs, d.selectedRefs]);
  const selected = d.selectedRefs || [];

  function addReferences(newRefs: Reference[], notes: string[]) {
    const addedIds: string[] = [];
    onUpdate((p) => {
      let library = [...(p.references || [])];
      let sel = [...(p.discussion.selectedRefs || [])];
      for (const raw of newRefs) {
        const dup = library.find((r) => (raw.doi && r.doi && raw.doi.toLowerCase() === r.doi.toLowerCase()) || (raw.title && r.title && raw.title.toLowerCase().replace(/[^a-z0-9]/g, '') === raw.title.toLowerCase().replace(/[^a-z0-9]/g, '')));
        if (dup) {
          if (!dup.evidence) dup.evidence = defaultEvidence(dup);
          if (dup.excerpt && !dup.excerpt) dup.fullTextAvailable = true;
          if (!sel.includes(dup.id)) sel.push(dup.id);
          addedIds.push(dup.id);
        } else {
          const r: Reference = { ...raw, id: raw.id || uid('ref'), evidence: raw.evidence || defaultEvidence(raw), addedAt: raw.addedAt || new Date().toISOString() };
          library.push(r); sel.push(r.id); addedIds.push(r.id);
        }
      }
      return { ...p, references: library, discussion: { ...p.discussion, selectedRefs: sel.slice(0, MAX_ARTICLES) } };
    });
    return addedIds;
  }

  async function handleFiles(files: FileList | null) {
    if (!files || !files.length) { return; }
    if (matrixRefs.length >= MAX_ARTICLES) { toast(`The Discussion supports a maximum of ${MAX_ARTICLES} articles. Remove one before uploading another.`, 'warning'); if (fileRef.current) fileRef.current.value = ''; return; }
    const list = Array.from(files).slice(0, MAX_ARTICLES - matrixRefs.length);
    setUploading(true);
    let lastAdded: string | null = null;
    try {
      for (const file of list) {
        const fd = new FormData(); fd.append('file', file);
        const res = await apiJson<any>('/api/references', { method: 'POST', body: fd });
        const ids = addReferences(res.references || [], res.notes || []);
        if (ids.length) lastAdded = ids[ids.length - 1];
        const notes = res.notes || [];
        if (notes.length) toast(notes.join(' '), 'info');
      }
      if (lastAdded) { setOpenRef(lastAdded); toast('Article added to the evidence matrix. Record the design, sample size, and main findings from the source before writing.', 'success'); }
    } catch (err: any) { toast(err?.message || 'Could not import the article.', 'error'); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function lookupAndAdd() {
    if (!lookup.trim()) return;
    if (matrixRefs.length >= MAX_ARTICLES) { toast(`The Discussion supports a maximum of ${MAX_ARTICLES} articles.`, 'warning'); return; }
    setLookupBusy(true);
    try {
      const res = await apiJson<any>('/api/references', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'lookup', query: lookup.trim() }) });
      const ids = addReferences(res.references || [], res.notes || []);
      if (ids.length) { setOpenRef(ids[ids.length - 1]); toast('Article added. Metadata only: record findings from the source before citing them.', 'success'); setLookup(''); }
    } catch (err: any) { toast(err?.message || 'Lookup failed.', 'error'); } finally { setLookupBusy(false); }
  }

  function toggleUse(id: string) {
    set('selectedRefs', selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  }
  function updateEvidence(id: string, ev: ReferenceEvidence) {
    onUpdate((p) => ({ ...p, references: (p.references || []).map((r) => (r.id === id ? { ...r, evidence: ev } : r)) }));
  }
  function removeFromMatrix(id: string) {
    onUpdate((p) => ({ ...p, discussion: { ...p.discussion, selectedRefs: (p.discussion.selectedRefs || []).filter((x) => x !== id) }, references: (p.references || []).map((r) => (r.id === id ? { ...r, evidence: undefined, fullTextAvailable: false, excerpt: undefined } : r)) }));
    toast('Removed from the Discussion matrix. The reference remains in the library for other sections.', 'info');
  }

  const left = (
    <div className="panel-inner">
      <div className="panel-head">
        <div className="eyebrow">Module 8 · Discussion builder</div>
        <h2>Compare your findings with the literature, carefully.</h2>
        <p>Upload up to {MAX_ARTICLES} articles. The writer compares them with your actual results only after you record what each article found. It never claims to have read text that is not available.</p>
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">01</span><div><h4>Interpretation of your findings</h4><p>Short notes on likely explanations, consistent or inconsistent literature, and clinical relevance.</p></div></div>
        <Field label="Interpretation notes" hint="Separate demonstrated findings from proposed explanations.">
          <textarea className="input textarea" rows={5} value={d.notes || ''} onChange={(e) => set('notes', e.target.value)} placeholder={'e.g., Retaining the remnant may support graft biology or proprioception, but these mechanisms were not measured.\nSelection and surgeon preference may explain part of the difference.'} />
        </Field>
        <div className="grid-2">
          <Field label="Clinical implications" hint="What can clinicians reasonably take from this study, given its design?">
            <textarea className="input textarea" rows={3} value={d.clinicalImplications || ''} onChange={(e) => set('clinicalImplications', e.target.value)} placeholder="Who may benefit, what remains uncertain, and what should not change yet." />
          </Field>
          <Field label="Uncertainties and future research" hint="Unmeasured mechanisms, follow-up, generalizability, and needed studies.">
            <textarea className="input textarea" rows={3} value={d.uncertainties || ''} onChange={(e) => set('uncertainties', e.target.value)} placeholder="What this study cannot answer and which design would answer it." />
          </Field>
        </div>
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">02</span><div><h4>Articles for comparison</h4><p>PDF articles, RIS, BibTeX, DOI, PMID, or PubMed links. Maximum {MAX_ARTICLES}.</p></div></div>
        <div className="soft-row"><span><Icon name="Library" size={14} /> {matrixRefs.length} / {MAX_ARTICLES} articles in the matrix</span><Badge tone={matrixRefs.length >= MAX_ARTICLES ? 'gold' : 'outline'}>{matrixRefs.length >= MAX_ARTICLES ? 'Limit reached' : `${MAX_ARTICLES - matrixRefs.length} remaining`}</Badge></div>
        <div className="upload-row">
          <input ref={fileRef} type="file" accept=".pdf,.ris,.bib,.bibtex,.txt" multiple hidden onChange={(e) => handleFiles(e.target.files)} />
          <Btn variant="secondary" icon="Upload" loading={uploading} disabled={uploading || matrixRefs.length >= MAX_ARTICLES} onClick={() => fileRef.current?.click()}>Upload PDF / RIS / BibTeX</Btn>
          <span className="muted tiny">Files are parsed on this server. PDFs are read with PyMuPDF; no full-text claim is made for metadata-only records.</span>
        </div>
        <div className="lookup-row">
          <div className="search-wrap grow"><Icon name="Search" size={16} /><input className="input search-input" value={lookup} onChange={(e) => setLookup(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') lookupAndAdd(); }} placeholder="Paste DOI, PMID, PubMed link, or citation text…" /></div>
          <Btn variant="secondary" icon="Plus" loading={lookupBusy} disabled={lookupBusy || !lookup.trim() || matrixRefs.length >= MAX_ARTICLES} onClick={lookupAndAdd}>Add</Btn>
        </div>
        <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>DOI and PMID records are verified against Crossref or PubMed. That verifies the metadata, not the study findings. Record “Main findings” from the source and tick “I checked this extraction” before submission.</div></div>
      </div>

      <div className="input-box">
        <div className="input-box-head"><span className="step-dot">03</span><div><h4>Evidence comparison matrix</h4><p>Open each article, record what it found, and choose whether to compare it in the Discussion.</p></div></div>
        {matrixRefs.length ? matrixRefs.map((r) => {
          const idx = refs.findIndex((x) => x.id === r.id);
          const isOpen = openRef === r.id;
          const isSelected = selected.includes(r.id);
          const ev = r.evidence || defaultEvidence(r);
          const hasFindings = Boolean(ev.findings && ev.findings.trim());
          return (
            <div key={r.id} className={`evidence-card ${isOpen ? 'open' : ''} ${isSelected ? 'selected' : ''}`}>
              <div className="evidence-head">
                <label className="check-wrap" title="Use this article in the Discussion"><input type="checkbox" checked={isSelected} onChange={() => toggleUse(r.id)} /><span /></label>
                <button type="button" className="evidence-title" onClick={() => setOpenRef(isOpen ? null : r.id)}>
                  <span className="evidence-num">[{idx + 1}]</span>
                  <span><strong>{r.authors?.split(',')[0] || 'Author'}{r.authors?.includes(',') ? ' et al.' : ''} ({r.year || 'year?'})</strong><em>{r.title}</em></span>
                </button>
                <div className="evidence-badges">
                  <Badge tone={ev.sourceLevel === 'Full text' ? 'teal' : ev.sourceLevel === 'Abstract' ? 'navy' : 'outline'}>{ev.sourceLevel || 'Metadata only'}</Badge>
                  {ev.verified ? <Badge tone="green">Verified</Badge> : hasFindings ? <Badge tone="gold">Needs check</Badge> : <Badge tone="gold">No findings yet</Badge>}
                </div>
                <button type="button" className="icon-btn" onClick={() => setOpenRef(isOpen ? null : r.id)} aria-label={isOpen ? 'Collapse evidence editor' : 'Expand evidence editor'}><Icon name={isOpen ? 'ChevronUp' : 'ChevronDown'} size={17} /></button>
              </div>
              {isOpen ? <EvidenceEditor refItem={r} index={idx} onChange={(nextEv) => updateEvidence(r.id, nextEv)} onRemove={() => removeFromMatrix(r.id)} /> : null}
            </div>
          );
        }) : (
          <div className="empty-mini">No articles in the matrix yet. Upload a PDF or look up a DOI or PMID above. Validation references already in your library can stay in References and are not counted here.</div>
        )}
        <div className="hint-box subtle"><Icon name="Info" size={16} /><div>{selected.length} article{selected.length === 1 ? '' : 's'} selected for comparison. If none is selected, the writer inserts a clear flag instead of generic “previous studies have shown” language.</div></div>
      </div>

      <div className="soft-row"><Btn size="sm" variant="ghost" icon="Library" onClick={() => onNavigate('references')}>Open full reference library</Btn></div>
    </div>
  );

  return (
    <div className="section-page">
      <PageTitle eyebrow="Module 8" title="Discussion Builder" icon="MessagesSquare" sub="Principal findings, comparison with uploaded literature, proposed explanations, clinical implications, and uncertainties." />
      <EditorSection project={project} section="discussion" onUpdate={onUpdate} toast={toast} left={left} generateLabel="Generate Discussion"
        generateHint="Only selected articles with recorded findings are cited. Direct numerical comparison is qualified when populations, instruments, or follow-up differ." />
    </div>
  );
}
