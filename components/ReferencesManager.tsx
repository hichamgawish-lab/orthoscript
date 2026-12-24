'use client';

import React, { useMemo, useRef, useState } from 'react';
import type { Project, Reference } from '@/lib/types';
import { REFERENCE_STYLES } from '@/lib/constants';
import { citationCounts, formatReference, renumberProject } from '@/lib/references-format';
import { runReview } from '@/lib/review';
import { apiJson } from '@/lib/client';
import { uid } from '@/lib/defaults';
import { Badge, Btn, Field, Icon, Modal, PageTitle } from './ui';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;

const EMPTY_REF: Reference = { id: '', authors: '', title: '', journal: '', year: '', volume: '', issue: '', pages: '', doi: '', pmid: '', abstract: '', source: 'Manual entry (not verified)', verified: false };

function RefFields({ data, set }: { data: Reference; set: (key: keyof Reference, value: string) => void }) {
  const input = (key: keyof Reference, label: string, placeholder = '', hint?: string) => (
    <Field label={label} hint={hint}><input className="input" value={String(data[key] ?? '')} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} /></Field>
  );
  return (
    <>
      <Field label="Authors" hint="Vancouver style: Family Initials, separated by commas. Example: Smith JA, Jones B, Lee CD."><textarea className="input textarea" rows={2} value={data.authors} onChange={(e) => set('authors', e.target.value)} /></Field>
      <Field label="Title"><textarea className="input textarea" rows={2} value={data.title} onChange={(e) => set('title', e.target.value)} /></Field>
      <div className="grid-2">
        {input('journal', 'Journal', 'Abbreviated or full journal title')}
        {input('year', 'Year', 'e.g., 2024')}
      </div>
      <div className="grid-4">
        {input('volume', 'Volume')}{input('issue', 'Issue')}{input('pages', 'Pages', 'e.g., 123-130')}{input('pmid', 'PMID')}
      </div>
      {input('doi', 'DOI', 'e.g., 10.1177/03635465241234567')}
      <Field label="Abstract or notes" optional><textarea className="input textarea" rows={3} value={data.abstract || ''} onChange={(e) => set('abstract', e.target.value)} /></Field>
    </>
  );
}

