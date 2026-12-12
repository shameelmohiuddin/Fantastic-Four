import fs from 'fs';
import path from 'path';
import { callGeminiJSON } from './gemini.js';
import {
  analyzeSchema,
  DEPARTMENT_MAP,
  draftSchema,
  duplicateSchema,
  followupsSchema,
  prioritySchema,
} from './schemas.js';
import { UPLOADS_DIR } from './store.js';

function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || Number.isNaN(v))) {
    return Infinity;
  }
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function buildImagePart(buffer, mimeType) {
  if (!buffer) return null;
  return {
    inlineData: {
      data: buffer.toString('base64'),
      mimeType: mimeType || 'image/jpeg',
    },
  };
}

function loadCandidateRasterPart(photoUrl) {
  if (!photoUrl || !photoUrl.startsWith('/uploads/')) return null;
  const filename = path.basename(photoUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(filename).toLowerCase();
  const mimeMap = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };
  const mimeType = mimeMap[ext];
  if (!mimeType) return null;
  return buildImagePart(fs.readFileSync(fullPath), mimeType);
}

export async function analyzeReport({
  photoBuffer,
  mimeType,
  description = '',
  location = '',
  lat = null,
  lng = null,
  answers = [],
}) {
  const answersText =
    Array.isArray(answers) && answers.length > 0
      ? `\nFollow-up Q&A already provided:\n${answers.map((a, i) => `${i + 1}. Q: ${a.question}\n   A: ${a.answer}`).join('\n')}`
      : '';

  const coordsText =
    typeof lat === 'number' && typeof lng === 'number'
      ? `Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`
      : 'Coordinates: not provided';

  const prompt = `You are CivicLens, a civic-issue triage assistant.
Analyze the resident's submission (photo if attached + text). The resident may write in English, Kannada, Hindi, or code-mixed text; always output clean English.

Rules:
- Be strictly honest about evidence:
  - visible_evidence: ONLY facts directly observable in the photo (empty array if no photo or nothing clear).
  - user_claims: facts stated by the resident in text/answers that are not independently verified by the photo.
  - uncertain: key details that cannot be confirmed (e.g., depth under water, duration, exact landmark).
- missing_details: concrete missing facts needed for a municipal crew to act (e.g., exact landmark, whether traffic is blocked, how long it has been there, proximity to school/hospital).
- completeness_pct: 0 to 100. Vague input with no landmark/impact should score ~25-45. Detailed input with photo + landmark + impact + duration should score >= 85.
- followups: 2 to 3 short, focused questions ONLY about missing_details. If completeness_pct >= 85, return an empty array [].

Resident description: "${description || '(none)'}"
Location text: "${location || '(none)'}"
${coordsText}${answersText}`;

  const parts = [];
  const imgPart = buildImagePart(photoBuffer, mimeType);
  if (imgPart) parts.push(imgPart);
  parts.push({ text: prompt });

  return callGeminiJSON({
    purpose: 'Analyze Citizen Report',
    inputSummary: `text="${(description || '').slice(0, 60)}" photo=${Boolean(imgPart)} answers=${answers.length}`,
    contents: [{ role: 'user', parts }],
    responseSchema: analyzeSchema,
    temperature: 0.2,
  });
}

export async function generateFollowups({ description = '', location = '', missing_details = [], answers = [] }) {
  const prompt = `You are CivicLens. Based on the resident's report and missing details, ask 2 to 3 short, practical follow-up questions ONLY about what is still missing.
Also estimate updated completeness_pct (0-100). If >= 85, return empty questions [].

Description: "${description}"
Location: "${location}"
Missing details: ${JSON.stringify(missing_details)}
Previous answers: ${JSON.stringify(answers)}`;

  return callGeminiJSON({
    purpose: 'Generate Follow-up Questions',
    inputSummary: `missing=${missing_details.length} prevAnswers=${answers.length}`,
    contents: prompt,
    responseSchema: followupsSchema,
    temperature: 0.2,
  });
}

export async function draftReport({
  description = '',
  location = '',
  lat = null,
  lng = null,
  analysis = {},
  answers = [],
}) {
  const answersText =
    Array.isArray(answers) && answers.length > 0
      ? answers.map((a, i) => `${i + 1}. Q: ${a.question} -> A: ${a.answer}`).join('\n')
      : 'None';

  const coordsText =
    typeof lat === 'number' && typeof lng === 'number'
      ? `Map pin: ${lat.toFixed(5)}, ${lng.toFixed(5)}`
      : 'Map pin: none';

  const prompt = `You are CivicLens. Draft a clear, formal, editable civic issue report in English from the resident's input, photo analysis, and follow-up answers.
If the resident wrote in Kannada/Hindi/code-mixed text, translate and formalize it accurately without inventing facts.

Use ONLY one of these generic department names:
${Object.values(DEPARTMENT_MAP).join(', ')}

Rules:
- Never invent personal contact details or verified diagnoses.
- Set disclaimer to exactly: "AI suggestion. Please review before submitting."
- Recompute completeness_pct (0-100) incorporating the follow-up answers.
- Keep visible_evidence, user_claims, and uncertain clearly separated.

Initial description: "${description}"
Location text: "${location}"
${coordsText}
Prior analysis: ${JSON.stringify(analysis)}
Follow-up answers:
${answersText}`;

  return callGeminiJSON({
    purpose: 'Draft Editable Report',
    inputSummary: `cat=${analysis?.category || 'unknown'} answers=${answers.length}`,
    contents: prompt,
    responseSchema: draftSchema,
    temperature: 0.2,
  });
}

