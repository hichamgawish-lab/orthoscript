'use client';

import React, { useMemo, useState } from 'react';
import type { Project } from '@/lib/types';
import { REPORTING_GUIDELINES, SECTION_LABELS, CORE_APPROVAL_KEYS } from '@/lib/constants';
import { CHECKLISTS } from '@/lib/checklists';
import { runReview, suggestedChecklistId, type ChecklistStatus } from '@/lib/review';
import { downloadExport, fmtDate } from '@/lib/client';
import { Badge, Btn, Icon, PageTitle, ProgressBar, Segmented } from './ui';

type Upd = (updater: (p: Project) => Project) => void;
type ToastFn = (m: string, k?: any) => void;
type Tab = 'scientific' | 'methodology' | 'language' | 'references' | 'checklist';

const STATUS_LABEL: Record<ChecklistStatus, string> = { completed: 'Completed', incomplete: 'Incomplete', verify: 'Requires verification', na: 'Not applicable' };
const STATUS_TONE: Record<ChecklistStatus, string> = { completed: 'green', incomplete: 'red', verify: 'gold', na: 'outline' };

export default function ReviewPanel({ project, onUpdate, toast }: { project: Project; onUpdate: Upd; toast: ToastFn }) {
  const [tab, setTab] = useState<Tab>('scientific');
  const [tick, setTick] = useState(0);
  const [exportBusy, setExportBusy] = useState(false);
  const review = useMemo(() => runReview(project), [project, tick]);
  const gid = project.review?.checklistId || review.guideline.id;
  const checklistDef = CHECKLISTS[gid];
  const groupScores = review.groups.map((g) => ({ id: g.id, title: g.title, errors: g.items.filter((i) => i.severity === 'error').length, warnings: g.items.filter((i) => i.severity === 'warning').length, passes: g.items.filter((i) => i.severity === 'pass').length }));
  const activeGroup = review.groups.find((g) => g.id === tab);
  const counts = review.checklistCounts;
  const verifiedCount = counts.completed || 0;
  const approved = CORE_APPROVAL_KEYS.filter((k) => project.sections[k]?.approved).length;

  function setChecklist(id: string) {
    onUpdate((p) => ({ ...p, review: { ...(p.review || {}), checklistId: id, statuses: {} } }));
    toast(`Reporting guideline changed to ${CHECKLISTS[id]?.name || id}. Checklist statuses were reset.`, 'info');
  }
  function setStatus(itemId: string, status: ChecklistStatus) {
    onUpdate((p) => ({ ...p, review: { ...(p.review || {}), checklistId: gid, statuses: { ...(p.review?.checklistId === gid ? p.review?.statuses || {} : {}), [itemId]: status } } }));
  }
  async function exportChecklist() {
    setExportBusy(true);
    try { const name = await downloadExport(project.id, 'checklist_csv', {}); toast(`Exported ${name}.`, 'success'); }
    catch (err: any) { toast(err?.message || 'Checklist export failed.', 'error'); } finally { setExportBusy(false); }
  }

  const icons: Record<string, string> = { error: 'XCircle', warning: 'AlertTriangle', info: 'Info', pass: 'CheckCircle2' };

  return (
    <div className="page-scroll">
      <PageTitle eyebrow="Module 13 · Manuscript review and quality control" title="Manuscript Review" icon="ShieldCheck"
        sub="An automated scientific, methodological, language, and reference review. It supports your own judgement; it does not replace expert peer review or journal checks."
        actions={<>
          <Btn variant="ghost" size="sm" icon="FileDown" loading={exportBusy} onClick={exportChecklist}>Export checklist CSV</Btn>
          <Btn variant="primary" size="sm" icon="RefreshCw" onClick={() => { setTick((t) => t + 1); toast('Review refreshed against the current manuscript and analysis.', 'info'); }}>Re-run review</Btn>
        </>} />

      <div className="review-hero">
        <div className="score-ring" style={{ background: `conic-gradient(var(--teal) ${review.score * 3.6}deg, var(--line) 0deg)` }}>
          <div className="score-inner"><strong>{review.score}</strong><span>/ 100</span></div>
        </div>
        <div className="review-hero-text">
          <div className="eyebrow">Readiness snapshot · {fmtDate(review.generatedAt, true)}</div>
          <h2>{review.counts.errors === 0 && review.counts.warnings === 0 ? 'No blocking issues detected by the automated checks' : review.counts.errors > 0 ? `${review.counts.errors} error${review.counts.errors === 1 ? '' : 's'} need attention before submission` : `${review.counts.warnings} warning${review.counts.warnings === 1 ? '' : 's'} to review`}</h2>
          <p>This score reflects only the rules in this workstation. A high score is not a guarantee of acceptance or compliance. Verify all reporting items, references, ethics details, and journal instructions yourself.</p>
          <div className="review-pill-row">
            <span className="review-pill red"><Icon name="XCircle" size={14} /> {review.counts.errors} errors</span>
            <span className="review-pill gold"><Icon name="AlertTriangle" size={14} /> {review.counts.warnings} warnings</span>
            <span className="review-pill teal"><Icon name="CheckCircle2" size={14} /> {review.counts.passed} passed</span>
            <span className="review-pill gray"><Icon name="Info" size={14} /> {review.counts.info} notes</span>
          </div>
        </div>
        <div className="review-hero-side">
          <div><span>Sections approved</span><strong>{approved} / {CORE_APPROVAL_KEYS.length}</strong><ProgressBar value={(approved / CORE_APPROVAL_KEYS.length) * 100} /></div>
          <div><span>Manuscript words</span><strong>{review.wordCount.toLocaleString()}</strong></div>
          <div><span>Suggested checklist</span><strong>{CHECKLISTS[suggestedChecklistId(project)]?.name}</strong></div>
        </div>
      </div>

      <div className="review-groups">
        {groupScores.map((g) => (
          <button type="button" key={g.id} className={`review-group-card ${tab === g.id ? 'active' : ''}`} onClick={() => setTab(g.id as Tab)}>
            <div className="review-group-title"><span className="review-group-icon"><Icon name={g.id === 'scientific' ? 'Scale' : g.id === 'methodology' ? 'Microscope' : g.id === 'language' ? 'Pencil' : 'Library'} size={18} /></span><strong>{g.title}</strong></div>
            <div className="review-group-counts">
              {g.errors ? <span className="count red">{g.errors} error{g.errors === 1 ? '' : 's'}</span> : null}
              {g.warnings ? <span className="count gold">{g.warnings} warning{g.warnings === 1 ? '' : 's'}</span> : null}
              {g.passes ? <span className="count green">{g.passes} passed</span> : null}
              {!g.errors && !g.warnings && !g.passes ? <span className="count gray">No items</span> : null}
            </div>
          </button>
        ))}
        <button type="button" className={`review-group-card ${tab === 'checklist' ? 'active' : ''}`} onClick={() => setTab('checklist')}>
          <div className="review-group-title"><span className="review-group-icon"><Icon name="ClipboardCheck" size={18} /></span><strong>Reporting checklist</strong></div>
          <div className="review-group-counts"><span className="count gray">{review.guideline.name} · {verifiedCount}/{counts.total} completed</span></div>
        </button>
      </div>

      {tab !== 'checklist' && activeGroup ? (
        <div className="review-panel">
          <div className="review-panel-head"><div><h3>{activeGroup.title}</h3><p>{activeGroup.id === 'scientific' ? 'Do the numbers, design, claims, and sections agree with each other and with the analysis?' : activeGroup.id === 'methodology' ? 'Are the design, definitions, adjustment, and reporting adequate for the question?' : activeGroup.id === 'language' ? 'Is the prose precise, natural, and free of generic AI-style expressions?' : 'Are all citations resolved, consistent, and supported by verified bibliographic metadata?'}</p></div><Badge tone="outline">{activeGroup.items.length} checks</Badge></div>
          <div className="review-items">
            {activeGroup.items.map((it, i) => (
              <div key={i} className={`review-item sev-${it.severity}`}>
                <span className="review-item-icon"><Icon name={icons[it.severity] || 'Info'} size={17} /></span>
                <div className="review-item-text"><p>{it.message}</p>{it.section ? <span className="review-section-tag">{it.section}</span> : null}</div>
                <span className={`review-sev-label ${it.severity}`}>{it.severity === 'error' ? 'Action needed' : it.severity === 'warning' ? 'Review' : it.severity === 'pass' ? 'Passed' : 'Note'}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'checklist' ? (
        <div className="review-panel">
          <div className="checklist-top">
            <div>
              <h3>Reporting guideline checklist</h3>
              <p>Select the guideline that matches the study design. The checklist shows evidence found in the manuscript text, but only you can mark an item as completed.</p>
            </div>
            <div className="checklist-controls">
              <select className="input" value={gid} onChange={(e) => setChecklist(e.target.value)}>
                {REPORTING_GUIDELINES.map((g) => <option key={g.id} value={g.id}>{g.label} — {g.for}</option>)}
              </select>
              <div className="checklist-summary">
                <Badge tone="green">Completed {counts.completed || 0}</Badge>
                <Badge tone="gold">Verify {counts.verify || 0}</Badge>
                <Badge tone="red">Incomplete {counts.incomplete || 0}</Badge>
                <Badge tone="outline">N/A {counts.na || 0}</Badge>
              </div>
            </div>
          </div>
          <div className="hint-box"><Icon name="Info" size={16} /><div><strong>{checklistDef?.name} {checklistDef?.version}</strong> — {checklistDef?.appliesTo}. This is an abridged working checklist, not the full official document. Download the current official checklist from the guideline’s website and map each item before submission. “Requires verification” means relevant text was found automatically; it does not mean the item is compliant.</div></div>
          <div className="checklist-items">
            {review.checklist.map((it) => (
              <div key={it.id} className={`checklist-item status-${it.status}`}>
                <div className="checklist-item-main">
                  <span className="checklist-code">{it.id.toUpperCase()}</span>
                  <div><strong>{it.label}</strong><span>{it.section}{it.optional ? ' · optional' : ''}</span></div>
                </div>
                <div className="checklist-item-side">
                  <div className="checklist-evidence"><Icon name={it.status === 'incomplete' ? 'AlertTriangle' : it.status === 'verify' ? 'Info' : it.status === 'completed' ? 'CheckCircle2' : 'Circle'} size={14} /><span>{it.evidence || 'Researcher-marked status'}</span></div>
                  <select className={`input status-select status-${it.status}`} value={it.status} onChange={(e) => setStatus(it.id, e.target.value as ChecklistStatus)} aria-label={`Status for ${it.label}`}>
                    {(['completed', 'verify', 'incomplete', 'na'] as ChecklistStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </div>
              </div>
            ))}
          </div>
          <div className="hint-box subtle"><Icon name="ShieldCheck" size={16} /><div>The workstation does not claim guideline compliance. Compliance requires a complete, current official checklist, verified by the authors and, where needed, the journal’s reporting requirements.</div></div>
        </div>
      ) : null}
    </div>
  );
}
