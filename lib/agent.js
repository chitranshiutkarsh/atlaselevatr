import { listRoles } from './roles';
import { listCompanies, listProblems } from './queries';
import { INDUSTRIES } from './constants';
import { CONTINENT_OF } from './geo';
import { INDIA_CITIES, indiaCityLoose as indiaCity } from './india-cities';

// "Ask Atlas": an agent that answers in plain words and searches Atlas's own
// roles, problems and startups. With ANTHROPIC_API_KEY set it uses Claude with
// tools; without it, a rule-based reader turns the question into filters.

export const AI_MODEL = process.env.ATLAS_AI_MODEL || 'claude-haiku-4-5-20251001';
export const aiOn = () => Boolean(process.env.ANTHROPIC_API_KEY);

const KIND_WORDS = [
  ['engineering', /\b(engineer|engineering|developer|sde|backend|frontend|full ?stack|devops|sre|software|mobile|android|ios)\b/i],
  ['product', /\b(product|pm|product owner|apm)\b(?! ?(design|designer|marketing|engineer|analyst))/i],
  ['design', /\b(designer|design|ux|ui)\b/i],
  ['data', /\b(data|machine learning|\bml\b|ai engineer|analytics|analyst|scientist)\b/i],
  ['sales', /\b(sales|business development|\bbd\b|account executive|partnerships?)\b/i],
  ['marketing', /\b(marketing|growth|brand|content|seo)\b/i],
  ['operations', /\b(operations|ops|strategy|chief of staff|bizops|program manager|founder'?s office)\b/i],
  ['customer', /\b(customer|support|success)\b/i],
  ['finance', /\b(finance|accounting|legal|counsel|compliance)\b/i],
  ['people', /\b(hr|people|recruit(er|ing)?|talent)\b/i],
];
const TITLE_PHRASES = /\b(chief of staff|founder'?s office|entrepreneur in residence|\beir\b|program manager|product manager|growth manager|business head)\b/i;
const COUNTRY_WORDS = [
  [/\b(india|indian)\b/i, 'India'],
  [/\b(usa|us|united states|america)\b/i, 'United States of America'],
  [/\b(uk|united kingdom|britain|london)\b/i, 'United Kingdom'],
  [/\bsingapore\b/i, 'Singapore'],
  [/\bcanada\b/i, 'Canada'],
  [/\bgermany\b/i, 'Germany'],
  [/\b(uae|dubai)\b/i, 'United Arab Emirates'],
];
const INDUSTRY_WORDS = [
  [/\b(fintech|payments?|banking|lending|wealth)\b/i, 'Fintech'],
  [/\b(health|healthcare|medical|pharma)\b/i, 'Health'],
  [/\b(edtech|education|learning)\b/i, 'Education'],
  [/\b(climate|energy|solar|ev)\b/i, 'Climate & Energy'],
  [/\b(mobility|transport)\b/i, 'Mobility'],
  [/\b(logistics|supply chain)\b/i, 'Logistics'],
  [/\b(commerce|retail|d2c|ecommerce)\b/i, 'Commerce'],
  [/\b(agri|agriculture|food)\b/i, 'Food & Agri'],
  [/\b(saas|b2b)\b/i, 'SaaS & B2B'],
];
const TOP_WORDS = /\b(big tech|faang|maang|ai labs?|anthropic|openai|xai|databricks|stripe|google|meta|apple|amazon|microsoft|netflix|nvidia)\b/i;
const COMPANY_WORDS = /\b(anthropic|openai|xai|databricks|stripe|figma|notion|cohere|perplexity|swiggy|freshworks|celonis|airwallex|coinbase|airbnb|palantir|spotify)\b/i;

// Plain-words question → role filters (used without AI, and to read a resume).
export function readQuestion(text) {
  const t = String(text || '');
  const f = {};
  const city = indiaCity(t);
  if (city) {
    f.city = city;
    f.country = 'India';
  }
  if (!f.country) for (const [re, c] of COUNTRY_WORDS) if (re.test(t)) { f.country = c; break; }
  if (/\bremote\b/i.test(t)) f.remote = true;
  if (/\b(intern|internship|fresher|graduate|entry[- ]level|junior|campus|first job)\b/i.test(t)) f.level = 'fresher';
  if (/\b(this week|past week|last week)\b/i.test(t)) f.days = 7;
  else if (/\b(today|latest|newest|new roles?|just posted)\b/i.test(t)) f.days = 4;
  if (TOP_WORDS.test(t)) f.top = true;
  const company = t.match(COMPANY_WORDS);
  const title = t.match(TITLE_PHRASES);
  if (company) f.q = company[1];
  else if (title) f.q = title[1];
  if (!title || title[1].toLowerCase() === 'product manager') {
    for (const [kind, re] of KIND_WORDS) if (re.test(t)) { f.kind = kind; break; }
  }
  for (const [re, ind] of INDUSTRY_WORDS) if (re.test(t)) { f.industry = ind; break; }
  return f;
}

function describe(f) {
  const bits = [];
  if (f.level === 'fresher') bits.push('entry-level');
  if (f.kind) bits.push(f.kind);
  if (f.q) bits.push(`"${f.q}"`);
  bits.push('roles');
  if (f.industry) bits.push(`in ${f.industry}`);
  if (f.top) bits.push('at AI labs and big tech');
  if (f.city) bits.push(`in ${f.city}`);
  else if (f.country) bits.push(`in ${f.country === 'United States of America' ? 'the US' : f.country}`);
  if (f.remote) bits.push('(remote)');
  if (f.days) bits.push(`posted in the last ${f.days} days`);
  return bits.join(' ');
}

// ---------- Tools the agent can use ----------

const clampN = (n, d, max) => Math.min(Math.max(parseInt(n, 10) || d, 1), max);

async function toolSearchRoles(a = {}) {
  const country = a.country && CONTINENT_OF[a.country] ? a.country : null;
  const city = a.city ? (INDIA_CITIES[a.city] ? a.city : indiaCity(a.city)) : null;
  const { roles, total } = await listRoles({
    q: a.query || null,
    kind: a.kind || null,
    country: city ? null : country,
    city,
    remote: Boolean(a.remote),
    level: a.fresher ? 'fresher' : null,
    days: a.posted_within_days || null,
    top: Boolean(a.ai_labs_big_tech),
    industry: INDUSTRIES.includes(a.industry) ? a.industry : null,
    limit: clampN(a.limit, 8, 12),
  });
  return {
    total,
    roles: roles.map((r) => ({
      id: r.id, title: r.title, company: r.company, location: r.remote ? 'Remote' : r.location, kind: r.kind,
      posted_at: r.posted_at, problem: r.problem || null, apply: `/go/role/${r.id}`,
    })),
  };
}

async function toolSearchProblems(a = {}) {
  const rows = await listProblems({
    q: a.query || null,
    industry: INDUSTRIES.includes(a.industry) ? a.industry : null,
    country: a.country && CONTINENT_OF[a.country] ? a.country : null,
    limit: clampN(a.limit, 6, 10),
  });
  return { problems: rows.map((p) => ({ id: p.id, title: p.title, industry: p.industry, country: p.country, votes: p.votes, url: `/problems/${p.id}` })) };
}

async function toolSearchStartups(a = {}) {
  const data = await listCompanies({
    q: a.query || null,
    country: a.country && CONTINENT_OF[a.country] ? a.country : null,
    city: a.city || null,
    industry: INDUSTRIES.includes(a.industry) ? a.industry : null,
    hiring: Boolean(a.hiring_only),
    limit: clampN(a.limit, 6, 10),
  });
  return {
    total: data.total,
    startups: (data.companies || []).map((c) => ({
      id: c.id, name: c.name, city: c.city, country: c.country, industry: c.industry, problem: c.problem,
      open_roles: c.open_roles || 0, roles: c.open_roles ? `/jobs?company=${c.id}` : null,
    })),
  };
}

const TOOLS = [
  {
    name: 'search_roles',
    description: 'Search open jobs on Atlas, taken from companies\' own job boards. Returns roles with an apply link.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to match in the job title, team or company name, e.g. "chief of staff" or "OpenAI".' },
        kind: { type: 'string', enum: ['engineering', 'product', 'design', 'data', 'sales', 'marketing', 'operations', 'customer', 'finance', 'people', 'other'] },
        country: { type: 'string', description: 'Country name, e.g. "India", "United States of America", "United Kingdom".' },
        city: { type: 'string', description: 'Indian city, e.g. "Bengaluru", "Gurugram", "Mumbai".' },
        remote: { type: 'boolean' },
        fresher: { type: 'boolean', description: 'Only internships, graduate and junior roles.' },
        posted_within_days: { type: 'integer', enum: [4, 7, 30] },
        ai_labs_big_tech: { type: 'boolean', description: 'Only AI labs and big tech (Anthropic, OpenAI, Databricks, Stripe and others).' },
        industry: { type: 'string', enum: INDUSTRIES },
        limit: { type: 'integer', description: 'At most 12.' },
      },
    },
  },
  {
    name: 'search_problems',
    description: 'Search problems people face, raised and voted on by Atlas users. Good for founders looking for something to build.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        industry: { type: 'string', enum: INDUSTRIES },
        country: { type: 'string' },
        limit: { type: 'integer' },
      },
    },
  },
  {
    name: 'search_startups',
    description: 'Search the 9,700+ startups on the Atlas map by name, sector, country or Indian city; can return only those hiring now.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        country: { type: 'string' },
        city: { type: 'string' },
        industry: { type: 'string', enum: INDUSTRIES },
        hiring_only: { type: 'boolean' },
        limit: { type: 'integer' },
      },
    },
  },
];

