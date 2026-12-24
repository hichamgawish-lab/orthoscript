'use client';

import React from 'react';
import {
  Activity, AlertCircle, AlertTriangle, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, BookOpenText, BrainCircuit, Check,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleHelp, ClipboardCheck, ClipboardList, Clock, Copy, Download,
  Edit3, ExternalLink, Eye, EyeOff, FileBarChart, FileCheck2, FilePlus2, FileSpreadsheet, FileText, Filter, Flag, FolderKanban,
  FolderOpen, GraduationCap, HelpCircle, Info, Library, LineChart, Link2, ListChecks, Loader2, Lock, Menu, MessageSquareText,
  MessagesSquare, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, RefreshCw, RotateCcw, Save, Scale, Search,
  Send, Settings, ShieldCheck, Sparkles, Stethoscope, Trash2, Upload, UserRound, Wand2, X, XCircle, ChartNoAxesCombined, BookMarked,
  ClipboardPenLine, Microscope,   Quote, Undo2, Redo2, Circle, Dot, CheckCheck, SlidersHorizontal, FileDown, FileUp, Table2, Image as ImageIcon, Maximize2, Minimize2, Lightbulb, Calculator, Play,
} from 'lucide-react';

export const ICONS: Record<string, any> = {
  Activity, AlertCircle, AlertTriangle, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, BookOpenText, BrainCircuit, Check,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleHelp, ClipboardCheck, ClipboardList, Clock, Copy, Download,
  Edit3, ExternalLink, Eye, EyeOff, FileBarChart, FileCheck2, FilePlus2, FileSpreadsheet, FileText, Filter, Flag, FolderKanban, FolderOpen,
  GraduationCap, HelpCircle, Info, Library, LineChart, Link2, ListChecks, Loader2, Lock, Menu, MessageSquareText, MessagesSquare,
  MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, RefreshCw, RotateCcw, Save, Scale, Search, Send, Settings, ShieldCheck,
  Sparkles, Stethoscope, Trash2, Upload, UserRound, Wand2, X, XCircle, ChartNoAxesCombined, BookMarked, ClipboardPenLine, Microscope,
  Quote, Undo2, Redo2, Circle, Dot, CheckCheck, SlidersHorizontal, FileDown, FileUp, Table2, ImageIcon, Maximize2, Minimize2, Lightbulb, Calculator, Play,
};

export function Icon({ name, size = 18, className = '', strokeWidth = 1.8 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  const Cmp = ICONS[name] || Circle;
  return <Cmp size={size} className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'teal';
  size?: 'sm' | 'md' | 'lg' | 'xs';
  icon?: string;
  iconRight?: string;
  loading?: boolean;
  active?: boolean;
};

export function Btn({ children, variant = 'secondary', size = 'md', icon, iconRight, loading, active, className = '', disabled, ...rest }: BtnProps) {
  return (
    <button type="button" className={`btn btn-${variant} btn-${size} ${active ? 'is-active' : ''} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 size={size === 'xs' || size === 'sm' ? 14 : 16} className="spin" /> : icon ? <Icon name={icon} size={size === 'xs' || size === 'sm' ? 14 : 16} /> : null}
      {children ? <span>{children}</span> : null}
      {iconRight ? <Icon name={iconRight} size={14} /> : null}
    </button>
  );
}

export function Field({ label, hint, children, className = '', optional }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string; optional?: boolean }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}{optional ? <em>optional</em> : null}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Badge({ children, tone = 'neutral', className = '' }: { children: React.ReactNode; tone?: 'neutral' | 'teal' | 'navy' | 'gold' | 'red' | 'green' | 'outline'; className?: string }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>;
}

export function Spinner({ label }: { label?: string }) {
  return <div className="spinner-wrap"><Loader2 className="spin" size={20} /><span>{label || 'Loading…'}</span></div>;
}

export function EmptyHint({ icon = 'Info', children }: { icon?: string; children: React.ReactNode }) {
  return <div className="hint-box"><Icon name={icon} size={17} /><div>{children}</div></div>;
}

export function Modal({ title, onClose, children, width = 620, footer }: { title: string; onClose: () => void; children: React.ReactNode; width?: number; footer?: React.ReactNode }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card" style={{ maxWidth: width }}>
        <div className="modal-head"><h3>{title}</h3><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="X" size={18} /></button></div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Collapse({ title, subtitle, open, onToggle, children, badge }: { title: React.ReactNode; subtitle?: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode; badge?: React.ReactNode }) {
  return (
    <div className={`collapse ${open ? 'open' : ''}`}>
      <button type="button" className="collapse-head" onClick={onToggle} aria-expanded={open}>
        <span className="collapse-titles"><span className="collapse-title">{title}{badge}</span>{subtitle ? <span className="collapse-sub">{subtitle}</span> : null}</span>
        <Icon name={open ? 'ChevronUp' : 'ChevronDown'} size={17} />
      </button>
      {open ? <div className="collapse-body">{children}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: string }[]; size?: 'sm' | 'md' }) {
  return (
    <div className={`segmented seg-${size}`}>
      {options.map((o) => (
        <button type="button" key={o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.icon ? <Icon name={o.icon} size={14} /> : null}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Toast({ message, kind = 'info', onClose }: { message: string; kind?: 'info' | 'success' | 'error' | 'warning'; onClose?: () => void }) {
  return (
    <div className={`toast toast-${kind}`} role="status">
      <Icon name={kind === 'error' ? 'XCircle' : kind === 'success' ? 'CheckCircle2' : kind === 'warning' ? 'AlertTriangle' : 'Info'} size={18} />
      <span>{message}</span>
      {onClose ? <button type="button" onClick={onClose} aria-label="Dismiss"><Icon name="X" size={15} /></button> : null}
    </div>
  );
}

export function ProgressBar({ value, tone = 'teal' }: { value: number; tone?: 'teal' | 'navy' }) {
  return <div className="progress-track"><div className={`progress-fill fill-${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

export function PageTitle({ eyebrow, title, sub, actions, icon }: { eyebrow?: string; title: string; sub?: React.ReactNode; actions?: React.ReactNode; icon?: string }) {
  return (
    <div className="page-title">
      <div className="page-title-text">
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h1>{icon ? <span className="title-icon"><Icon name={icon} size={22} /></span> : null}{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {actions ? <div className="page-title-actions">{actions}</div> : null}
    </div>
  );
}
