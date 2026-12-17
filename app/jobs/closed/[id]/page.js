import Link from 'next/link';
import { db } from '@/lib/db';
import RoleCard from '@/components/RoleCard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'This role has closed', robots: { index: false } };

// Where an apply link lands when the company has taken the role down.
export default async function ClosedRolePage({ params }) {
  const id = parseInt(params.id, 10) || 0;
  let role = null;
  let similar = [];
  try {
    const sql = await db();
    [role] = await sql`SELECT r.id, r.title, r.kind, r.company_id, c.name AS company
      FROM roles r JOIN companies c ON c.id = r.company_id WHERE r.id = ${id}`;
    if (role) {
      similar = await sql`SELECT r.id, r.title, r.location, r.remote, r.kind, r.url, c.name AS company, c.id AS company_id,
          coalesce(r.posted_at, r.first_seen) AS posted_at
        FROM roles r JOIN companies c ON c.id = r.company_id
        JOIN careers_boards b ON b.company_id = r.company_id AND b.status = 'verified'
        WHERE r.active AND r.id <> ${id} AND (r.company_id = ${role.company_id} OR r.kind = ${role.kind})
        ORDER BY (r.company_id = ${role.company_id}) DESC, coalesce(r.posted_at, r.first_seen) DESC
        LIMIT 6`;
    }
  } catch (err) {
    console.error(err);
  }
  return (
    <div className="pt-12">
      <p className="label">Role closed</p>
      <h1 className="mt-2 max-w-3xl font-display text-3xl font-semibold leading-tight sm:text-4xl">
        {role ? `${role.company} has closed “${role.title}”` : 'This role has closed'}
      </h1>
      <p className="mt-3 max-w-2xl text-ink2">
        Atlas checks each opening with the company&apos;s own job board before sending you there. This one is no longer listed, so
        we&apos;ve taken it off Atlas.
      </p>
      {similar.length > 0 && (
        <>
          <h2 className="mt-10 font-display text-2xl font-semibold">Open roles like it</h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {similar.map((r) => (
              <RoleCard key={r.id} role={{ ...r, posted_at: r.posted_at ? new Date(r.posted_at).toISOString() : null }} showProblem={false} />
            ))}
          </ul>
        </>
      )}
      <Link href="/jobs?tab=all" className="btn-primary mt-8 inline-flex">See all open roles →</Link>
    </div>
  );
}