export default function ReferencesManager({ project, onUpdate, toast }: { project: Project; onUpdate: Upd; toast: ToastFn; onNavigate?: (k: string) => void }) {
  const refs = project.references || [];
  const style = project.study.referenceStyle || 'vancouver';
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [checks, setChecks] = useState<{ severity: string; message: string }[] | null>(null);
  const [editRef, setEditRef] = useState<Reference | null>(null);
  const [manual, setManual] = useState<Reference | null>(null);
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const counts = useMemo(() => citationCounts(project), [project]);
  const citedMap = useMemo(() => new Map(counts.map((c) => [c.number, c.count])), [counts]);

  const setStyle = (s: string) => onUpdate((p) => ({ ...p, study: { ...p.study, referenceStyle: s } }));

  function mergeRefs(newRefs: Reference[], replaceId?: string): { added: number; skipped: number } {
    let added = 0, skipped = 0;
    onUpdate((p) => {
      const lib = [...(p.references || [])];
      for (const raw of newRefs) {
        const dup = lib.find((r) => r.id !== replaceId && ((raw.doi && r.doi && raw.doi.toLowerCase() === r.doi.toLowerCase()) || (raw.title && r.title && raw.title.toLowerCase().replace(/[^a-z0-9]/g, '') === raw.title.toLowerCase().replace(/[^a-z0-9]/g, ''))));
        if (dup) { skipped++; continue; }
        lib.push({ ...raw, id: raw.id || uid('ref'), addedAt: new Date().toISOString() });
        added++;
      }
      return { ...p, references: lib };
    });
    return { added, skipped };
  }

  function addManual() {
    if (!manual) return;
    if (!manual.title.trim() || !manual.authors.trim()) { toast('Authors and title are required. Add other fields when available.', 'warning'); return; }
    mergeRefs([{ ...manual, id: uid('ref'), source: 'Manual entry (not verified)', verified: false }]);
    setManual(null); toast('Reference added. Verify its metadata before submission.', 'success');
  }

  async function lookupAdd() {
    if (!query.trim()) return;
    setBusy('lookup');
    try {
      const res = await apiJson<any>('/api/references', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'parse', text: query }) });
      const { added, skipped } = mergeRefs(res.references || []);
      setQuery('');
      toast(`${added} reference${added === 1 ? '' : 's'} added${skipped ? `; ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}. ${(res.notes || []).join(' ')}`.trim(), added ? 'success' : 'info');
    } catch (err: any) { toast(err?.message || 'Lookup failed.', 'error'); } finally { setBusy(null); }
  }

  async function uploadFile(file: File | null) {
    if (!file) return;
    setBusy('upload');
    try {
      const fd = new FormData(); fd.append('file', file);
      const res = await apiJson<any>('/api/references', { method: 'POST', body: fd });
      const { added, skipped } = mergeRefs(res.references || []);
      toast(`${added} reference${added === 1 ? '' : 's'} imported${skipped ? `; ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}. ${(res.notes || []).join(' ')}`.trim(), added ? 'success' : 'warning');
    } catch (err: any) { toast(err?.message || 'Import failed.', 'error'); } finally { setBusy(null); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function verify(ref: Reference) {
    setVerifyId(ref.id);
    try {
      const res = await apiJson<any>('/api/references', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'verify', reference: ref }) });
      const updated: Reference = res.reference;
      onUpdate((p) => ({ ...p, references: (p.references || []).map((r) => (r.id === ref.id ? { ...updated, id: ref.id } : r)) }));
      toast(updated.verified ? `Metadata verified via ${updated.source}. Check the article itself before citing its findings.` : 'Verification failed. Check the DOI, PMID, or title and complete the fields manually.', updated.verified ? 'success' : 'warning');
    } catch (err: any) { toast(err?.message || 'Verification failed.', 'error'); } finally { setVerifyId(null); }
  }

  function saveEdit() {
    if (!editRef) return;
    onUpdate((p) => ({ ...p, references: (p.references || []).map((r) => (r.id === editRef.id ? { ...editRef, verified: r.verified } : r)) }));
    setEditRef(null); toast('Reference updated.', 'success');
  }

  function remove(ref: Reference) {
    const n = refs.findIndex((r) => r.id === ref.id) + 1;
    if (!window.confirm(`Delete reference [${n}]? Numeric citations later in the manuscript may shift or no longer match. Re-check and renumber citations after deleting.`)) return;
    onUpdate((p) => ({ ...p, references: (p.references || []).filter((r) => r.id !== ref.id), intro: { ...p.intro, assignedRefs: (p.intro.assignedRefs || []).filter((x) => x !== ref.id) }, discussion: { ...p.discussion, selectedRefs: (p.discussion.selectedRefs || []).filter((x) => x !== ref.id) }, methods: { ...p.methods, scores: p.methods?.scores || [] } }));
    toast('Reference deleted. Check citation numbers and renumber by first appearance.', 'warning');
  }

  function move(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= refs.length) return;
    const next = [...refs]; [next[index], next[j]] = [next[j], next[index]];
    onUpdate((p) => ({ ...p, references: next }));
    toast('Reference order changed. In-text citations are unchanged until you renumber, which can change which reference a number points to. Renumber and check before export.', 'info');
  }

  function renumber() {
    const renum = renumberProject(project);
    onUpdate((p) => ({ ...p, sections: renum.sections, references: renum.references }));
    toast('References renumbered by first appearance in the manuscript, including the Abstract. Uncited references were moved to the end.', 'success');
  }

  function runChecks() {
    const r = runReview(project);
    setChecks(r.groups.find((g) => g.id === 'references')?.items || []);
  }

  return (
    <div className="page-scroll">
      <PageTitle eyebrow="Module 11 · Reference manager" title="References" icon="Library"
        sub="Add references by DOI, PMID, PDF, RIS, BibTeX, or manual entry. Verify metadata, detect duplicates, and keep citation numbers consistent across every section."
        actions={<>
          <Btn variant="secondary" size="sm" icon="ListChecks" onClick={runChecks}>Check references</Btn>
          <Btn variant="primary" size="sm" icon="RefreshCw" disabled={!refs.length} onClick={renumber}>Renumber by first appearance</Btn>
        </>} />

      {checks ? (
        <div className="check-panel standalone">
          <div className="check-head"><strong><Icon name="ListChecks" size={15} /> Reference integrity check</strong><button type="button" className="icon-btn" onClick={() => setChecks(null)} aria-label="Close check"><Icon name="X" size={15} /></button></div>
          <div className="check-list">
            {checks.map((it, i) => <div key={i} className={`check-item sev-${it.severity}`}><Icon name={it.severity === 'error' ? 'XCircle' : it.severity === 'warning' ? 'AlertTriangle' : it.severity === 'pass' ? 'CheckCircle2' : 'Info'} size={15} /><span>{it.message}</span></div>)}
          </div>
        </div>
      ) : null}

      <div className="refs-layout">
        <div className="refs-main">
          {refs.length ? refs.map((r, idx) => {
            const n = idx + 1;
            const cited = citedMap.get(n) || 0;
            const missingFields = [!r.authors && 'authors', !r.title && 'title', !r.journal && 'journal', !r.year && 'year'].filter(Boolean) as string[];
            return (
              <div key={r.id} className="reference-card">
                <div className="ref-number">{n}</div>
                <div className="ref-body">
                  <div className="ref-top">
                    <div className="ref-badges">
                      <Badge tone={r.verified ? 'green' : 'gold'}>{r.verified ? 'Metadata verified' : 'Not verified'}</Badge>
                      {missingFields.length ? <Badge tone="red">Missing {missingFields.join(', ')}</Badge> : null}
                      {cited > 0 ? <Badge tone="outline">Cited {cited}×</Badge> : <Badge tone="gold">Uncited</Badge>}
                      {r.excerpt || r.fullTextAvailable ? <Badge tone="teal">Full text / excerpt</Badge> : null}
                    </div>
                    <div className="ref-actions">
                      <Btn size="xs" variant="ghost" icon="CheckCircle2" loading={verifyId === r.id} disabled={verifyId !== null} onClick={() => verify(r)}>Verify</Btn>
                      <button type="button" className="icon-btn" onClick={() => move(idx, -1)} disabled={idx === 0} title="Move up" aria-label="Move reference up"><Icon name="ChevronUp" size={15} /></button>
                      <button type="button" className="icon-btn" onClick={() => move(idx, 1)} disabled={idx === refs.length - 1} title="Move down" aria-label="Move reference down"><Icon name="ChevronDown" size={15} /></button>
                      <button type="button" className="icon-btn" onClick={() => setEditRef({ ...r })} title="Edit reference" aria-label="Edit reference"><Icon name="Pencil" size={15} /></button>
                      <button type="button" className="icon-btn danger" onClick={() => remove(r)} title="Delete reference" aria-label="Delete reference"><Icon name="Trash2" size={15} /></button>
                    </div>
                  </div>
                  <div className="ref-citation">{formatReference(r, style, n)}</div>
                  <div className="ref-meta">
                    <span><Icon name="BookMarked" size={13} /> {r.source}</span>
                    {r.doi ? <a href={`https://doi.org/${r.doi.replace(/^https?:\/\/doi\.org\//i, '')}`} target="_blank" rel="noreferrer" className="inline-link">DOI <Icon name="ExternalLink" size={12} /></a> : null}
                    {r.pmid ? <a href={`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`} target="_blank" rel="noreferrer" className="inline-link">PubMed {r.pmid} <Icon name="ExternalLink" size={12} /></a> : null}
                  </div>
                </div>
              </div>
            );
          }) : (
            <div className="stats-empty">
              <div className="stats-empty-art"><Icon name="Library" size={32} /></div>
              <h3>No references yet</h3>
              <p>Add a DOI, PMID, PubMed link, citation text, PDF article, RIS file, or BibTeX file using the panel on the right. You can also enter a reference manually.</p>
            </div>
          )}
        </div>

        <aside className="refs-side">
          <div className="side-card">
            <div className="side-card-head"><h3>Citation style</h3><Badge tone="outline">Preview</Badge></div>
            <select className="input" value={style} onChange={(e) => setStyle(e.target.value)}>
              {REFERENCE_STYLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <p className="side-note"><Icon name="Info" size={15} /><span>Journal-specific styles are close approximations. Always check the current author instructions and a recent published reference list from the target journal. APA and Harvard require author–date citations in the text; this workstation always writes numeric citations, so convert them manually for those styles.</span></p>
          </div>

          <div className="side-card">
            <div className="side-card-head"><h3>Add references</h3><Badge tone="teal">{refs.length} total</Badge></div>
            <Field label="DOI, PMID, PubMed link, or citation text" hint="One per line for multiple records. DOIs and PMIDs are verified against Crossref or PubMed.">
              <textarea className="input textarea" rows={4} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={'10.1177/03635465010290051301\nPMID: 29791191\nSmith JA. Title of article. J Orthop Res. 2023;41:1-10.'} />
            </Field>
            <div className="side-actions">
              <Btn variant="primary" icon="Search" loading={busy === 'lookup'} disabled={busy !== null || !query.trim()} onClick={lookupAdd}>Look up and add</Btn>
            </div>
            <div className="side-divider"><span>or import a file</span></div>
            <input ref={fileRef} type="file" accept=".pdf,.ris,.bib,.bibtex,.txt" hidden onChange={(e) => uploadFile(e.target.files?.[0] || null)} />
            <div className="side-actions">
              <Btn variant="secondary" icon="Upload" loading={busy === 'upload'} disabled={busy !== null} onClick={() => fileRef.current?.click()}>Upload PDF, RIS, or BibTeX</Btn>
              <Btn variant="ghost" icon="Plus" disabled={busy !== null} onClick={() => setManual({ ...EMPTY_REF, id: uid('ref') })}>Manual entry</Btn>
            </div>
            <div className="hint-box subtle"><Icon name="ShieldCheck" size={15} /><div>A PDF is read with PyMuPDF. Its DOI or PMID is used for verification when found; otherwise the title is extracted heuristically and must be checked. The app never fills missing authors or journal names with guesses.</div></div>
          </div>

          <div className="side-card">
            <div className="side-card-head"><h3>Citation map</h3><Badge tone="outline">Current numbers</Badge></div>
            {counts.length ? (
              <div className="citation-map">
                {counts.map((c) => <div key={c.number} className="citation-map-row"><span>[{c.number}]</span><em>{refs[c.number - 1]?.authors?.split(',')[0] || 'Reference'} {refs[c.number - 1]?.year || ''}</em><strong>{c.count}×</strong></div>)}
              </div>
            ) : <p className="muted small">No in-text citations yet. Generate a manuscript section with assigned references, or add a citation such as [1] manually.</p>}
            <p className="side-note"><Icon name="ShieldCheck" size={15} /><span>“Renumber by first appearance” updates every section, including the Abstract, and moves uncited references to the end. It does not change the text of a citation after that.</span></p>
          </div>
        </aside>
      </div>

      {editRef ? (
        <Modal title="Edit reference" onClose={() => setEditRef(null)} width={700}
          footer={<><Btn variant="ghost" onClick={() => setEditRef(null)}>Cancel</Btn><Btn variant="primary" icon="Save" onClick={saveEdit}>Save changes</Btn></>}>
          <RefFields data={editRef} set={(k, v) => setEditRef({ ...editRef, [k]: v })} />
          <p className="tiny muted">Editing verified metadata removes nothing automatically; use “Verify” again after changing a DOI, PMID, or title.</p>
        </Modal>
      ) : null}
      {manual ? (
        <Modal title="Add reference manually" onClose={() => setManual(null)} width={700}
          footer={<><Btn variant="ghost" onClick={() => setManual(null)}>Cancel</Btn><Btn variant="primary" icon="Plus" onClick={addManual}>Add reference</Btn></>}>
          <div className="hint-box"><Icon name="Info" size={16} /><div>Manual entries are marked “Not verified”. Enter only what you can confirm from the source.</div></div>
          <RefFields data={manual} set={(k, v) => setManual({ ...manual, [k]: v })} />
        </Modal>
      ) : null}
    </div>
  );
}
