import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  authMiddleware,
  loginUser,
  registerUser,
  signToken,
} from './src/auth.js';
import {
  analyzeReport,
  checkDuplicate,
  draftReport,
  generateFollowups,
  scorePriority,
} from './src/civicService.js';
import { callGeminiJSON, getGeminiLogs, getGeminiStatus, Type } from './src/gemini.js';
import { CATEGORIES, DEPARTMENT_MAP, SEVERITIES, STATUSES } from './src/schemas.js';
import {
  deleteReport,
  getReports,
  getStorageBackend,
  resetToSeedReports,
  saveUploadedPhoto,
  UPLOADS_DIR,
  updateReportStatus,
  upsertReport,
} from './src/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(authMiddleware);

// Auth routes (real registration + login + hardcoded demo@civiclens.local + User/Admin mode switch)
app.post('/api/auth/register', async (req, res) => {
  try {
    const result = await registerUser(req.body || {});
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const result = await loginUser(req.body || {});
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(401).json({ ok: false, error: err.message });
  }
});

app.get('/api/auth/me', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ ok: false, error: 'Not signed in.' });
  }
  res.json({ ok: true, user: req.user });
});

app.post('/api/auth/mode', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ ok: false, error: 'Sign in first to switch mode.' });
  }
  const mode = req.body?.mode === 'admin' ? 'admin' : 'user';
  const updatedUser = { id: req.user.id, name: req.user.name, email: req.user.email, mode };
  res.json({ ok: true, user: updatedUser, token: signToken(updatedUser) });
});

function parseOptionalNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function parseJsonField(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

// Stage 1: Health check
app.get('/api/health', async (_req, res) => {
  res.json({
    ok: true,
    service: 'CivicLens',
    storage: await getStorageBackend(),
    timestamp: new Date().toISOString(),
    gemini: getGeminiStatus(),
  });
});

// Stage 1: Gemini verification route
app.get('/api/test-gemini', async (_req, res) => {
  try {
    const result = await callGeminiJSON({
      purpose: 'Stage 1 Health Test',
      inputSummary: 'Verify Gemini API key and structured JSON schema',
      contents: 'Respond with a brief confirmation that CivicLens Gemini integration is online.',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          status: { type: Type.STRING },
          message: { type: Type.STRING },
        },
        required: ['status', 'message'],
      },
    });

    res.json({
      ok: true,
      gemini: getGeminiStatus(),
      result,
      logs: getGeminiLogs().slice(0, 5),
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err.message || 'Gemini API call failed',
      gemini: getGeminiStatus(),
    });
  }
});

// Stage 4: Gemini call log
app.get('/api/logs', (_req, res) => {
  res.json({ logs: getGeminiLogs() });
});

// Stage 2: Analyze photo + description + optional location/coords + optional prior answers
app.post('/api/analyze', upload.single('photo'), async (req, res) => {
  try {
    const description = (req.body.description || '').trim();
    const location = (req.body.location || '').trim();
    const lat = parseOptionalNumber(req.body.lat);
    const lng = parseOptionalNumber(req.body.lng);
    const answers = parseJsonField(req.body.answers, []);

    if (!req.file && !description) {
      return res.status(400).json({ ok: false, error: 'Please provide a photo or a description.' });
    }

    const analysis = await analyzeReport({
      photoBuffer: req.file?.buffer || null,
      mimeType: req.file?.mimetype || null,
      description,
      location,
      lat,
      lng,
      answers,
    });

    res.json({ ok: true, analysis });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message || 'Failed to analyze report with Gemini.' });
  }
});

// Stage 2: Standalone follow-up questions endpoint (if called separately)
app.post('/api/followups', async (req, res) => {
  try {
    const { description = '', location = '', missing_details = [], answers = [] } = req.body || {};
    const result = await generateFollowups({ description, location, missing_details, answers });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message || 'Failed to generate follow-up questions.' });
  }
});

// Stage 2: Draft editable civic report
app.post('/api/draft', async (req, res) => {
  try {
    const {
      description = '',
      location = '',
      lat = null,
      lng = null,
      analysis = {},
      answers = [],
    } = req.body || {};

    const draft = await draftReport({
      description,
      location,
      lat: parseOptionalNumber(lat),
      lng: parseOptionalNumber(lng),
      analysis,
      answers,
    });

    res.json({ ok: true, draft });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message || 'Failed to draft report with Gemini.' });
  }
});

// Stage 3 & 4: List reports sorted by priority (open first, then resolved)
app.get('/api/reports', async (_req, res) => {
  const list = await getReports();
  const reports = list.slice().sort((a, b) => {
    if (a.status === 'Resolved' && b.status !== 'Resolved') return 1;
    if (a.status !== 'Resolved' && b.status === 'Resolved') return -1;
    return (b.priority_score || 0) - (a.priority_score || 0);
  });
  res.json({ ok: true, reports });
});

