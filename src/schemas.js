import { Type } from './gemini.js';

export const CATEGORIES = [
  'Road damage',
  'Garbage/sanitation',
  'Streetlight/electrical',
  'Water/drainage',
  'Unsafe public space',
  'Other',
];

export const SEVERITIES = ['Low', 'Medium', 'High'];

export const STATUSES = ['Submitted', 'In review', 'Resolved'];

export const DEPARTMENT_MAP = {
  'Road damage': 'Municipal Roads & Infrastructure Dept',
  'Garbage/sanitation': 'Municipal Solid Waste & Sanitation Dept',
  'Streetlight/electrical': 'Public Streetlighting & Electrical Dept',
  'Water/drainage': 'Stormwater & Water Supply Dept',
  'Unsafe public space': 'Public Works & Safety Dept',
  Other: 'General Municipal Grievance Cell',
};

export const analyzeSchema = {
  type: Type.OBJECT,
  properties: {
    category: { type: Type.STRING, enum: CATEGORIES },
    severity: { type: Type.STRING, enum: SEVERITIES },
    summary: { type: Type.STRING },
    visible_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
    user_claims: { type: Type.ARRAY, items: { type: Type.STRING } },
    uncertain: { type: Type.ARRAY, items: { type: Type.STRING } },
    missing_details: { type: Type.ARRAY, items: { type: Type.STRING } },
    confidence: { type: Type.NUMBER },
    completeness_pct: { type: Type.INTEGER },
    followups: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'category',
    'severity',
    'summary',
    'visible_evidence',
    'user_claims',
    'uncertain',
    'missing_details',
    'confidence',
    'completeness_pct',
    'followups',
  ],
};

export const followupsSchema = {
  type: Type.OBJECT,
  properties: {
    questions: { type: Type.ARRAY, items: { type: Type.STRING } },
    completeness_pct: { type: Type.INTEGER },
  },
  required: ['questions', 'completeness_pct'],
};

export const draftSchema = {
  type: Type.OBJECT,
  properties: {
    completeness_pct: { type: Type.INTEGER },
    title: { type: Type.STRING },
    issue: { type: Type.STRING },
    location: { type: Type.STRING },
    evidence: { type: Type.STRING },
    department: { type: Type.STRING },
    urgency: { type: Type.STRING, enum: SEVERITIES },
    urgency_reason: { type: Type.STRING },
    visible_evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
    user_claims: { type: Type.ARRAY, items: { type: Type.STRING } },
    uncertain: { type: Type.ARRAY, items: { type: Type.STRING } },
    disclaimer: { type: Type.STRING },
  },
  required: [
    'completeness_pct',
    'title',
    'issue',
    'location',
    'evidence',
    'department',
    'urgency',
    'urgency_reason',
    'visible_evidence',
    'user_claims',
    'uncertain',
    'disclaimer',
  ],
};

export const duplicateSchema = {
  type: Type.OBJECT,
  properties: {
    is_duplicate: { type: Type.BOOLEAN },
    matched_report_id: { type: Type.STRING },
    reason: { type: Type.STRING },
    confidence: { type: Type.NUMBER },
  },
  required: ['is_duplicate', 'matched_report_id', 'reason', 'confidence'],
};

export const prioritySchema = {
  type: Type.OBJECT,
  properties: {
    rank_score: { type: Type.INTEGER },
    reason: { type: Type.STRING },
  },
  required: ['rank_score', 'reason'],
};
