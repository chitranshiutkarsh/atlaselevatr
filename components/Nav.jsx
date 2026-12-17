'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SITE } from '@/lib/constants';

// The menu follows how Atlas works: pick a problem → the startups working on
// it → their open jobs. Invite and About live in the footer and in My Atlas.
const LINKS = [
  { href: '/', label: 'Atlas' },
  { href: '/problems', label: 'Problems' },
  { href: '/startups', label: 'Startups' },
  { href: '/jobs', label: 'Jobs' },
  { href: '/ask', label: 'Ask AI' },
  { href: '/resume', label: 'Resume' },
  { href: '/plans', label: 'Plans' },
  { href: '/studio', label: 'My story' },
];

export default function Nav({ signedIn = false, signInOn = true, plansOn = true }) {
  const path = usePathname();
  const links = LINKS.filter((l) => plansOn || l.href !== '/plans');
  const showAccount = signedIn || signInOn;
  const [open, setOpen] = useState(false);
  const isOn = (href) => (href === '/' ? path === '/' : path.startsWith(href));

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper/85 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex flex-col leading-none" onClick={() => setOpen(false)}>
          <span className="font-display text-2xl font-semibold tracking-tight">Atlas</span>
          <span className="mt-0.5 text-[11px] text-ink2">by {SITE.parent}</span>
        </Link>

        <div className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                isOn(l.href) ? 'bg-ink text-paper' : 'text-ink2 hover:text-ink'
              }`}
            >
              {l.label}
            </Link>
          ))}
          {showAccount && (
          <Link
            href={signedIn ? '/me' : '/signin'}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              isOn('/me') || isOn('/signin') ? 'bg-ink text-paper' : 'text-ink2 hover:text-ink'
            }`}
          >
            {signedIn ? 'My Atlas' : 'Sign in'}
          </Link>
          )}
          <Link href="/submit" className="btn-primary ml-2">
            + Add a problem
          </Link>
        </div>

        <button
          className="rounded-lg border border-ink/15 px-3 py-2 text-sm lg:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Menu"
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </nav>

      {open && (
        <div className="border-t border-ink/10 bg-paper px-4 pb-4 lg:hidden">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`block border-b border-ink/5 py-3 text-base ${isOn(l.href) ? 'font-semibold' : 'text-ink2'}`}
            >
              {l.label}
            </Link>
          ))}
          {showAccount && (
          <Link
            href={signedIn ? '/me' : '/signin'}
            onClick={() => setOpen(false)}
            className={`block border-b border-ink/5 py-3 text-base ${isOn('/me') || isOn('/signin') ? 'font-semibold' : 'text-ink2'}`}
          >
            {signedIn ? 'My Atlas' : 'Sign in'}
          </Link>
          )}
          <Link href="/submit" onClick={() => setOpen(false)} className="btn-primary mt-4 w-full">
            + Add a problem
          </Link>
        </div>
      )}
    </header>
  );
}
