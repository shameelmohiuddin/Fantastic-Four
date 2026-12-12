import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resetToSeedReports } from '../src/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const demoDir = path.resolve(__dirname, '..', 'public', 'demo-photos');

fs.mkdirSync(demoDir, { recursive: true });

const scenes = {
  'pothole-gate.svg': `
    <rect width="320" height="200" fill="#2b2b2b"/>
    <path d="M0 130 L320 110 L320 200 L0 200 Z" fill="#1c1c1c"/>
    <ellipse cx="160" cy="140" rx="82" ry="30" fill="#0d0d0d" stroke="#555" stroke-width="3"/>
    <ellipse cx="162" cy="143" rx="64" ry="20" fill="#3a5f7d"/>
    <path d="M120 140 Q160 132 200 142" stroke="#7fb3d5" stroke-width="2" fill="none"/>
    <text x="16" y="30" fill="#e5e5e5" font-family="sans-serif" font-size="13" font-weight="600">MITE Gate Pothole</text>
  `,
  'streetlight-out.svg': `
    <rect width="320" height="200" fill="#090d16"/>
    <rect x="0" y="155" width="320" height="45" fill="#18181b"/>
    <line x1="95" y1="30" x2="95" y2="160" stroke="#52525b" stroke-width="6"/>
    <line x1="95" y1="35" x2="145" y2="35" stroke="#52525b" stroke-width="4"/>
    <rect x="135" y="37" width="20" height="8" rx="2" fill="#27272a"/>
    <line x1="225" y1="45" x2="225" y2="160" stroke="#3f3f46" stroke-width="5"/>
    <line x1="225" y1="48" x2="265" y2="48" stroke="#3f3f46" stroke-width="3"/>
    <line x1="130" y1="25" x2="160" y2="55" stroke="#ef4444" stroke-width="2.5"/>
    <line x1="160" y1="25" x2="130" y2="55" stroke="#ef4444" stroke-width="2.5"/>
    <text x="16" y="26" fill="#d4d4d8" font-family="sans-serif" font-size="13" font-weight="600">Streetlights Out (Dark)</text>
  `,
  'garbage-school.svg': `
    <rect width="320" height="200" fill="#e5e7eb"/>
    <rect x="0" y="150" width="320" height="50" fill="#9ca3af"/>
    <rect x="115" y="75" width="90" height="85" rx="4" fill="#374151"/>
    <rect x="108" y="65" width="104" height="12" fill="#1f2937" transform="rotate(-10 160 70)"/>
    <circle cx="135" cy="60" r="18" fill="#4b5563"/>
    <circle cx="168" cy="54" r="22" fill="#111827"/>
    <circle cx="195" cy="64" r="16" fill="#6b7280"/>
    <circle cx="90" cy="162" r="14" fill="#1f2937"/>
    <circle cx="225" cy="166" r="16" fill="#374151"/>
    <text x="16" y="28" fill="#111827" font-family="sans-serif" font-size="13" font-weight="700">Overflowing Bin (School)</text>
  `,
  'drain-blocked.svg': `
    <rect width="320" height="200" fill="#cbd5e1"/>
    <rect x="0" y="120" width="320" height="80" fill="#475569"/>
    <ellipse cx="160" cy="155" rx="120" ry="30" fill="#2563eb" opacity="0.45"/>
    <rect x="115" y="135" width="90" height="32" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
    <line x1="130" y1="135" x2="130" y2="167" stroke="#64748b" stroke-width="3"/>
    <line x1="150" y1="135" x2="150" y2="167" stroke="#64748b" stroke-width="3"/>
    <line x1="170" y1="135" x2="170" y2="167" stroke="#64748b" stroke-width="3"/>
    <line x1="190" y1="135" x2="190" y2="167" stroke="#64748b" stroke-width="3"/>
    <text x="16" y="28" fill="#0f172a" font-family="sans-serif" font-size="13" font-weight="700">Blocked Storm Drain</text>
  `,
  'open-drain.svg': `
    <rect width="320" height="200" fill="#d6d3d1"/>
    <rect x="20" y="95" width="85" height="60" fill="#a8a29e" stroke="#57534e" stroke-width="2"/>
    <rect x="112" y="95" width="96" height="60" fill="#1c1917" stroke="#dc2626" stroke-width="3" stroke-dasharray="6 4"/>
    <rect x="215" y="95" width="85" height="60" fill="#a8a29e" stroke="#57534e" stroke-width="2"/>
    <text x="128" y="130" fill="#fca5a5" font-family="monospace" font-size="12" font-weight="700">OPEN PIT</text>
    <text x="16" y="28" fill="#1c1917" font-family="sans-serif" font-size="13" font-weight="700">Missing Footpath Slab</text>
  `,
  'water-leak.svg': `
    <rect width="320" height="200" fill="#e2e8f0"/>
    <rect x="0" y="140" width="320" height="60" fill="#64748b"/>
    <rect x="140" y="110" width="40" height="35" fill="#334155"/>
    <path d="M160 110 Q180 85 195 145" stroke="#0284c7" stroke-width="5" fill="none"/>
    <path d="M160 110 Q140 90 125 145" stroke="#38bdf8" stroke-width="4" fill="none"/>
    <ellipse cx="160" cy="158" rx="75" ry="16" fill="#0ea5e9" opacity="0.55"/>
    <text x="16" y="28" fill="#0f172a" font-family="sans-serif" font-size="13" font-weight="700">Water Valve Leak</text>
  `,
  'faded-crossing.svg': `
    <rect width="320" height="200" fill="#3f3f46"/>
    <rect x="35" y="100" width="36" height="70" fill="#e4e4e7" opacity="0.25"/>
    <rect x="92" y="100" width="36" height="70" fill="#e4e4e7" opacity="0.18"/>
    <rect x="149" y="100" width="36" height="70" fill="#e4e4e7" opacity="0.22"/>
    <rect x="206" y="100" width="36" height="70" fill="#e4e4e7" opacity="0.15"/>
    <rect x="263" y="100" width="36" height="70" fill="#e4e4e7" opacity="0.20"/>
    <text x="16" y="28" fill="#f4f4f5" font-family="sans-serif" font-size="13" font-weight="600">Faded Zebra Crossing</text>
  `,
  'tree-branch.svg': `
    <rect width="320" height="200" fill="#d1fae5"/>
    <rect x="0" y="140" width="320" height="60" fill="#52525b"/>
    <path d="M60 155 Q150 130 250 150" stroke="#78350f" stroke-width="10" stroke-linecap="round" fill="none"/>
    <circle cx="190" cy="128" r="24" fill="#15803d"/>
    <circle cx="225" cy="136" r="20" fill="#166534"/>
    <circle cx="155" cy="136" r="18" fill="#22c55e"/>
    <text x="16" y="28" fill="#064e3b" font-family="sans-serif" font-size="13" font-weight="700">Cleared Tree Branch</text>
  `,
};

for (const [file, body] of Object.entries(scenes)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">${body}</svg>`;
  fs.writeFileSync(path.join(demoDir, file), svg, 'utf8');
}

const seeded = await resetToSeedReports();
console.log(`Generated ${Object.keys(scenes).length} distinct SVGs and seeded ${seeded.length} CivicLens demo reports.`);