const RUN = { search_roles: toolSearchRoles, search_problems: toolSearchProblems, search_startups: toolSearchStartups };

const SYSTEM = `You are Ask Atlas, the assistant on atlaselevatr.in. Atlas maps the problems people face, the 9,700+ startups solving them, and open roles taken live from companies' own job boards (including AI labs and big tech).
Help people find work on problems they care about, find problems worth building, and find startups. Always search with the tools before you answer; never invent roles, companies or numbers.
Answer in at most 4 short sentences of plain words. The roles, problems and startups you found are shown to the person as cards below your answer, so do not list them all again: point out the best one or two and why.
If a search finds nothing, loosen it once (drop the city, then the kind) and say what you changed. If the person shares a resume, use it to pick role kinds, seniority and places, and say what you matched on.`;

// ---------- The agent loop ----------

async function claude(messages) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: 900, system: SYSTEM, tools: TOOLS, messages }),
  });
  if (!res.ok) throw new Error(`AI request failed (${res.status})`);
  return res.json();
}

function collect(found, name, out) {
  if (name === 'search_roles') for (const r of out.roles || []) found.roles.set(r.id, r);
  if (name === 'search_problems') for (const p of out.problems || []) found.problems.set(p.id, p);
  if (name === 'search_startups') for (const s of out.startups || []) found.startups.set(s.id, s);
}

