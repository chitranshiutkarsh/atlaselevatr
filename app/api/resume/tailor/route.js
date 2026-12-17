import { db } from '@/lib/db';
import { AI_MODEL, aiOn } from '@/lib/agent';
import { ipHash, jsonError } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Suggests a tailored summary and bullets for one job. Never invents facts:
// it only rephrases what is in the resume, and the person chooses what to use.
export async function POST(request) {
  if (!aiOn()) return jsonError('Tailoring switches on once AI is set up on Atlas.', 503);
  const body = await request.json().catch(() => ({}));
  const resume = String(body.resume || '').slice(0, 8000);
  const job = String(body.job || '').slice(0, 8000);
  if (resume.length < 80 || job.length < 80) return jsonError('Add more of your resume and the full job description.');

  const sql = await db();
  const ip = ipHash();
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM ask_log WHERE ip_hash = ${ip} AND created_at > now() - interval '1 hour'`;
  if (n >= 30) return jsonError('You have tailored a lot this hour. Please try again in a little while.', 429);

  const prompt = `Here is a resume and a job description. Write:
1. "summary": a 2–3 sentence resume summary aimed at this job.
2. "bullets": up to 5 resume bullets that reword experience ALREADY in the resume to match the job's language, each starting with a verb and keeping any numbers that are in the resume.
Use only facts from the resume; do not invent employers, numbers, skills or results. Reply with JSON only: {"summary": "...", "bullets": ["..."]}.

RESUME:
${resume}

JOB DESCRIPTION:
${job}`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: AI_MODEL, max_tokens: 900, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) throw new Error(`AI ${res.status}`);
    const data = await res.json();
    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    await sql`INSERT INTO ask_log (ip_hash, mode) VALUES (${ip}, 'tailor')`;
    return Response.json({
      summary: typeof json.summary === 'string' ? json.summary.slice(0, 800) : '',
      bullets: Array.isArray(json.bullets) ? json.bullets.filter((b) => typeof b === 'string').slice(0, 5).map((b) => b.slice(0, 300)) : [],
    });
  } catch (err) {
    console.error(err);
    return jsonError('Could not tailor just now. Please try again.', 500);
  }
}
