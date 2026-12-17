import { db } from '@/lib/db';
import { askAtlas } from '@/lib/agent';
import { ipHash, jsonError } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const PER_HOUR = 30;

// Ask Atlas: { messages: [{role, content}], resume?: string } → { answer, roles, problems, startups }
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim())
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 2000) }));
  if (!history.length || history.at(-1).role !== 'user') return jsonError('Ask a question.');
  const resume = typeof body.resume === 'string' ? body.resume.slice(0, 8000) : '';

  const sql = await db();
  const ip = ipHash();
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM ask_log WHERE ip_hash = ${ip} AND created_at > now() - interval '1 hour'`;
  if (n >= PER_HOUR) return jsonError('You have asked a lot this hour. Please try again in a little while.', 429);

  try {
    const out = await askAtlas({ history, resume });
    await sql`INSERT INTO ask_log (ip_hash, mode) VALUES (${ip}, ${out.mode})`;
    return Response.json(out);
  } catch (err) {
    console.error(err);
    return jsonError('Ask Atlas could not answer just now. Please try again.', 500);
  }
}
