import { NextResponse } from 'next/server';
import { db } from './db';
import { getUserId } from './auth';
import { applyNeedsAccount } from './plus';
import { checkRoleLive } from './careers';

// Apply links go through Atlas: a free account opens them (like the map's
// "sign in to apply"), then we send the person on to the company's own page.
export async function goTo(request, kind, rawId) {
  const id = parseInt(rawId, 10);
  const home = new URL(kind === 'role' ? '/jobs' : '/jobs', request.url);
  if (!id) return NextResponse.redirect(home);
  if (applyNeedsAccount() && !getUserId()) {
    const next = `/go/${kind}/${id}`;
    return NextResponse.redirect(new URL(`/signin?next=${encodeURIComponent(next)}&why=apply`, request.url));
  }
  try {
    const sql = await db();
    if (kind === 'role') {
      const [row] = await sql`SELECT url, active, last_seen > now() - interval '30 minutes' AS fresh FROM roles WHERE id = ${id}`;
      if (!row) return NextResponse.redirect(home);
      const closedPage = new URL(`/jobs/closed/${id}`, request.url);
      if (!row.active) return NextResponse.redirect(closedPage);
      // Not checked in the last 30 minutes: ask the source if it is still open (at most ~4s).
      if (!row.fresh) {
        const state = await Promise.race([checkRoleLive(id), new Promise((r) => setTimeout(() => r('unknown'), 4500))]);
        if (state === 'closed') return NextResponse.redirect(closedPage);
      }
      if (/^https?:\/\//.test(row.url)) return NextResponse.redirect(row.url);
    } else {
      const [row] = await sql`SELECT url FROM jobs WHERE id = ${id}`;
      if (row?.url && /^https?:\/\//.test(row.url)) return NextResponse.redirect(row.url);
    }
  } catch (err) {
    console.error(err);
  }
  return NextResponse.redirect(home);
}
