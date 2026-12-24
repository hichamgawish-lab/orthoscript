'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { JOURNALS, LEVELS_OF_EVIDENCE, STUDY_DESIGNS, SUBSPECIALTIES } from '@/lib/constants';
import { apiJson, fmtDate, relativeTime } from '@/lib/client';
import { Badge, Btn, Field, Icon, Modal, ProgressBar, Spinner } from './ui';

interface Summary {
  id: string; isDemo: boolean; createdAt: string; updatedAt: string; title: string; subspecialty: string; design: string; journal: string;
  progress: number; approvedCount: number; references: number; datasetRows: number; hasAnalysis: boolean; resultsPresent: boolean; abstractApproved: boolean;
}

export default function HomeClient() {
  const router = useRouter();
  const [projects, setProjects] = useState<Summary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ai, setAi] = useState<{ configured: boolean; provider: string; model: string } | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', subspecialty: '', design: '', journal: '', loe: '' });
  const [formError, setFormError] = useState<string | null>(null);

  async function load() {
    setLoading(true); setError(null);
    try {
      const [pRes, sRes] = await Promise.all([apiJson<any>('/api/projects'), apiJson<any>('/api/status').catch(() => null)]);
      setProjects(pRes.projects || []);
      if (sRes?.ai) setAi(sRes.ai);
    } catch (err: any) { setError(err?.message || 'Could not load projects.'); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function createProject() {
    if (!form.title.trim()) { setFormError('Enter a preliminary study title.'); return; }
    setCreating(true); setFormError(null);
    try {
      const res = await apiJson<any>('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      router.push(`/projects/${res.project.id}`);
    } catch (err: any) { setFormError(err?.message || 'Could not create the project.'); setCreating(false); }
  }

  async function deleteProject(p: Summary) {
    if (!window.confirm(`Delete “${p.title}”? This removes the project, its stored dataset copy, and its generated outputs from this workstation. This cannot be undone.`)) return;
    setDeleting(p.id);
    try {
      await apiJson(`/api/projects/${p.id}`, { method: 'DELETE' });
      setProjects((list) => list.filter((x) => x.id !== p.id));
    } catch (err: any) { setError(err?.message || 'Could not delete the project.'); } finally { setDeleting(null); }
  }

  const demo = projects.find((p) => p.id === 'demo');
  const totalApproved = projects.reduce((sum, p) => sum + p.approvedCount, 0);
  const totalRefs = projects.reduce((sum, p) => sum + p.references, 0);

  return (
    <div className="home">
      <header className="home-nav">
        <div className="home-nav-inner">
          <Link href="/" className="home-brand">
            <span className="brand-mark"><span>O</span><span>S</span></span>
            <span className="brand-text"><strong>OrthoScript</strong><em>Orthopedic Research &amp; Manuscript Studio</em></span>
          </Link>
          <div className="home-nav-right">
            <span className="home-nav-note"><Icon name="Lock" size={14} /> Private local workspace</span>
            <span className={`ai-badge ${ai?.configured ? 'connected' : ''}`} title={ai?.configured ? `AI drafting through ${ai.provider} (${ai.model}).` : 'No AI model key is configured. The local scientific composer writes drafts from your inputs and the real analysis.'}>
              <Icon name={ai?.configured ? 'Sparkles' : 'Pencil'} size={14} />{ai === null ? 'Checking writer…' : ai.configured ? `AI writer · ${ai.model}` : 'Local scientific composer'}
            </span>
          </div>
        </div>
      </header>

      <main className="home-main">
        <section className="home-hero">
          <div className="hero-copy">
            <div className="eyebrow">Orthopedic scientific research &amp; manuscript studio</div>
            <h1>From a clinical question to a <em>submission-ready</em> manuscript.</h1>
            <p className="hero-lead">A research workstation for orthopedic surgeons and clinical researchers. Bring short ideas, a dataset, and your references. OrthoScript builds the protocol, runs real statistics, drafts every section, and checks the manuscript before submission.</p>
            <div className="hero-actions">
              <Btn variant="primary" size="lg" icon="Plus" onClick={() => { setShowNew(true); setFormError(null); }}>Start a new research project</Btn>
              {demo ? <Link href="/projects/demo" className="btn btn-secondary btn-lg"><Icon name="Play" size={16} /><span>Open the demo project</span></Link> : null}
            </div>
            <div className="hero-trust">
              <span><Icon name="ShieldCheck" size={15} /> No fabricated data, references, ethics, or statistics</span>
              <span><Icon name="ChartNoAxesCombined" size={15} /> Real Python statistical engine</span>
              <span><Icon name="Library" size={15} /> Crossref &amp; PubMed verification</span>
            </div>
          </div>
          <div className="hero-visual">
            <div className="workflow-card">
              <div className="workflow-head"><span className="workflow-dot" /><strong>Research workflow</strong><Badge tone="outline">One connected project</Badge></div>
              {[
                { n: '01', icon: 'ClipboardList', title: 'Study information', desc: 'Question, design, outcomes, target journal', state: 'done' },
                { n: '02', icon: 'BookOpenText', title: 'Introduction & Methods', desc: 'Funnel builder, design-specific protocol, sample size', state: 'done' },
                { n: '03', icon: 'ChartNoAxesCombined', title: 'Statistical laboratory', desc: 'Real calculations, tables, figures, diagnostics', state: 'active' },
                { n: '04', icon: 'FileBarChart', title: 'Results, Discussion, Abstract', desc: 'Numbers locked to analysis; claims linked to sources', state: 'todo' },
                { n: '05', icon: 'ShieldCheck', title: 'Review & submission package', desc: 'Consistency checks, checklists, Word, PDF, ZIP', state: 'todo' },
              ].map((s, i) => (
                <div key={s.n} className={`workflow-step ${s.state}`}>
                  <span className="workflow-num">{s.n}</span>
                  <span className="workflow-icon"><Icon name={s.icon} size={18} /></span>
                  <div><strong>{s.title}</strong><em>{s.desc}</em></div>
                  {s.state === 'done' ? <Icon name="CheckCircle2" size={17} /> : s.state === 'active' ? <span className="workflow-live">live</span> : <span className="workflow-pending" />}
                </div>
              ))}
              <div className="workflow-foot"><Icon name="Info" size={14} /><span>Every section reads from the same project record. Missing facts are flagged, never filled in.</span></div>
            </div>
            <div className="hero-stat-card">
              <div><span>Projects</span><strong>{projects.length}</strong></div>
              <div><span>Approved sections</span><strong>{totalApproved}</strong></div>
              <div><span>References</span><strong>{totalRefs}</strong></div>
            </div>
          </div>
        </section>

        <section className="home-projects">
          <div className="section-head">
            <div><div className="eyebrow">Workspace</div><h2>My Research Projects</h2><p>Each project keeps its own study record, dataset, analysis, references, manuscript, and exports.</p></div>
            <Btn variant="primary" icon="Plus" onClick={() => { setShowNew(true); setFormError(null); }}>New research project</Btn>
          </div>
          {error ? <div className="notice-banner warning"><Icon name="AlertTriangle" size={16} /><div>{error} <button type="button" className="link-btn" onClick={load}>Try again</button></div></div> : null}
          {loading ? <div className="project-grid">{[0, 1, 2].map((i) => <div key={i} className="project-card skeleton"><div className="sk-line w40" /><div className="sk-line w90 tall" /><div className="sk-line w70" /><div className="sk-line w100" /></div>)}</div> : null}
          {!loading && !projects.length ? (
            <div className="projects-empty">
              <div className="empty-dataset-icon"><Icon name="FolderKanban" size={30} /></div>
              <h3>No research projects yet</h3>
              <p>Create a project to enter your study information, build the protocol, and upload your dataset.</p>
              <Btn variant="primary" icon="Plus" onClick={() => setShowNew(true)}>Create your first project</Btn>
            </div>
          ) : null}
          {!loading && projects.length ? (
            <div className="project-grid">
              {projects.map((p) => (
                <article key={p.id} className={`project-card ${p.isDemo ? 'demo' : ''}`}>
                  <div className="project-card-top">
                    <div className="project-badges">
                      {p.isDemo ? <Badge tone="gold">Illustrative demo</Badge> : <Badge tone="teal">Research project</Badge>}
                      {p.design ? <Badge tone="outline">{p.design}</Badge> : null}
                    </div>
                    <button type="button" className="icon-btn danger" title="Delete project" aria-label={`Delete ${p.title}`} disabled={deleting === p.id} onClick={() => deleteProject(p)}>
                      <Icon name={deleting === p.id ? 'Loader2' : 'Trash2'} size={16} className={deleting === p.id ? 'spin' : ''} />
                    </button>
                  </div>
                  <Link href={`/projects/${p.id}`} className="project-title-link"><h3>{p.title}</h3></Link>
                  <p className="project-sub">{p.subspecialty || 'Subspecialty not set'}{p.journal ? ` · ${p.journal.replace(/\s*\(.*\)$/, '')}` : ''}</p>
                  <div className="project-progress">
                    <div className="project-progress-head"><span>Manuscript progress</span><strong>{p.approvedCount}/7 sections approved</strong></div>
                    <ProgressBar value={p.progress} />
                  </div>
                  <div className="project-stats">
                    <div><span>Dataset</span><strong>{p.datasetRows ? `${p.datasetRows} rows` : 'Not uploaded'}</strong></div>
                    <div><span>Analysis</span><strong>{p.hasAnalysis ? 'Complete' : 'Not run'}</strong></div>
                    <div><span>References</span><strong>{p.references}</strong></div>
                  </div>
                  <div className="project-card-foot">
                    <span className="project-updated"><Icon name="Clock" size={13} /> Updated {relativeTime(p.updatedAt)}</span>
                    <Link href={`/projects/${p.id}`} className="btn btn-primary btn-sm"><span>Open project</span><Icon name="ArrowRight" size={14} /></Link>
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </section>

        <section className="home-features">
          <div className="feature-card"><span className="feature-icon"><Icon name="ChartNoAxesCombined" size={21} /></span><h3>Real statistics, not simulated prose</h3><p>Uploaded data are analyzed with SciPy, statsmodels, and lifelines. Every p value, confidence interval, table, and figure comes from the actual dataset.</p></div>
          <div className="feature-card"><span className="feature-icon"><Icon name="Library" size={21} /></span><h3>Reference integrity by design</h3><p>DOI and PMID records are checked against Crossref and PubMed. The writer cites only supplied references and flags claims that cannot be verified.</p></div>
          <div className="feature-card"><span className="feature-icon"><Icon name="ShieldCheck" size={21} /></span><h3>Submission checks that explain themselves</h3><p>Consistency, methodology, language, and reference checks show what passed, what needs review, and why. Reporting checklists follow the study design.</p></div>
          <div className="feature-card"><span className="feature-icon"><Icon name="Lock" size={21} /></span><h3>Clinical data stay under your control</h3><p>Projects and datasets are stored locally on this workstation. Patient rows are never sent to the AI writer; only structured summaries and analysis outputs are used.</p></div>
        </section>

        <section className="home-integrity">
          <div className="integrity-mark"><Icon name="ShieldCheck" size={26} /></div>
          <div><h3>Research integrity is a hard rule, not a feature.</h3><p>OrthoScript never fabricates patient data, references, ethical approval, surgical steps, or statistical significance. When information is missing, it says so. When a design cannot support a causal claim, it says so. You remain the author and take responsibility for the final manuscript.</p></div>
        </section>
      </main>

      <footer className="home-footer">
        <span>OrthoScript · Orthopedic Scientific Research &amp; Manuscript Studio</span>
        <span>Local workspace · v1.0 · Verify journal instructions, ethics details, and every reference before submission.</span>
      </footer>

      {showNew ? (
        <Modal title="Create a new research project" onClose={() => { if (!creating) setShowNew(false); }} width={640}
          footer={<><Btn variant="ghost" disabled={creating} onClick={() => setShowNew(false)}>Cancel</Btn><Btn variant="primary" icon="ArrowRight" loading={creating} onClick={createProject}>Create project and open workspace</Btn></>}>
          <div className="new-project-intro"><Icon name="Info" size={16} /><p>Start with the essentials. You can complete the protocol, authors, and declarations inside the project. Nothing is generated until you enter it.</p></div>
          {formError ? <div className="notice-banner warning compact"><Icon name="AlertTriangle" size={15} /><div>{formError}</div></div> : null}
          <Field label="Preliminary study title" hint="A working title is enough. You can refine it later, or choose from suggested titles in Abstract and Keywords.">
            <textarea className="input textarea" rows={2} autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Remnant-preserving versus standard ACL reconstruction: a retrospective comparative cohort study" />
          </Field>
          <div className="grid-2">
            <Field label="Orthopedic subspecialty">
              <select className="input" value={form.subspecialty} onChange={(e) => setForm({ ...form, subspecialty: e.target.value })}>
                <option value="">Select…</option>{SUBSPECIALTIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Study design">
              <select className="input" value={form.design} onChange={(e) => setForm({ ...form, design: e.target.value })}>
                <option value="">Select…</option>{STUDY_DESIGNS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid-2">
            <Field label="Target journal" optional>
              <select className="input" value={form.journal} onChange={(e) => setForm({ ...form, journal: e.target.value })}>
                <option value="">Not selected yet</option>{JOURNALS.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </Field>
            <Field label="Level of evidence" optional>
              <select className="input" value={form.loe} onChange={(e) => setForm({ ...form, loe: e.target.value })}>
                <option value="">Not selected yet</option>{LEVELS_OF_EVIDENCE.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
          </div>
          <div className="new-project-note"><Icon name="ShieldCheck" size={15} /><span>New projects start empty. No demo text, data, or references are copied into your project.</span></div>
        </Modal>
      ) : null}
    </div>
  );
}
