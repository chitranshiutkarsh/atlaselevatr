'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { emptyResume, lines, loadResume, missingKeywords, resumeToText, saveResume } from '@/lib/resume';

const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  body * { visibility: hidden !important; }
  #resume-sheet, #resume-sheet * { visibility: visible !important; }
  #resume-sheet { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; border: 0 !important; padding: 0 !important; }
}`;

const SAMPLE = {
  ...emptyResume(),
  name: 'Your Name',
  headline: 'Product & strategy · ex-founder',
  email: 'you@example.com',
  location: 'Bengaluru, India',
  links: 'linkedin.com/in/you',
  summary: 'Operator who has built products from zero and scaled teams. Looking for roles where I own a business outcome.',
  experience: [
    { role: 'Product Manager', company: 'A Startup', location: 'Bengaluru', start: '2023', end: 'Present', bullets: 'Launched X, growing weekly users 3x in 6 months\nCut onboarding time from 10 to 3 minutes' },
  ],
  education: [{ degree: 'MBA', school: 'Your B-School', start: '2021', end: '2023', notes: '' }],
  skills: 'Product strategy, SQL, user research, go-to-market',
};

function Field({ label, value, onChange, placeholder, area = false, rows = 3 }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-ink2">{label}</span>
      {area ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} className="input mt-1 w-full" />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input mt-1 w-full" />
      )}
    </label>
  );
}

// The printable sheet: two looks, same content.
function Sheet({ r }) {
  const modern = r.template === 'modern';
  const contact = [r.email, r.phone, r.location, r.links].filter(Boolean).join('  ·  ');
  const H = ({ children }) => (
    <h3 className={`mt-4 border-b pb-1 text-[11px] font-bold uppercase tracking-[0.12em] ${modern ? 'border-[#E4572E] text-[#E4572E]' : 'border-black/30 text-black'}`}>{children}</h3>
  );
  const exp = (r.experience || []).filter((e) => e.role || e.company);
  const edu = (r.education || []).filter((e) => e.degree || e.school);
  const proj = (r.projects || []).filter((p) => p.title);
  return (
    <div id="resume-sheet" className={`mx-auto w-full max-w-[794px] bg-white p-8 text-[12.5px] leading-snug text-black shadow-sm ring-1 ring-black/10 ${modern ? 'font-sans' : 'font-serif'}`}>
      <div className={modern ? 'border-l-4 border-[#E4572E] pl-3' : 'text-center'}>
        <h2 className="text-[24px] font-bold leading-tight">{r.name || 'Your name'}</h2>
        {r.headline && <p className="mt-0.5 text-[13px]">{r.headline}</p>}
        {contact && <p className="mt-1 text-[11px] text-black/70">{contact}</p>}
      </div>
      {r.summary && (
        <>
          <H>Summary</H>
          <p className="mt-1.5">{r.summary}</p>
        </>
      )}
      {exp.length > 0 && <H>Experience</H>}
      {exp.map((e, i) => (
        <div key={i} className="mt-2">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-bold">
              {e.role}
              {e.company && <span className="font-normal">{e.role ? ', ' : ''}{e.company}</span>}
            </p>
            <p className="shrink-0 text-[11px] text-black/70">{[e.start, e.end].filter(Boolean).join(' – ')}</p>
          </div>
          {e.location && <p className="text-[11px] text-black/60">{e.location}</p>}
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {lines(e.bullets).map((b, j) => <li key={j}>{b}</li>)}
          </ul>
        </div>
      ))}
      {edu.length > 0 && <H>Education</H>}
      {edu.map((e, i) => (
        <div key={i} className="mt-2 flex items-baseline justify-between gap-3">
          <p>
            <span className="font-bold">{e.degree}</span>
            {e.school && `, ${e.school}`}
            {e.notes && <span className="text-black/70"> · {e.notes}</span>}
          </p>
          <p className="shrink-0 text-[11px] text-black/70">{[e.start, e.end].filter(Boolean).join(' – ')}</p>
        </div>
      ))}
      {r.skills && (
        <>
          <H>Skills</H>
          <p className="mt-1.5">{r.skills}</p>
        </>
      )}
      {proj.length > 0 && <H>Projects</H>}
      {proj.map((p, i) => (
        <p key={i} className="mt-1.5"><span className="font-bold">{p.title}</span>{p.detail && ` — ${p.detail}`}</p>
      ))}
      {r.achievements && (
        <>
          <H>Achievements</H>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">{lines(r.achievements).map((a, i) => <li key={i}>{a}</li>)}</ul>
        </>
      )}
    </div>
  );
}

export default function ResumeBuilder({ aiOn }) {
  const [r, setR] = useState(emptyResume());
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState('');
  const [jd, setJd] = useState('');
  const [tailor, setTailor] = useState(null);
  const [tailoring, setTailoring] = useState(false);
  const [tailorErr, setTailorErr] = useState('');

  useEffect(() => {
    const got = loadResume();
    if (got) setR(got);
    setLoaded(true);
  }, []);
  // Saves in this browser as you type.
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => setSaved(saveResume(r) ? 'Saved in this browser' : 'Could not save in this browser'), 400);
    return () => clearTimeout(t);
  }, [r, loaded]);

  const set = (k) => (v) => setR((x) => ({ ...x, [k]: v }));
  const setItem = (list, i, k) => (v) => setR((x) => ({ ...x, [list]: x[list].map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const add = (list, blank) => setR((x) => ({ ...x, [list]: [...x[list], blank] }));
  const remove = (list, i) => setR((x) => ({ ...x, [list]: x[list].filter((_, j) => j !== i) }));
  const move = (list, i, d) =>
    setR((x) => {
      const a = [...x[list]];
      const k = i + d;
      if (k < 0 || k >= a.length) return x;
      [a[i], a[k]] = [a[k], a[i]];
      return { ...x, [list]: a };
    });

  const text = useMemo(() => resumeToText(r), [r]);
  const missing = useMemo(() => (jd.trim().length > 40 ? missingKeywords(text, jd) : []), [text, jd]);

  async function runTailor() {
    setTailoring(true);
    setTailorErr('');
    setTailor(null);
    try {
      const res = await fetch('/api/resume/tailor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume: text, job: jd }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not tailor right now');
      setTailor(data);
    } catch (err) {
      setTailorErr(err.message);
    } finally {
      setTailoring(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      {/* Editor */}
      <div className="space-y-5">
        <div className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label">Basics</p>
            <div className="flex rounded-full border border-ink/15 bg-white p-0.5 text-sm">
              {['classic', 'modern'].map((t) => (
                <button key={t} onClick={() => set('template')(t)}
                  className={`rounded-full px-3 py-1 font-semibold capitalize ${r.template === t ? 'bg-ink text-paper' : 'text-ink2'}`}>{t}</button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name" value={r.name} onChange={set('name')} placeholder="Utkarsh Chitranshi" />
            <Field label="Headline" value={r.headline} onChange={set('headline')} placeholder="Strategy & product · 1X founder" />
            <Field label="Email" value={r.email} onChange={set('email')} placeholder="you@example.com" />
            <Field label="Phone" value={r.phone} onChange={set('phone')} placeholder="+91 …" />
            <Field label="Location" value={r.location} onChange={set('location')} placeholder="Gurugram, India" />
            <Field label="Links" value={r.links} onChange={set('links')} placeholder="linkedin.com/in/you · yoursite.com" />
          </div>
          <Field label="Summary (2–3 lines)" value={r.summary} onChange={set('summary')} area placeholder="What you do best and the role you want next." />
        </div>

        <div className="card space-y-4 p-5">
          <p className="label">Experience</p>
          {r.experience.map((e, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-ink/10 p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Role" value={e.role} onChange={setItem('experience', i, 'role')} placeholder="CEO" />
                <Field label="Company" value={e.company} onChange={setItem('experience', i, 'company')} placeholder="Savart" />
                <Field label="Start" value={e.start} onChange={setItem('experience', i, 'start')} placeholder="Jan 2026" />
                <Field label="End" value={e.end} onChange={setItem('experience', i, 'end')} placeholder="Present" />
              </div>
              <Field label="Location" value={e.location} onChange={setItem('experience', i, 'location')} placeholder="Hyderabad" />
              <Field label="What you did — one result per line, with a number where you can" value={e.bullets}
                onChange={setItem('experience', i, 'bullets')} area rows={4} placeholder={'Rebuilt lead generation so revenue no longer depended on the founder\'s PR\nLaunched …'} />
              <div className="flex gap-3 text-xs">
                <button onClick={() => move('experience', i, -1)} className="text-ink2 hover:text-ink">↑ Up</button>
                <button onClick={() => move('experience', i, 1)} className="text-ink2 hover:text-ink">↓ Down</button>
                <button onClick={() => remove('experience', i)} className="text-signal hover:underline">Remove</button>
              </div>
            </div>
          ))}
          <button onClick={() => add('experience', { role: '', company: '', location: '', start: '', end: '', bullets: '' })} className="btn-ghost text-sm">+ Add a role</button>
        </div>

        <div className="card space-y-4 p-5">
          <p className="label">Education</p>
          {r.education.map((e, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-ink/10 p-3 sm:grid-cols-2">
              <Field label="Degree" value={e.degree} onChange={setItem('education', i, 'degree')} placeholder="MBA" />
              <Field label="School" value={e.school} onChange={setItem('education', i, 'school')} placeholder="SPJIMR, with INSEAD" />
              <Field label="Start" value={e.start} onChange={setItem('education', i, 'start')} placeholder="2024" />
              <Field label="End" value={e.end} onChange={setItem('education', i, 'end')} placeholder="2025" />
              <div className="sm:col-span-2">
                <Field label="Notes (optional)" value={e.notes} onChange={setItem('education', i, 'notes')} placeholder="Exchange term, honours" />
              </div>
              <button onClick={() => remove('education', i)} className="justify-self-start text-xs text-signal hover:underline">Remove</button>
            </div>
          ))}
          <button onClick={() => add('education', { degree: '', school: '', start: '', end: '', notes: '' })} className="btn-ghost text-sm">+ Add education</button>
        </div>

        <div className="card space-y-3 p-5">
          <p className="label">Skills, projects and achievements</p>
          <Field label="Skills (comma separated)" value={r.skills} onChange={set('skills')} placeholder="Strategy, P&L, SQL, GTM" />
          {r.projects.map((p, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <Field label="Project" value={p.title} onChange={setItem('projects', i, 'title')} placeholder="Atlas" />
              <Field label="One line" value={p.detail} onChange={setItem('projects', i, 'detail')} placeholder="Live map of 9,700+ startups by the problem they solve" />
              <button onClick={() => remove('projects', i)} className="pb-2 text-xs text-signal hover:underline">Remove</button>
            </div>
          ))}
          <button onClick={() => add('projects', { title: '', detail: '' })} className="btn-ghost text-sm">+ Add a project</button>
          <Field label="Achievements — one per line" value={r.achievements} onChange={set('achievements')} area placeholder={'Granted patent: …\nBook chapter, Wiley: …'} />
        </div>

        <div className="card space-y-3 p-5">
          <p className="label">Tailor it to a job</p>
          <Field label="Paste the job description" value={jd} onChange={setJd} area rows={5} placeholder="Paste the full job description here." />
          {missing.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-ink2">Words this job stresses that your resume doesn&apos;t mention:</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {missing.map((m) => <span key={m.word} className="chip">{m.word} <span className="ml-1 opacity-60">×{m.count}</span></span>)}
              </div>
              <p className="mt-2 text-xs text-ink2">Add the ones that are true for you, in your own bullets.</p>
            </div>
          )}
          {aiOn && (
            <button onClick={runTailor} disabled={tailoring || jd.trim().length < 80 || text.length < 80} className="btn-primary text-sm">
              {tailoring ? 'Tailoring…' : 'Suggest a tailored summary and bullets'}
            </button>
          )}
          {tailorErr && <p className="text-sm text-signal">{tailorErr}</p>}
          {tailor && (
            <div className="space-y-2 rounded-xl bg-paper2 p-3 text-sm">
              {tailor.summary && (
                <div>
                  <p className="font-semibold">Suggested summary</p>
                  <p className="mt-1">{tailor.summary}</p>
                  <button onClick={() => set('summary')(tailor.summary)} className="mt-1 text-xs font-semibold text-signal hover:underline">Use this summary</button>
                </div>
              )}
              {tailor.bullets?.length > 0 && (
                <div>
                  <p className="font-semibold">Bullets to consider (only if true)</p>
                  <ul className="mt-1 list-disc pl-5">{tailor.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Preview */}
      <div className="lg:sticky lg:top-20 lg:self-start">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button onClick={() => window.print()} className="btn-primary">Download PDF</button>
          <Link href="/ask?q=Roles%20that%20fit%20my%20resume" className="btn-ghost">Find roles that fit →</Link>
          <button
            onClick={() => {
              if (window.confirm('Clear this resume and start again?')) setR(emptyResume());
            }}
            className="text-xs text-ink2 hover:text-signal"
          >
            Clear
          </button>
          {!r.name && !r.summary && (
            <button onClick={() => setR(SAMPLE)} className="text-xs font-semibold text-signal hover:underline">Fill with an example</button>
          )}
          <span className="ml-auto text-xs text-ink2">{saved}</span>
        </div>
        <div className="overflow-x-auto rounded-xl bg-paper2 p-3">
          <Sheet r={r} />
        </div>
        <p className="mt-2 text-xs text-ink2">
          &quot;Download PDF&quot; opens your browser&apos;s print window: choose &quot;Save as PDF&quot;. Your resume stays in this browser
          unless you ask Atlas to match or tailor it.
        </p>
      </div>
    </div>
  );
}
