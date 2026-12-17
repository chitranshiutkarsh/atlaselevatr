'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Answer } from '@/components/AskAtlas';
import { loadResume, resumeToText } from '@/lib/resume';

const KEY = 'atlas-chat-v1';
const STARTERS = ['Product roles in Bengaluru', 'Remote internships at AI labs', 'Chief of Staff roles in Gurugram', 'Roles that fit my resume'];

// Floating "Ask Atlas" chat at the bottom right of every page. Same agent as /ask;
// the conversation is kept for this browser tab so it survives page changes.
export default function ChatWidget() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  const box = useRef(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (saved?.thread) setThread(saved.thread);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ thread: thread.slice(-12) }));
    } catch {}
  }, [thread]);
  useEffect(() => {
    if (open) {
      end.current?.scrollIntoView({ block: 'end' });
      box.current?.focus();
    }
  }, [open, thread, busy]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (path?.startsWith('/ask') || path?.startsWith('/admin')) return null;

  async function ask(text) {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    const next = [...thread, { role: 'user', content: q }];
    setThread(next);
    setInput('');
    setBusy(true);
    setError('');
    try {
      const wantsResume = /resume|cv|fit me|for me/i.test(q);
      const r = wantsResume ? loadResume() : null;
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: next.map((m) => ({ role: m.role, content: m.content })),
          resume: r ? resumeToText(r) : '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
      // Keep at most 4 roles/problems/startups each in the small window.
      const slim = { ...data, roles: data.roles?.slice(0, 4), problems: data.problems?.slice(0, 3), startups: data.startups?.slice(0, 3) };
      setThread([...next, { role: 'assistant', content: data.answer, result: slim, more: (data.roles?.length || 0) > 4 }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const lastQ = [...thread].reverse().find((m) => m.role === 'user')?.content || '';

  return (
    <div className="print:hidden">
      {open && (
        <div
          role="dialog"
          aria-label="Ask Atlas"
          className="fixed inset-x-2 bottom-20 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[400px]"
        >
          <div className="flex items-center justify-between border-b border-ink/10 bg-ink px-4 py-3 text-paper">
            <div>
              <p className="text-sm font-semibold">Ask Atlas</p>
              <p className="text-[11px] opacity-70">Jobs, problems and startups, in plain words</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              {thread.length > 0 && (
                <button onClick={() => { setThread([]); setError(''); }} className="opacity-70 hover:opacity-100">New chat</button>
              )}
              <button onClick={() => setOpen(false)} aria-label="Close" className="text-lg leading-none opacity-80 hover:opacity-100">×</button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {thread.length === 0 && (
              <div>
                <p className="text-sm text-ink2">Hi! Ask me for roles, startups or problems to work on. For example:</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => ask(s)} className="chip text-xs">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {thread.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl bg-ink px-3 py-2 text-sm text-paper">{m.content}</p>
                </div>
              ) : (
                <div key={i} className="text-sm">
                  <Answer a={m.result} compact />
                  {m.more && (
                    <Link href={`/ask?q=${encodeURIComponent(thread[i - 1]?.content || lastQ)}`} className="mt-2 inline-block text-xs font-semibold text-signal hover:underline">
                      See all results →
                    </Link>
                  )}
                </div>
              )
            )}
            {busy && <p className="text-sm text-ink2">Looking…</p>}
            {error && <p className="text-sm text-signal">{error}</p>}
            <div ref={end} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="flex gap-2 border-t border-ink/10 bg-white p-3">
            <input
              ref={box}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Fintech PM roles in Mumbai"
              maxLength={500}
              className="input flex-1 text-sm"
            />
            <button type="submit" disabled={busy || !input.trim()} className="btn-primary px-4 text-sm">Ask</button>
          </form>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close Ask Atlas' : 'Open Ask Atlas'}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-signal px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:scale-105 hover:bg-signal/90"
      >
        {open ? (
          <span className="text-lg leading-none">×</span>
        ) : (
          <>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span className="hidden sm:inline">Ask Atlas</span>
          </>
        )}
      </button>
    </div>
  );
}
