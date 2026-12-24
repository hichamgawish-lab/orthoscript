'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Project } from '@/lib/types';
import { SIDEBAR_ITEMS, SECTION_LABELS, CORE_APPROVAL_KEYS } from '@/lib/constants';
import { apiJson, relativeTime } from '@/lib/client';
import { Badge, Btn, Icon, ProgressBar, Spinner, Toast } from './ui';
import StudyInfo from './StudyInfo';
import IntroBuilder from './IntroBuilder';
import MethodsBuilder from './MethodsBuilder';
import StatsLab from './StatsLab';
import ResultsStudio from './ResultsStudio';
import DiscussionBuilder from './DiscussionBuilder';
import { StrengthsBuilder, ConclusionBuilder, AbstractBuilder } from './SectionBuilders';
import ReferencesManager from './ReferencesManager';
import ReviewPanel from './ReviewPanel';
import ExportCenter from './ExportCenter';

type ToastState = { message: string; kind: 'info' | 'success' | 'error' | 'warning'; id: number } | null;
type SaveState = 'saved' | 'saving' | 'error';

export default function ProjectWorkspace({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState('study');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [ai, setAi] = useState<{ configured: boolean; provider: string; model: string } | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const skipSaveRef = useRef(true);
  const saveSeq = useRef(0);
  const projectRef = useRef<Project | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { projectRef.current = project; }, [project]);

  const showToast = useCallback((message: string, kind: 'info' | 'success' | 'error' | 'warning' = 'info') => {
    setToast({ message, kind, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), kind === 'error' || kind === 'warning' ? 7000 : 4500);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pRes, sRes] = await Promise.all([
          apiJson<any>(`/api/projects/${encodeURIComponent(projectId)}`),
          apiJson<any>('/api/status').catch(() => null),
        ]);
        if (cancelled) return;
        skipSaveRef.current = true;
        setProject(pRes.project);
        setLastSaved(pRes.project.updatedAt);
        if (sRes?.ai) setAi(sRes.ai);
        try {
          const savedKey = sessionStorage.getItem(`ortho-section-${projectId}`);
          if (savedKey && SIDEBAR_ITEMS.some((i) => i.key === savedKey)) setActiveKey(savedKey);
          const col = localStorage.getItem('ortho-sidebar-collapsed');
          if (col === '1') setCollapsed(true);
        } catch { /* storage unavailable */ }
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Could not open the project.');
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  // Debounced autosave
  useEffect(() => {
    if (!project) return;
    if (skipSaveRef.current) { skipSaveRef.current = false; return; }
    setSaveState('saving');
    const seq = ++saveSeq.current;
    const timer = setTimeout(async () => {
      try {
        const res = await apiJson<any>(`/api/projects/${encodeURIComponent(project.id)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(project),
        });
        if (seq === saveSeq.current) { setSaveState('saved'); setLastSaved(res.project?.updatedAt || new Date().toISOString()); }
      } catch (err: any) {
        if (seq === saveSeq.current) { setSaveState('error'); showToast(err?.message || 'Autosave failed. Your latest edits are still in this browser tab.', 'error'); }
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [project, showToast]);

  const saveNow = useCallback(async () => {
    const p = projectRef.current;
    if (!p) return;
    const seq = ++saveSeq.current;
    setSaveState('saving');
    try {
      const res = await apiJson<any>(`/api/projects/${encodeURIComponent(p.id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
      if (seq === saveSeq.current) { setSaveState('saved'); setLastSaved(res.project?.updatedAt || new Date().toISOString()); }
    } catch (err: any) {
      if (seq === saveSeq.current) setSaveState('error');
      throw err;
    }
  }, []);

  const updateProject = useCallback((updater: (p: Project) => Project) => {
    setProject((prev) => (prev ? updater(prev) : prev));
  }, []);

  function navigate(key: string) {
    setActiveKey(key);
    setMobileOpen(false);
    try { sessionStorage.setItem(`ortho-section-${projectId}`, key); } catch { /* ignore */ }
    const main = document.querySelector('.workspace-main');
    if (main) main.scrollTo({ top: 0 });
  }

  function toggleCollapsed() {
    setCollapsed((c) => { const n = !c; try { localStorage.setItem('ortho-sidebar-collapsed', n ? '1' : '0'); } catch { /* ignore */ } return n; });
  }

  async function manualSave() {
    try { await saveNow(); showToast('Project saved.', 'success'); } catch (err: any) { showToast(err?.message || 'Save failed.', 'error'); }
  }

  if (loading) return <div className="workspace-loading"><Spinner label="Opening research project…" /></div>;
  if (error || !project) {
    return (
      <div className="workspace-error">
        <div className="error-card">
          <div className="error-icon"><Icon name="AlertTriangle" size={26} /></div>
          <h1>Project could not be opened</h1>
          <p>{error || 'The project was not found. It may have been deleted.'}</p>
          <Btn variant="primary" icon="ArrowLeft" onClick={() => router.push('/')}>Back to My Research Projects</Btn>
        </div>
      </div>
    );
  }

  const approvedCount = CORE_APPROVAL_KEYS.filter((k) => project.sections[k]?.approved).length;
  const progress = Math.round((approvedCount / CORE_APPROVAL_KEYS.length) * 100);
  const title = project.study.title || 'Untitled research project';

  const sectionContent = (() => {
    const common = { project, onUpdate: updateProject, toast: showToast, onNavigate: navigate, onGoToSection: navigate };
    switch (activeKey) {
      case 'study': return <StudyInfo project={project} onUpdate={updateProject} />;
      case 'introduction': return <IntroBuilder {...common} />;
      case 'methods': return <MethodsBuilder {...common} />;
      case 'stats': return <StatsLab {...common} />;
      case 'results': return <ResultsStudio {...common} />;
      case 'discussion': return <DiscussionBuilder {...common} />;
      case 'strengths': return <StrengthsBuilder {...common} />;
      case 'conclusion': return <ConclusionBuilder {...common} />;
      case 'references': return <ReferencesManager {...common} />;
      case 'abstract': return <AbstractBuilder {...common} />;
      case 'review': return <ReviewPanel project={project} onUpdate={updateProject} toast={showToast} />;
      case 'export': return <ExportCenter project={project} onUpdate={updateProject} toast={showToast} saveNow={saveNow} />;
      default: return <StudyInfo project={project} onUpdate={updateProject} />;
    }
  })();

  return (
    <div className={`workspace ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileOpen ? <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} /> : null}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <button type="button" className="brand-btn" onClick={() => router.push('/')} title="OrthoScript home">
            <span className="brand-mark"><span>O</span><span>S</span></span>
            <span className="brand-text"><strong>OrthoScript</strong><em>Research &amp; Manuscript Studio</em></span>
          </button>
          <button type="button" className="icon-btn sidebar-close-mobile" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><Icon name="X" size={18} /></button>
        </div>
        <div className="sidebar-context">
          <span className="context-label">Current project</span>
          <span className="context-title" title={title}>{title}</span>
        </div>
        <nav className="sidebar-nav" aria-label="Project sections">
          {SIDEBAR_ITEMS.map((item, idx) => {
            const active = activeKey === item.key;
            const sec = item.section ? project.sections[item.section] : null;
            const isProjects = item.key === 'projects';
            return (
              <React.Fragment key={item.key}>
                {idx === 1 ? <div className="nav-divider"><span>Project</span></div> : null}
                {idx === 2 ? <div className="nav-divider"><span>Manuscript</span></div> : null}
                {idx === 9 ? <div className="nav-divider"><span>References &amp; submission</span></div> : null}
                <button
                  type="button"
                  className={`nav-item ${active ? 'active' : ''}`}
                  onClick={() => { if (isProjects) router.push('/'); else navigate(item.key); }}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="nav-icon"><Icon name={item.icon} size={18} /></span>
                  <span className="nav-label">{item.label}</span>
                  {sec?.approved ? <span className="nav-state approved" title="Approved"><Icon name="CheckCircle2" size={14} /></span> : sec?.content?.trim() ? <span className="nav-state draft" title="Draft" /> : null}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-progress">
            <div className="sidebar-progress-head"><span>Core sections</span><strong>{approvedCount}/{CORE_APPROVAL_KEYS.length}</strong></div>
            <ProgressBar value={progress} />
            <span className="sidebar-progress-note">{approvedCount === CORE_APPROVAL_KEYS.length ? 'All core sections approved' : 'Approve each section as you finish it'}</span>
          </div>
          <button type="button" className="collapse-btn" onClick={toggleCollapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <Icon name={collapsed ? 'PanelLeftOpen' : 'PanelLeftClose'} size={17} /><span>{collapsed ? '' : 'Collapse sidebar'}</span>
          </button>
        </div>
      </aside>

      <div className="workspace-body">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Icon name="Menu" size={20} /></button>
            <button type="button" className="crumb-link" onClick={() => router.push('/')}><Icon name="FolderKanban" size={15} /> Projects</button>
            <span className="crumb-sep">/</span>
            <span className="crumb-current" title={title}>{title}</span>
            {project.isDemo ? <Badge tone="gold">Demo</Badge> : null}
          </div>
          <div className="topbar-right">
            <span className={`save-state ${saveState}`} title={lastSaved ? `Last saved ${relativeTime(lastSaved)}` : undefined}>
              <Icon name={saveState === 'saving' ? 'Loader2' : saveState === 'error' ? 'AlertTriangle' : 'CheckCircle2'} size={14} className={saveState === 'saving' ? 'spin' : ''} />
              {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : `Saved ${lastSaved ? relativeTime(lastSaved) : ''}`}
            </span>
            <button type="button" className="icon-btn topbar-save" onClick={manualSave} title="Save now" aria-label="Save now"><Icon name="Save" size={17} /></button>
            <span className={`ai-badge ${ai?.configured ? 'connected' : ''}`} title={ai?.configured ? `AI drafting through ${ai.provider} (${ai.model}). Only structured summaries are sent, never patient rows.` : 'No AI model key is configured. The local scientific composer writes drafts from your inputs and the real analysis. Set AI_API_KEY (or ARK_API_KEY) on the server to enable model drafting.'}>
              <Icon name={ai?.configured ? 'Sparkles' : 'Pencil'} size={14} />
              {ai === null ? 'Checking writer…' : ai.configured ? `AI writer · ${ai.model}` : 'Local scientific composer'}
            </span>
          </div>
        </header>

        <main className="workspace-main">{sectionContent}</main>
      </div>

      {toast ? <Toast message={toast.message} kind={toast.kind} onClose={() => setToast(null)} /> : null}
    </div>
  );
}
