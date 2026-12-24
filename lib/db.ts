import fs from 'fs';
import path from 'path';
import type { DB, Project } from './types';
import { buildDemoProject } from './seed';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

declare global {
  // eslint-disable-next-line no-var
  var __orthoDbCache: DB | null | undefined;
  // eslint-disable-next-line no-var
  var __orthoDbChain: Promise<any> | undefined;
}

function ensureDirs() {
  for (const d of ['data', 'data/datasets', 'data/uploads', 'data/outputs']) fs.mkdirSync(path.join(process.cwd(), d), { recursive: true });
}

function loadDb(): DB {
  ensureDirs();
  if (global.__orthoDbCache) return global.__orthoDbCache;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DB;
      if (parsed && Array.isArray(parsed.projects)) {
        global.__orthoDbCache = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.error('Could not read project database; recreating demo workspace.', err);
  }
  const db: DB = { projects: [] };
  try {
    db.projects.push(buildDemoProject());
  } catch (err) {
    console.error('Demo project could not be seeded.', err);
  }
  persistSync(db);
  global.__orthoDbCache = db;
  return db;
}

function persistSync(db: DB) {
  ensureDirs();
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

export function getDb(): DB {
  return loadDb();
}

export function getProject(id: string): Project | null {
  return loadDb().projects.find((p) => p.id === id) || null;
}

export function listProjects(): Project[] {
  return loadDb().projects;
}

export async function mutateDb<T>(mutator: (db: DB) => T | Promise<T>): Promise<T> {
  const prev = global.__orthoDbChain || Promise.resolve();
  const run = prev.then(async () => {
    const db = loadDb();
    const result = await mutator(db);
    db.projects.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    persistSync(db);
    global.__orthoDbCache = db;
    return result;
  });
  global.__orthoDbChain = run.catch(() => undefined);
  return run;
}

export async function saveProject(project: Project): Promise<Project> {
  return mutateDb((db) => {
    const next = { ...project, updatedAt: new Date().toISOString() };
    const idx = db.projects.findIndex((p) => p.id === project.id);
    if (idx === -1) db.projects.push(next);
    else db.projects[idx] = next;
    return next;
  });
}

export async function removeProject(id: string): Promise<boolean> {
  return mutateDb((db) => {
    const idx = db.projects.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    db.projects.splice(idx, 1);
    return true;
  });
}

export function dataPath(...parts: string[]): string {
  ensureDirs();
  return path.join(DATA_DIR, ...parts);
}

export function datasetFilePath(project: Project): string | null {
  if (!project.dataset?.path) return null;
  const rel = project.dataset.path.replace(/^\/+/, '');
  const full = path.resolve(DATA_DIR, rel);
  if (!full.startsWith(path.resolve(DATA_DIR))) return null;
  return full;
}