export async function checkDuplicate({ newReport, newPhotoBuffer, newPhotoMime, existingReports }) {
  const openReports = existingReports.filter((r) => r.status !== 'Resolved');
  if (openReports.length === 0) {
    return { is_duplicate: false, matched_report_id: '', reason: 'No open reports to compare.', confidence: 1 };
  }

  // Rank up to 4 most plausible candidates (same category or geographically closest)
  const scored = openReports.map((r) => {
    const sameCat = r.category === newReport.category ? 0 : 1;
    const dist = haversineKm(newReport.lat, newReport.lng, r.lat, r.lng);
    return { report: r, sortKey: sameCat * 1000 + (Number.isFinite(dist) ? dist : 500) };
  });
  scored.sort((a, b) => a.sortKey - b.sortKey);
  const candidates = scored.slice(0, 4).map((s) => s.report);

  const parts = [];
  const newImgPart = buildImagePart(newPhotoBuffer, newPhotoMime);
  if (newImgPart) {
    parts.push({ text: 'NEW REPORT PHOTO:' });
    parts.push(newImgPart);
  }

  const candidateSummaries = [];
  for (const c of candidates) {
    const dist = haversineKm(newReport.lat, newReport.lng, c.lat, c.lng);
    candidateSummaries.push({
      id: c.id,
      title: c.title,
      category: c.category,
      location: c.location,
      distance_km: Number.isFinite(dist) ? Number(dist.toFixed(2)) : null,
      issue: c.issue,
      report_count: c.report_count,
    });
    const candImg = loadCandidateRasterPart(c.photo_url);
    if (candImg) {
      parts.push({ text: `CANDIDATE ${c.id} PHOTO:` });
      parts.push(candImg);
    }
  }

  parts.push({
    text: `You are CivicLens Duplicate Detector.
Compare the NEW REPORT against the EXISTING OPEN CANDIDATES and decide if the new report describes the SAME physical civic issue (same location/landmark and same problem type, even if phrased differently or photographed from another angle).

NEW REPORT:
${JSON.stringify({
  title: newReport.title,
  category: newReport.category,
  location: newReport.location,
  lat: newReport.lat,
  lng: newReport.lng,
  issue: newReport.issue,
})}

EXISTING OPEN CANDIDATES:
${JSON.stringify(candidateSummaries, null, 2)}

If it is a duplicate, set is_duplicate=true, matched_report_id to the exact candidate id, confidence (0..1), and a concise 1-sentence reason. Otherwise set is_duplicate=false and matched_report_id="".`,
  });

  return callGeminiJSON({
    purpose: 'Multimodal Duplicate Check',
    inputSummary: `new="${(newReport.title || '').slice(0, 45)}" vs ${candidates.length} open candidates`,
    contents: [{ role: 'user', parts }],
    responseSchema: duplicateSchema,
    temperature: 0.1,
  });
}

export async function scorePriority(report) {
  const ageHours = Math.max(
    1,
    Math.round((Date.now() - new Date(report.created_at || Date.now()).getTime()) / 3600000)
  );

  const prompt = `You are CivicLens Priority Ranker.
Score this civic issue from 1 to 100 based on:
1. Urgency/severity (${report.urgency})
2. Duplicate resident count (${report.report_count || 1} residents)
3. Real-world context in location/issue (e.g. near a school, hospital, bus stop, main junction, nighttime safety)
4. Age (${ageHours} hours open)

Return rank_score (1-100) and a crisp one-line reason.

Report:
Title: ${report.title}
Category: ${report.category}
Urgency: ${report.urgency} (${report.urgency_reason || ''})
Location: ${report.location}
Issue: ${report.issue}
Report count: ${report.report_count || 1}`;

  return callGeminiJSON({
    purpose: 'Priority Ranking Score',
    inputSummary: `id=${report.id} urgency=${report.urgency} count=${report.report_count || 1}`,
    contents: prompt,
    responseSchema: prioritySchema,
    temperature: 0.1,
  });
}