// Stage 3 & 4: Submit report -> Multimodal Duplicate Detection -> Merge or Create -> Priority Scoring
app.post('/api/reports', upload.single('photo'), async (req, res) => {
  try {
    const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'Other';
    const urgency = SEVERITIES.includes(req.body.urgency) ? req.body.urgency : 'Medium';
    const lat = parseOptionalNumber(req.body.lat);
    const lng = parseOptionalNumber(req.body.lng);

    const newReportData = {
      title: (req.body.title || '').trim() || 'Untitled Civic Issue',
      issue: (req.body.issue || '').trim() || (req.body.description || '').trim(),
      category,
      urgency,
      urgency_reason: (req.body.urgency_reason || '').trim(),
      location: (req.body.location || '').trim() || 'Location not specified',
      lat,
      lng,
      department: (req.body.department || '').trim() || DEPARTMENT_MAP[category],
      evidence: (req.body.evidence || '').trim(),
      visible_evidence: parseJsonField(req.body.visible_evidence, []),
      user_claims: parseJsonField(req.body.user_claims, []),
      uncertain: parseJsonField(req.body.uncertain, []),
    };

    if (!newReportData.issue) {
      return res.status(400).json({ ok: false, error: 'Report issue description is required.' });
    }

    const photoUrl = saveUploadedPhoto(req.file);
    const reports = await getReports();

    // Stage 4: Multimodal Duplicate Detection
    let dupResult = { is_duplicate: false, matched_report_id: '', reason: '', confidence: 0 };
    try {
      dupResult = await checkDuplicate({
        newReport: newReportData,
        newPhotoBuffer: req.file?.buffer || null,
        newPhotoMime: req.file?.mimetype || null,
        existingReports: reports,
      });
    } catch (dupErr) {
      console.warn('[DuplicateCheck] Non-fatal error, proceeding as new report:', dupErr.message);
    }

    const matchedIdx =
      dupResult.is_duplicate && dupResult.confidence >= 0.6 && dupResult.matched_report_id
        ? reports.findIndex((r) => r.id === dupResult.matched_report_id)
        : -1;

    if (matchedIdx !== -1) {
      const target = reports[matchedIdx];
      target.report_count = (target.report_count || 1) + 1;
      if (photoUrl) {
        target.evidence_gallery = target.evidence_gallery || [];
        target.evidence_gallery.push(photoUrl);
      }
      target.duplicate_reasons = target.duplicate_reasons || [];
      if (dupResult.reason) {
        target.duplicate_reasons.push(dupResult.reason);
      }
      target.updated_at = new Date().toISOString();

      try {
        const prio = await scorePriority(target);
        target.priority_score = prio.rank_score;
        target.priority_reason = prio.reason;
      } catch {
        target.priority_score = Math.min(100, (target.priority_score || 50) + 5);
      }

      await upsertReport(target);
      return res.status(200).json({
        ok: true,
        merged: true,
        duplicate_check: dupResult,
        report: target,
      });
    }

    const now = new Date().toISOString();
    const created = {
      id: `rep_${Date.now().toString(36)}`,
      ...newReportData,
      status: 'Submitted',
      report_count: 1,
      photo_url: photoUrl || '/demo-photos/pothole-gate.svg',
      evidence_gallery: photoUrl ? [photoUrl] : [],
      duplicate_reasons: [],
      priority_score: urgency === 'High' ? 80 : urgency === 'Medium' ? 55 : 30,
      priority_reason: 'Initial urgency-based score.',
      created_at: now,
      updated_at: now,
    };

    try {
      const prio = await scorePriority(created);
      created.priority_score = prio.rank_score;
      created.priority_reason = prio.reason;
    } catch (prioErr) {
      console.warn('[PriorityScore] Non-fatal fallback used:', prioErr.message);
    }

    await upsertReport(created);

    res.status(201).json({
      ok: true,
      merged: false,
      duplicate_check: dupResult,
      report: created,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message || 'Failed to save report.' });
  }
});

// Stage 3: Update report status (Admin mode only)
app.patch('/api/reports/:id', async (req, res) => {
  if (req.user?.mode !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Admin mode required to change status.' });
  }
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) {
    return res.status(400).json({
      ok: false,
      error: `Invalid status. Must be one of: ${STATUSES.join(', ')}`,
    });
  }
  const updated = await updateReportStatus(req.params.id, status);
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'Report not found.' });
  }
  res.json({ ok: true, report: updated });
});

// Delete report (Admin mode only)
app.delete('/api/reports/:id', async (req, res) => {
  if (req.user?.mode !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Admin mode required to delete reports.' });
  }
  const removed = await deleteReport(req.params.id);
  if (!removed) {
    return res.status(404).json({ ok: false, error: 'Report not found.' });
  }
  res.json({ ok: true, deletedId: req.params.id });
});

// Stage 5: Reset demo seed data
app.post('/api/seed', async (req, res) => {
  if (req.user && req.user.mode !== 'admin') {
    return res.status(403).json({ ok: false, error: 'Admin mode required to reset demo data.' });
  }
  const reports = await resetToSeedReports();
  res.json({ ok: true, count: reports.length, reports });
});

// Serve index.html explicitly for '/' (prevents Vercel from rendering README.md)
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`CivicLens server running at http://localhost:${PORT}`);
    console.log(`Gemini status:`, getGeminiStatus());
  });
}

export default app;
