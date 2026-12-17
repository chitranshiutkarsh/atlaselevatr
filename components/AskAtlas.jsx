'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { resumeToText, loadResume } from '@/lib/resume';

const EXAMPLES = [
  'Product roles in Bengaluru posted this week',
  'Internships at AI labs, remote',
  'Chief of Staff roles in Gurugram',
  'Fintech problems worth building in India',
  'Startups hiring in Hyderabad',
  'Roles that fit my resume',
];

function ago(iso) {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? 'today' : d < 30 ? `${d}d ago` : `${Math.floor(d / 30)}mo ago`;
}

// One answer: the agent's words, then the roles, problems and startups it found.
export function Answer({ a, compact = false }) {
  return (
    <div className="space-y-3">
      <p className="whitespace-pre-line text-[15px] leading-relaxed">{a.answer}</p>
      {a.roles?.length > 0 && (
        <ul className={`grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
          {a.roles.map((r) => (
            <li key={`r${r.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" title={r.title}>{r.title}</p>
                <p className="truncate text-xs text-ink2">{[r.company, r.location, ago(r.posted_at)].filter(Boolean).join(' · ')}</p>
              </div>
              <a href={r.apply} target="_blank" rel="noopener noreferrer nofollow"
                className="shrink-0 rounded-full bg-signal px-3 py-1 text-xs font-semibold text-white hover:bg-signal/90">Apply ↗</a>
            </li>
          ))}
        </ul>
      )}
      {a.problems?.length > 0 && (
        <ul className={`grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
          {a.problems.map((p) => (
            <li key={`p${p.id}`}>
              <Link href={p.url} className="block rounded-xl border border-ink/10 bg-white p-3 hover:border-signal/50">
                <p className="text-sm font-semibold">{p.title}</p>
                <p className="text-xs text-ink2">{[p.industry, p.country, `▲ ${p.votes}`].filter(Boolean).join(' · ')}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {a.startups?.length > 0 && (
        <ul className={`grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
          {a.startups.map((s) => (
            <li key={`s${s.id}`} className="rounded-xl border border-ink/10 bg-white p-3">
              <p className="text-sm font-semibold">{s.name}</p>
              <p className="line-clamp-2 text-xs text-ink2">{s.problem}</p>
              <p className="mt-1 text-xs text-ink2">
                {[s.city, s.industry].filter(Boolean).join(' · ')}
                {s.open_roles > 0 && (
                  <Link href={s.roles} className="ml-1 font-semibold text-moss hover:underline">· {s.open_roles} open roles →</Link>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AskAtlas({ aiOn, initial = '' }) {
  const [thread, setThread] = useState([]); // { role, content, result? }
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasResume, setHasResume] = useState(false);
  const [useResume, setUseResume] = useState(false);
  const end = useRef(null);

  useEffect(() => {
    const r = loadResume();
    const has = Boolean(r && resumeToText(r).trim().length > 40);
    if (has) {
      setHasResume(true);
      setUseResume(true);
    }
    // Opened with a question (?q=...): ask it straight away.
    if (initial) ask(initial, has);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [thread, busy]);

  async function ask(text, withResume = useResume) {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    const next = [...thread, { role: 'user', content: q }];
    setThread(next);
    setInput('');
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: next.map((m) => ({ role: m.role, content: m.content })),
          resume: withResume ? resumeToText(loadResume()) : '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
      setThread([...next, { role: 'assistant', content: data.answer, result: data }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-4 sm:p-6">
      {thread.length === 0 && (
        <div>
          <p className="text-sm text-ink2">Try one of these, or ask in your own words:</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((e) => (
              <button key={e} onClick={() => ask(e)} className="chip">{e}</button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-5">
        {thread.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl bg-ink px-4 py-2 text-sm text-paper">{m.content}</p>
            </div>
          ) : (
            <div key={i}>
              <Answer a={m.result} />
            </div>
          )
        )}
        {busy && <p className="animate-pulse text-sm text-ink2">Searching Atlas…</p>}
        <div ref={end} />
      </div>

      {error && <p className="mt-3 text-sm text-signal">{error}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
        className="mt-5 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. Remote data roles at AI labs"
          aria-label="Ask Atlas"
          className="input flex-1"
          maxLength={500}
        />
        <button className="btn-primary" disabled={busy || !input.trim()}>Ask</button>
      </form>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink2">
        {hasResume ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={useResume} onChange={(e) => setUseResume(e.target.checked)} />
            Use my resume to personalise answers
          </label>
        ) : (
          <span>
            <Link href="/resume" className="font-semibold text-signal hover:underline">Build your resume</Link> and Ask Atlas will match roles to it.
          </span>
        )}
        <span>{aiOn ? 'Answers by Claude, using Atlas data' : 'Smart search mode · AI answers switch on soon'}</span>
      </div>
    </div>
  );
}
