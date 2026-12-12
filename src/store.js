import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isSupabaseTableReady, supabase } from './supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL ? '/tmp' : path.join(ROOT_DIR, 'data');
const REPORTS_FILE = path.join(DATA_DIR, IS_VERCEL ? 'civiclens-reports.json' : 'reports.json');
const SEED_FILE = path.join(ROOT_DIR, 'src', 'seed-reports.json');
export const UPLOADS_DIR = IS_VERCEL ? '/tmp/uploads' : path.join(ROOT_DIR, 'uploads');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function getSeedReports() {
  if (!fs.existsSync(SEED_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function readLocalReports() {
  ensureDirs();
  if (!fs.existsSync(REPORTS_FILE)) {
    const seed = getSeedReports();
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    return JSON.parse(fs.readFileSync(REPORTS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeLocalReports(reports) {
  ensureDirs();
  fs.writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), 'utf8');
}

export async function getStorageBackend() {
  return (await isSupabaseTableReady('reports')) ? 'supabase' : 'json';
}

export async function getReports() {
  if (await isSupabaseTableReady('reports')) {
    const { data, error } = await supabase.from('reports').select('*');
    if (!error && Array.isArray(data)) {
      if (data.length === 0) {
        return resetToSeedReports();
      }
      return data;
    }
  }
  return readLocalReports();
}

export async function upsertReport(report) {
  if (await isSupabaseTableReady('reports')) {
    const { data, error } = await supabase.from('reports').upsert(report).select().single();
    if (!error && data) return data;
  }
  const reports = readLocalReports();
  const idx = reports.findIndex((r) => r.id === report.id);
  if (idx !== -1) reports[idx] = report;
  else reports.unshift(report);
  writeLocalReports(reports);
  return report;
}

export async function resetToSeedReports() {
  const seed = getSeedReports();
  if (await isSupabaseTableReady('reports')) {
    await supabase.from('reports').delete().neq('id', '');
    if (seed.length > 0) {
      await supabase.from('reports').insert(seed);
    }
    return seed;
  }
  writeLocalReports(seed);
  return seed;
}

export async function updateReportStatus(id, status) {
  const updatedAt = new Date().toISOString();
  if (await isSupabaseTableReady('reports')) {
    const { data, error } = await supabase
      .from('reports')
      .update({ status, updated_at: updatedAt })
      .eq('id', id)
      .select()
      .single();
    if (!error && data) return data;
    return null;
  }
  const reports = readLocalReports();
  const idx = reports.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  reports[idx].status = status;
  reports[idx].updated_at = updatedAt;
  writeLocalReports(reports);
  return reports[idx];
}

export async function deleteReport(id) {
  if (await isSupabaseTableReady('reports')) {
    const { error, count } = await supabase
      .from('reports')
      .delete({ count: 'exact' })
      .eq('id', id);
    if (!error) return (count || 0) > 0;
  }
  const reports = readLocalReports();
  const idx = reports.findIndex((r) => r.id === id);
  if (idx === -1) return false;
  reports.splice(idx, 1);
  writeLocalReports(reports);
  return true;
}

export function saveUploadedPhoto(file) {
  if (!file) return null;
  if (IS_VERCEL) {
    const mime = file.mimetype || 'image/jpeg';
    return `data:${mime};base64,${file.buffer.toString('base64')}`;
  }
  ensureDirs();
  const ext = path.extname(file.originalname || '') || '.jpg';
  const safeName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
  const fullPath = path.join(UPLOADS_DIR, safeName);
  fs.writeFileSync(fullPath, file.buffer);
  return `/uploads/${safeName}`;
}
