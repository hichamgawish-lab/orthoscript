import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

function pythonBin(): string {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venv = path.join(process.cwd(), '.venv', 'bin', 'python');
  if (fs.existsSync(venv)) return venv;
  return 'python3';
}

export async function runPython<T = any>(script: 'stats_engine.py' | 'doc_engine.py', payload: any, timeoutMs = 180000): Promise<T> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), 'python', script);
    const child = spawn(pythonBin(), [scriptPath], {
      cwd: process.cwd(),
      env: { ...process.env, PYTHONUNBUFFERED: '1', MPLBACKEND: 'Agg' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('The analysis engine timed out. Reduce the dataset size or try again.'));
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += String(d); });
    child.stderr.on('data', (d) => { stderr += String(d); });
    child.on('error', (err) => { clearTimeout(timer); reject(new Error(`Could not start the Python engine: ${err.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      let parsed: any = null;
      try { parsed = JSON.parse(stdout.trim().split('\n').filter(Boolean).pop() || 'null'); } catch { /* handled below */ }
      if (code !== 0) {
        const message = parsed?.error || stderr.trim().split('\n').slice(-4).join(' ') || `Python engine exited with code ${code}.`;
        reject(new Error(message));
        return;
      }
      if (parsed && typeof parsed === 'object' && parsed.error) { reject(new Error(parsed.error)); return; }
      if (parsed === null) { reject(new Error(stderr.trim().split('\n').slice(-3).join(' ') || 'The Python engine returned an empty response.')); return; }
      resolve(parsed as T);
    });
    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}