// history: [{ role: 'user' | 'assistant', content: string }]; resume: optional plain text.
export async function askAtlas({ history, resume = '' }) {
  const found = { roles: new Map(), problems: new Map(), startups: new Map() };
  const last = history.filter((m) => m.role === 'user').at(-1)?.content || '';
  const done = (answer, mode) => ({
    answer,
    mode,
    roles: [...found.roles.values()].slice(0, 12),
    problems: [...found.problems.values()].slice(0, 8),
    startups: [...found.startups.values()].slice(0, 8),
  });

  if (!aiOn()) {
    // No AI key yet: read the question (and resume) into filters and search.
    const f = { ...readQuestion(resume ? `${resume}\n${last}` : last), ...readQuestion(last) };
    const wantsProblems = /\b(problem|idea|build|startup idea|founder)\b/i.test(last) && !/\b(job|role|hiring|work at)\b/i.test(last);
    if (wantsProblems) {
      const out = await toolSearchProblems({ query: f.q || null, industry: f.industry, country: f.country });
      collect(found, 'search_problems', out);
      return done(`Here are the most-voted problems${f.industry ? ` in ${f.industry}` : ''}${f.country ? ` in ${f.country}` : ''}. Open one to see who faces it and who is building.`, 'rules');
    }
    let out = await toolSearchRoles({ ...f, query: f.q, fresher: f.level === 'fresher', posted_within_days: f.days, ai_labs_big_tech: f.top });
    let note = '';
    if (out.total === 0 && f.city) {
      out = await toolSearchRoles({ ...f, city: null, country: 'India', query: f.q, fresher: f.level === 'fresher', posted_within_days: f.days, ai_labs_big_tech: f.top });
      note = ` Nothing in ${f.city} yet, so these are across India.`;
    }
    collect(found, 'search_roles', out);
    const n = out.total;
    return done(
      n ? `Found ${n.toLocaleString('en-IN')} ${describe(f)}.${note} Each is checked against the company's own job board before you apply.` : `No ${describe(f)} right now. Try fewer filters, or ask about another city or role.`,
      'rules'
    );
  }

  const messages = history.slice(-10).map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) }));
  if (resume) {
    messages[messages.length - 1] = {
      role: 'user',
      content: `My resume:\n${resume.slice(0, 6000)}\n\nMy question: ${messages.at(-1).content}`,
    };
  }
  for (let step = 0; step < 5; step++) {
    const reply = await claude(messages);
    const uses = (reply.content || []).filter((b) => b.type === 'tool_use');
    if (reply.stop_reason !== 'tool_use' || uses.length === 0) {
      const text = (reply.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      return done(text || 'Here is what I found.', 'ai');
    }
    messages.push({ role: 'assistant', content: reply.content });
    const results = [];
    for (const u of uses) {
      let out;
      try {
        out = RUN[u.name] ? await RUN[u.name](u.input || {}) : { error: 'Unknown tool' };
      } catch {
        out = { error: 'Search failed' };
      }
      collect(found, u.name, out);
      results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out).slice(0, 12000) });
    }
    messages.push({ role: 'user', content: results });
  }
  return done('Here is what I found so far.', 'ai');
}
