'use client';

import React, { useMemo, useState } from 'react';
import type { Project, SectionKey } from '@/lib/types';
import { SECTION_LABELS } from '@/lib/constants';
import { runReview } from '@/lib/review';
import { wordCountOf } from '@/lib/composer';
import { apiJson, copyToClipboard, downloadExport, fmtDate } from '@/lib/client';
import { Badge, Btn, Icon } from './ui';

export interface EditorSectionProps {
  project: Project;
  section: SectionKey;
  onUpdate: (updater: (p: Project) => Project) => void;
  toast: (message: string, kind?: 'info' | 'success' | 'error' | 'warning') => void;
  left: React.ReactNode;
  options?: Record<string, any>;
  generateLabel?: string;
  generateDisabled?: boolean;
  generateHint?: React.ReactNode;
  onGoToSection?: (key: string) => void;
}

type Busy = null | 'generate' | 'regenerate' | 'expand' | 'shorten' | 'improve' | 'export';

export default function EditorSection({ project, section, onUpdate, toast, left, options = {}, generateLabel, generateDisabled, generateHint, onGoToSection }: EditorSectionProps) {
  const state = project.sections[section];
  const content = state?.content || '';
  const [busy, setBusy] = useState<Busy>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [check, setCheck] = useState<{ title: string; items: { severity: string; message: string; section?: string }[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const words = useMemo(() => wordCountOf(content), [content]);

  function patchContent(next: string, invalidate = true) {
    onUpdate((p) => ({
      ...p,
      sections: { ...p.sections, [section]: { ...p.sections[section], content: next, approved: invalidate ? false : p.sections[section].approved, updatedAt: new Date().toISOString() } },
    }));
  }

  async function runAction(action: 'generate' | 'regenerate' | 'expand' | 'shorten' | 'improve') {
    if (busy) return;
    setBusy(action); setNotice(null); setCheck(null);
    try {
      const res = await apiJson<any>('/api/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: project.id, section, action, options }),
      });
      const prev = content;
      setUndoStack((u) => [...u.slice(-19), prev]);
      onUpdate((p) => {
        const nextSections = { ...p.sections, [section]: { ...p.sections[section], content: res.content, approved: false, updatedAt: new Date().toISOString() } };
        const next: Project = { ...p, sections: nextSections };
        if (section === 'abstract' && res.suggestions) {
          next.abstract = {
            ...p.abstract,
            keywords: (res.suggestions.keywords && res.suggestions.keywords.length) ? res.suggestions.keywords : p.abstract.keywords,
            titles: (res.suggestions.titles && res.suggestions.titles.length) ? res.suggestions.titles : p.abstract.titles,
          };
        }
        return next;
      });
      if (res.warning) { setNotice(res.warning); toast(res.warning, 'warning'); }
      else toast(res.mode === 'ai' ? `Draft written with ${res.ai?.provider || 'the configured AI model'}. Review it before approval.` : 'Draft written with the local scientific composer. Review it before approval.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Generation failed.', 'error');
    } finally { setBusy(null); }
  }

  function handleUndo() {
    if (!undoStack.length) { toast('Nothing to undo in this session.', 'info'); return; }
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    patchContent(prev);
    toast('Restored the previous draft.', 'info');
  }

  function saveVersion() {
    if (!content.trim()) { toast('There is no text to save as a version.', 'info'); return; }
    const label = `Version ${(state.versions?.length || 0) + 1}`;
    onUpdate((p) => ({
      ...p,
      sections: { ...p.sections, [section]: { ...p.sections[section], versions: [...(p.sections[section].versions || []), { id: `v_${Date.now()}`, content, label, createdAt: new Date().toISOString() }].slice(-25) } },
    }));
    toast(`${label} saved.`, 'success');
  }

  function restoreVersion(id: string) {
    const v = (state.versions || []).find((x) => x.id === id);
    if (!v) return;
    setUndoStack((u) => [...u.slice(-19), content]);
    patchContent(v.content);
    setShowVersions(false);
    toast(`Restored ${v.label}.`, 'info');
  }

  function toggleApprove() {
    if (!content.trim()) { toast('Generate or write the section before approving it.', 'warning'); return; }
    const next = !state.approved;
    onUpdate((p) => ({ ...p, sections: { ...p.sections, [section]: { ...p.sections[section], approved: next, updatedAt: new Date().toISOString() } } }));
    toast(next ? `${SECTION_LABELS[section]} approved.` : 'Approval removed. The section is a draft again.', next ? 'success' : 'info');
  }

  async function copyText() {
    if (!content.trim()) { toast('There is no text to copy.', 'info'); return; }
    const ok = await copyToClipboard(content);
    toast(ok ? 'Section copied to the clipboard.' : 'The browser blocked clipboard access. Select the text and copy it manually.', ok ? 'success' : 'warning');
  }

  async function exportSection() {
    if (!content.trim()) { toast('There is no text to export.', 'info'); return; }
    setBusy('export');
    try {
      const name = await downloadExport(project.id, 'section_docx', { section, ...options });
      toast(`Exported ${name}.`, 'success');
    } catch (err: any) { toast(err?.message || 'Export failed.', 'error'); } finally { setBusy(null); }
  }

  function runCheck(kind: 'references' | 'consistency') {
    const r = runReview(project);
    const group = r.groups.find((g) => g.id === (kind === 'references' ? 'references' : 'scientific'));
    setCheck({ title: kind === 'references' ? 'Reference check' : 'Scientific consistency check', items: group?.items || [] });
    if (group?.items?.some((i) => i.severity === 'error')) toast(`${kind === 'references' ? 'Reference' : 'Consistency'} check found errors that need attention.`, 'warning');
    else toast('Check complete. Review the findings under the toolbar.', 'info');
  }

  const disabledAll = Boolean(busy);
  return (
    <div className="split">
      <aside className="input-panel">{left}</aside>
      <section className="editor-panel">
        <div className="editor-top">
          <div>
            <div className="eyebrow">Manuscript draft</div>
            <h3 className="editor-title">{SECTION_LABELS[section]}</h3>
          </div>
          <div className="editor-meta">
            <span className="meta-pill">{words} words</span>
            <Badge tone={state?.approved ? 'green' : 'gold'}>{state?.approved ? 'Approved' : 'Draft'}</Badge>
          </div>
        </div>

        <div className="editor-toolbar">
          <Btn variant="primary" size="sm" icon="Sparkles" loading={busy === 'generate'} disabled={disabledAll || generateDisabled} onClick={() => runAction('generate')}>{generateLabel || 'Generate section'}</Btn>
          <span className="toolbar-sep" />
          <Btn size="xs" variant="ghost" icon="RefreshCw" loading={busy === 'regenerate'} disabled={disabledAll || generateDisabled} onClick={() => runAction('regenerate')}>Regenerate</Btn>
          <Btn size="xs" variant="ghost" icon="Maximize2" disabled={disabledAll || generateDisabled} onClick={() => runAction('expand')}>Expand</Btn>
          <Btn size="xs" variant="ghost" icon="Minimize2" loading={busy === 'shorten'} disabled={disabledAll || (!content.trim())} onClick={() => runAction('shorten')}>Shorten</Btn>
          <Btn size="xs" variant="ghost" icon="Wand2" loading={busy === 'improve'} disabled={disabledAll || (!content.trim())} onClick={() => runAction('improve')}>Improve language</Btn>
          <Btn size="xs" variant="ghost" icon="ListChecks" disabled={disabledAll} onClick={() => runCheck('references')}>Check references</Btn>
          <Btn size="xs" variant="ghost" icon="ShieldCheck" disabled={disabledAll} onClick={() => runCheck('consistency')}>Check consistency</Btn>
          <span className="toolbar-sep" />
          <Btn size="xs" variant="ghost" icon="Undo2" disabled={disabledAll || !undoStack.length} onClick={handleUndo} title={undoStack.length ? `${undoStack.length} step(s) available` : 'No undo steps yet'}>Undo</Btn>
          <Btn size="xs" variant="ghost" icon="Save" disabled={disabledAll} onClick={saveVersion}>Save version</Btn>
          <Btn size="xs" variant={state?.approved ? 'teal' : 'ghost'} icon={state?.approved ? 'CheckCircle2' : 'Check'} disabled={disabledAll} onClick={toggleApprove} title={state?.approved ? 'Click to remove approval' : 'Approve this section'}>{state?.approved ? 'Approved' : 'Approve'}</Btn>
          <Btn size="xs" variant="ghost" icon="Copy" disabled={!content.trim()} onClick={copyText}>Copy</Btn>
          <Btn size="xs" variant="ghost" icon="Download" loading={busy === 'export'} disabled={!content.trim() || disabledAll} onClick={exportSection}>Export</Btn>
          {(state?.versions?.length || 0) > 0 ? (
            <Btn size="xs" variant="ghost" icon="Clock" onClick={() => setShowVersions((v) => !v)}>{state.versions.length} version{state.versions.length === 1 ? '' : 's'}</Btn>
          ) : null}
        </div>

        {generateHint ? <div className={`lock-note ${generateDisabled ? 'locked' : ''}`}><Icon name={generateDisabled ? 'Lock' : 'Info'} size={15} /><div>{generateHint}</div></div> : null}
        {notice ? <div className="notice-banner warning"><Icon name="AlertTriangle" size={16} /><div>{notice}</div><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss"><Icon name="X" size={14} /></button></div> : null}

        {check ? (
          <div className="check-panel">
            <div className="check-head"><strong><Icon name="ListChecks" size={15} /> {check.title}</strong><button type="button" className="icon-btn" onClick={() => setCheck(null)} aria-label="Close check"><Icon name="X" size={15} /></button></div>
            <div className="check-list">
              {check.items.length ? check.items.map((it, i) => (
                <div key={i} className={`check-item sev-${it.severity}`}>
                  <Icon name={it.severity === 'error' ? 'XCircle' : it.severity === 'warning' ? 'AlertTriangle' : it.severity === 'pass' ? 'CheckCircle2' : 'Info'} size={15} />
                  <span>{it.message}</span>
                </div>
              )) : <div className="muted">No items to report.</div>}
            </div>
          </div>
        ) : null}

        {showVersions ? (
          <div className="versions-panel">
            <div className="check-head"><strong><Icon name="Clock" size={15} /> Saved versions</strong><button type="button" className="icon-btn" onClick={() => setShowVersions(false)} aria-label="Close versions"><Icon name="X" size={15} /></button></div>
            {(state.versions || []).slice().reverse().map((v) => (
              <div key={v.id} className="version-row">
                <div><strong>{v.label}</strong><span>{fmtDate(v.createdAt, true)} · {wordCountOf(v.content)} words</span></div>
                <Btn size="xs" variant="ghost" icon="RotateCcw" onClick={() => restoreVersion(v.id)}>Restore</Btn>
              </div>
            ))}
          </div>
        ) : null}

        <textarea
          className="manuscript-editor"
          value={content}
          onChange={(e) => patchContent(e.target.value)}
          placeholder={generateDisabled ? 'This section is locked or waiting for required inputs. Complete the steps on the left, then generate the draft.' : 'Your manuscript text will appear here. You can edit every word. Citations are written as [1], [2], and so on, matching the numbered reference list.'}
          spellCheck
          aria-label={`${SECTION_LABELS[section]} text editor`}
        />
        <div className="editor-foot">
          <span><Icon name="Pencil" size={13} /> Edits are saved automatically and remove approval until you approve again.</span>
          <span>{state?.updatedAt ? `Updated ${fmtDate(state.updatedAt, true)}` : ''}</span>
        </div>
      </section>
    </div>
  );
}
