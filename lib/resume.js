// Resume builder data: kept in the browser (localStorage), never sent anywhere
// unless the person asks Atlas to match or tailor it. Safe to use on the client.

export const RESUME_KEY = 'atlas-resume-v1';

export function emptyResume() {
  return {
    template: 'classic',
    name: '',
    headline: '',
    email: '',
    phone: '',
    location: '',
    links: '',
    summary: '',
    experience: [{ role: '', company: '', location: '', start: '', end: '', bullets: '' }],
    education: [{ degree: '', school: '', start: '', end: '', notes: '' }],
    skills: '',
    projects: [{ title: '', detail: '' }],
    achievements: '',
  };
}

export function loadResume() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(RESUME_KEY) : null;
    return raw ? { ...emptyResume(), ...JSON.parse(raw) } : null;
  } catch {
    return null;
  }
}

export function saveResume(r) {
  try {
    window.localStorage.setItem(RESUME_KEY, JSON.stringify(r));
    return true;
  } catch {
    return false;
  }
}

export const lines = (s) => String(s || '').split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

// Plain text of the resume, for matching roles and for Ask Atlas.
export function resumeToText(r) {
  if (!r) return '';
  const out = [r.name, r.headline, r.location, r.summary];
  for (const e of r.experience || []) {
    if (!e.role && !e.company) continue;
    out.push(`${e.role} at ${e.company} (${[e.start, e.end].filter(Boolean).join(' – ')})`, ...lines(e.bullets));
  }
  for (const e of r.education || []) if (e.degree || e.school) out.push(`${e.degree}, ${e.school}`);
  if (r.skills) out.push(`Skills: ${r.skills}`);
  for (const p of r.projects || []) if (p.title) out.push(`${p.title}: ${p.detail}`);
  if (r.achievements) out.push(...lines(r.achievements));
  return out.filter(Boolean).join('\n');
}

const STOP = new Set(('a an and the of to in for with on at by from as is are be will you your our we us or this that it its ' +
  'role team work working years year experience ability strong good great plus including across using within about who what ' +
  'job company candidate candidates responsibilities requirements preferred required must have has should can new more other ' +
  'all any such than into well also may etc per their they them need needs looking like want help make day based ' +
  'not but if so do does was were been being an one two three way ways get best very most each both through over').split(' '));

// Words a job description stresses that the resume does not mention (no AI needed).
export function missingKeywords(resumeText, jd, max = 15) {
  const have = new Set((String(resumeText).toLowerCase().match(/[a-z][a-z+#.]{1,}/g) || []).map((w) => w.replace(/\.+$/, '')));
  const counts = new Map();
  for (const raw of String(jd).toLowerCase().match(/[a-z][a-z+#.]{2,}/g) || []) {
    const w = raw.replace(/\.+$/, '');
    if (w.length < 3) continue;
    if (STOP.has(w) || /^\d/.test(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([w]) => !have.has(w))
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([w, n]) => ({ word: w, count: n }));
}
