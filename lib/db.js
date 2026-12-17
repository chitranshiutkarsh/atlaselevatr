import { TOP_TECH } from './data/top-tech';
import { neon } from '@neondatabase/serverless';
import { unstable_noStore as noStore } from 'next/cache';
import { SEED_COMPANIES } from './seed';
import { CONTINENT_OF } from './geo';
import INDIA from './data/india-startups.json';
import GLOBAL from './data/global-startups.json';
import { INDIA_UNICORNS, ALIASES, INDIA_EXTRA, GLOBAL_EXTRA } from './data/india-unicorns';
import { SEED_PROBLEMS } from './data/seed-problems';
import { WORK_PROBLEMS, COMPANY_DESCRIPTIONS, NAME_CLASHES, PROBLEM_REWORDS } from './data/seed-problems-v2';

let client;
let ready;
let retryAfter = 0; // when data loading is unfinished, try again after this time

function getClient() {
  if (!client) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) {
      throw new Error('DATABASE_URL is not set. Connect a Neon database in Vercel → Storage.');
    }
    // cache: 'no-store' stops Next.js from caching query results in its data
    // cache (which outlives deployments and served stale counts).
    client = neon(url, { fetchOptions: { cache: 'no-store' } });
  }
  return client;
}

// Returns a ready-to-use SQL tagged template. Tables are created and data is
// loaded on first use, so a fresh database needs no manual setup.
export async function db() {
  // Opt every caller out of Next.js caching so pages always show live data.
  noStore();
  const sql = getClient();
  if (!ready || (retryAfter && Date.now() > retryAfter)) {
    retryAfter = 0;
    ready = migrate(sql)
      .then((complete) => {
        if (!complete) retryAfter = Date.now() + (Number(process.env.DATA_RETRY_MS) || 20000);
      })
      .catch((err) => {
        ready = undefined;
        throw err;
      });
  }
  await ready;
  return sql;
}

const SCHEMA_VERSION = '15';
const CHUNK = 400;
// Max time one request spends loading data; the rest continues on later requests.
const DATA_BUDGET_MS = Number(process.env.DATA_BUDGET_MS) || 15000;

class OutOfTime extends Error {}

function chunks(list, size = CHUNK) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// Runs fn on each chunk, remembering finished chunks so a step cut short by a
// function timeout resumes where it stopped instead of starting over.
async function eachChunk(sql, ctx, list, fn) {
  const parts = chunks(list);
  for (let i = 0; i < parts.length; i++) {
    const mark = `${ctx.key}#${i}`;
    if (ctx.done.has(mark)) continue;
    if (Date.now() > ctx.deadline) throw new OutOfTime();
    await fn(parts[i]);
    await sql`INSERT INTO meta (key, value) VALUES (${mark}, now()::text) ON CONFLICT (key) DO NOTHING`;
  }
}

async function migrate(sql) {
  await sql`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`;
  const meta = await sql`SELECT key, value FROM meta`;
  const done = new Set(meta.map((r) => r.key));
  const schema = meta.find((r) => r.key === 'schema_version');

  if (!schema || schema.value !== SCHEMA_VERSION) {
    await ensureSchema(sql);
    await sql`INSERT INTO meta (key, value) VALUES ('schema_version', ${SCHEMA_VERSION})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  }

  const pending = DATA_STEPS.filter(([key]) => !done.has(key));
  if (pending.length === 0) return true;

  // Only one instance loads data at a time; others serve what is there.
  const lock = await sql`INSERT INTO meta (key, value) VALUES ('data_lock', now()::text)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
      WHERE meta.value::timestamptz < now() - interval '2 minutes'
    RETURNING key`;
  if (lock.length === 0) return false;

  const deadline = Date.now() + DATA_BUDGET_MS;
  try {
    for (const [key, run] of pending) {
      if (Date.now() > deadline) return false;
      try {
        await run(sql, { key, done, deadline });
        await sql`INSERT INTO meta (key, value) VALUES (${key}, now()::text) ON CONFLICT (key) DO NOTHING`;
        await sql`DELETE FROM meta WHERE key = ${`error:${key}`}`;
      } catch (err) {
        if (err instanceof OutOfTime) return false;
        // Record the failure and keep the site up; /status shows it.
        console.error(`data step ${key} failed`, err);
        await sql`INSERT INTO meta (key, value) VALUES (${`error:${key}`}, ${String(err?.message || err).slice(0, 500)})
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`.catch(() => {});
      }
    }
  } finally {
    await sql`DELETE FROM meta WHERE key = 'data_lock'`.catch(() => {});
  }
  return true;
}

async function ensureSchema(sql) {
  await sql`CREATE TABLE IF NOT EXISTS companies (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    country TEXT NOT NULL,
    continent TEXT NOT NULL,
    industry TEXT NOT NULL,
    problem TEXT NOT NULL,
    website TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`ALTER TABLE companies
    ADD COLUMN IF NOT EXISTS city TEXT,
    ADD COLUMN IF NOT EXISTS sector TEXT,
    ADD COLUMN IF NOT EXISTS is_unicorn BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS last_funded INTEGER`;
  await sql`CREATE INDEX IF NOT EXISTS companies_scope_idx ON companies (country, industry)`;
  await sql`CREATE INDEX IF NOT EXISTS companies_continent_idx ON companies (continent, industry)`;
  await sql`CREATE INDEX IF NOT EXISTS companies_unicorn_idx ON companies (is_unicorn) WHERE is_unicorn`;
  await sql`CREATE INDEX IF NOT EXISTS companies_lower_name_idx ON companies (lower(name))`;

  await sql`CREATE TABLE IF NOT EXISTS problems (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    details TEXT,
    industry TEXT NOT NULL,
    solution TEXT,
    country TEXT NOT NULL,
    continent TEXT NOT NULL,
    author TEXT,
    referred_by TEXT,
    visitor_id TEXT,
    ip_hash TEXT,
    votes INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'live',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`ALTER TABLE problems ALTER COLUMN solution DROP NOT NULL`;
  await sql`ALTER TABLE problems ADD COLUMN IF NOT EXISTS source TEXT, ADD COLUMN IF NOT EXISTS source_url TEXT`;
  await sql`ALTER TABLE problems ADD COLUMN IF NOT EXISTS views INTEGER NOT NULL DEFAULT 0`;
  await sql`CREATE INDEX IF NOT EXISTS problems_rank_idx ON problems (status, votes DESC, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS problems_country_idx ON problems (country)`;
  await sql`CREATE INDEX IF NOT EXISTS problems_ip_idx ON problems (ip_hash, created_at)`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS problems_seed_title_idx ON problems (title) WHERE source IS NOT NULL`;

  await sql`CREATE TABLE IF NOT EXISTS votes (
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL,
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (problem_id, visitor_id)
  )`;

  await sql`CREATE TABLE IF NOT EXISTS problem_comments (
    id SERIAL PRIMARY KEY,
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'solution',
    body TEXT NOT NULL,
    author TEXT,
    visitor_id TEXT,
    ip_hash TEXT,
    helpful INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'live',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS comments_problem_idx ON problem_comments (problem_id, status, helpful DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS comments_ip_idx ON problem_comments (ip_hash, created_at)`;
  await sql`CREATE TABLE IF NOT EXISTS comment_votes (
    comment_id INTEGER NOT NULL REFERENCES problem_comments(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (comment_id, visitor_id)
  )`;

  // People who want to build a venture around a problem (leads for the studio).
  await sql`CREATE TABLE IF NOT EXISTS builder_interests (
    id SERIAL PRIMARY KEY,
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    linkedin TEXT,
    city TEXT,
    stage TEXT NOT NULL,
    commitment TEXT NOT NULL,
    needs TEXT,
    pitch TEXT,
    referred_by TEXT,
    visitor_id TEXT,
    ip_hash TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS builder_unique_idx ON builder_interests (problem_id, lower(email))`;
  await sql`CREATE INDEX IF NOT EXISTS builder_status_idx ON builder_interests (status, created_at DESC)`;

  await sql`CREATE TABLE IF NOT EXISTS jobs (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    location TEXT,
    source TEXT NOT NULL,
    url TEXT NOT NULL,
    focus TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;

  await sql`CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    visitor_id TEXT,
    referred_by TEXT,
    ip_hash TEXT,
    visits INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS invites_visitor_idx ON invites (visitor_id) WHERE visitor_id IS NOT NULL`;
  await sql`CREATE INDEX IF NOT EXISTS invites_ref_idx ON invites (referred_by)`;

  await sql`CREATE TABLE IF NOT EXISTS company_submissions (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    country TEXT NOT NULL,
    industry TEXT NOT NULL,
    sector TEXT,
    city TEXT,
    problem TEXT NOT NULL,
    website TEXT,
    founded INTEGER,
    submitter TEXT,
    contact TEXT,
    visitor_id TEXT,
    ip_hash TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;

  // ---- v7: proof, claims, startup engine, sign-in and digest ----

  // "This happens to me": first-hand proof that a problem is real.
  await sql`CREATE TABLE IF NOT EXISTS problem_proofs (
    id SERIAL PRIMARY KEY,
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    story TEXT NOT NULL,
    frequency TEXT NOT NULL,
    pay TEXT NOT NULL,
    who TEXT NOT NULL,
    city TEXT,
    author TEXT,
    user_id INTEGER,
    visitor_id TEXT NOT NULL,
    ip_hash TEXT,
    status TEXT NOT NULL DEFAULT 'live',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS proofs_once_idx ON problem_proofs (problem_id, visitor_id)`;
  await sql`CREATE INDEX IF NOT EXISTS proofs_problem_idx ON problem_proofs (problem_id, status, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS proofs_ip_idx ON problem_proofs (ip_hash, created_at)`;

  // Public claims: builders can show themselves on a problem and post progress.
  await sql`ALTER TABLE builder_interests
    ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS headline TEXT,
    ADD COLUMN IF NOT EXISTS user_id INTEGER`;
  await sql`CREATE TABLE IF NOT EXISTS builder_updates (
    id SERIAL PRIMARY KEY,
    builder_id INTEGER NOT NULL REFERENCES builder_interests(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'live',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS builder_updates_idx ON builder_updates (builder_id, created_at DESC)`;
  await sql`CREATE TABLE IF NOT EXISTS intro_requests (
    id SERIAL PRIMARY KEY,
    builder_id INTEGER NOT NULL REFERENCES builder_interests(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT,
    visitor_id TEXT,
    ip_hash TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS intro_status_idx ON intro_requests (status, created_at DESC)`;

  // Startup engine: full-text index over the directory, links people add by
  // hand, and a cache of how crowded each problem is (for the gap finder).
  await sql`CREATE INDEX IF NOT EXISTS companies_fts_idx ON companies
    USING GIN (to_tsvector('english', name || ' ' || problem || ' ' || coalesce(sector, '')))`;
  await sql`CREATE TABLE IF NOT EXISTS problem_startups (
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    source TEXT NOT NULL DEFAULT 'community',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (problem_id, company_id)
  )`;
  await sql`ALTER TABLE company_submissions ADD COLUMN IF NOT EXISTS problem_id INTEGER`;
  await sql`CREATE TABLE IF NOT EXISTS problem_coverage (
    problem_id INTEGER PRIMARY KEY REFERENCES problems(id) ON DELETE CASCADE,
    world INTEGER NOT NULL DEFAULT 0,
    local INTEGER NOT NULL DEFAULT 0,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;

  // Light sign-in (email magic link) and the weekly digest.
  await sql`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login TIMESTAMPTZ
  )`;
  await sql`CREATE TABLE IF NOT EXISTS login_tokens (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    next_path TEXT,
    digest JSONB,
    ip_hash TEXT,
    used BOOLEAN NOT NULL DEFAULT false,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS login_tokens_ip_idx ON login_tokens (ip_hash, created_at)`;
  await sql`CREATE TABLE IF NOT EXISTS subscriptions (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    country TEXT,
    industries TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    unsubscribe_token TEXT NOT NULL UNIQUE,
    last_sent TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`ALTER TABLE votes ADD COLUMN IF NOT EXISTS user_id INTEGER`;

  // v8: follow a problem by email, jobs linked to problems, problem search.
  await sql`CREATE TABLE IF NOT EXISTS problem_follows (
    id SERIAL PRIMARY KEY,
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT true,
    ip_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS problem_follows_uniq ON problem_follows (problem_id, lower(email))`;
  await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS industry TEXT, ADD COLUMN IF NOT EXISTS problem_id INTEGER`;
  await sql`CREATE INDEX IF NOT EXISTS problems_fts_idx ON problems
    USING GIN (to_tsvector('english', title || ' ' || coalesce(details, '')))`;

  // v9: work on the problems you care about.
  // Engine matches stored per problem, so every role knows which problems its company works on.
  await sql`CREATE TABLE IF NOT EXISTS problem_matches (
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    score REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (problem_id, company_id)
  )`;
  await sql`CREATE INDEX IF NOT EXISTS problem_matches_company_idx ON problem_matches (company_id, score DESC)`;
  // A startup's public careers board (one per startup) and the roles imported from it.
  await sql`CREATE TABLE IF NOT EXISTS careers_boards (
    company_id INTEGER PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
    ats TEXT NOT NULL,
    token TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'review',
    source TEXT NOT NULL DEFAULT 'discovered',
    board_name TEXT,
    evidence TEXT,
    submitter TEXT,
    open_roles INTEGER NOT NULL DEFAULT 0,
    last_synced TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS careers_boards_status_idx ON careers_boards (status, last_synced)`;
  await sql`ALTER TABLE careers_boards ADD COLUMN IF NOT EXISTS ip_hash TEXT, ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`;
  await sql`ALTER TABLE companies ADD COLUMN IF NOT EXISTS careers_checked TIMESTAMPTZ`;
  await sql`CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    ats TEXT NOT NULL,
    external_id TEXT NOT NULL,
    title TEXT NOT NULL,
    team TEXT,
    location TEXT,
    country TEXT,
    remote BOOLEAN NOT NULL DEFAULT false,
    employment TEXT,
    kind TEXT NOT NULL DEFAULT 'other',
    url TEXT NOT NULL,
    posted_at TIMESTAMPTZ,
    active BOOLEAN NOT NULL DEFAULT true,
    first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, ats, external_id)
  )`;
  await sql`CREATE INDEX IF NOT EXISTS roles_active_idx ON roles (active, posted_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS roles_company_idx ON roles (company_id) WHERE active`;
  // "I care about this": the problems someone wants to work on (no sign-in needed).
  await sql`CREATE TABLE IF NOT EXISTS cares (
    problem_id INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL,
    user_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (problem_id, visitor_id)
  )`;
  await sql`CREATE INDEX IF NOT EXISTS cares_visitor_idx ON cares (visitor_id)`;
  await sql`CREATE INDEX IF NOT EXISTS cares_user_idx ON cares (user_id) WHERE user_id IS NOT NULL`;
  await sql`ALTER TABLE problems ADD COLUMN IF NOT EXISTS cares INTEGER NOT NULL DEFAULT 0`;
  // v10: when each problem's startup matches were last stored.
  await sql`ALTER TABLE problem_coverage ADD COLUMN IF NOT EXISTS matched_at TIMESTAMPTZ`;
  // v11: only strong problem→startup links count for jobs (see STRONG_MATCH in engine.js).
  await sql`ALTER TABLE problem_matches ADD COLUMN IF NOT EXISTS strong BOOLEAN NOT NULL DEFAULT false`;
  await sql`UPDATE problem_matches m SET strong = (m.score >= 100 OR m.score >= 10 OR (m.score >= 7 AND c.industry = p.industry))
    FROM companies c, problems p WHERE c.id = m.company_id AND p.id = m.problem_id`;
  await sql`CREATE INDEX IF NOT EXISTS problem_matches_strong_idx ON problem_matches (company_id) WHERE strong`;
  await sql`CREATE OR REPLACE VIEW job_links AS SELECT problem_id, company_id, score FROM problem_matches WHERE strong`;
  // v12: only each problem's best matches count (within 90% of its top score, top 3 score levels).
  await sql`WITH s AS (
      SELECT m.problem_id, m.company_id, m.score,
        (m.score >= 10 OR (m.score >= 7 AND c.industry = p.industry)) AS good,
        max(m.score) FILTER (WHERE m.score < 100) OVER (PARTITION BY m.problem_id) AS top,
        dense_rank() OVER (PARTITION BY m.problem_id, (m.score >= 100) ORDER BY m.score DESC) AS rn
      FROM problem_matches m JOIN companies c ON c.id = m.company_id JOIN problems p ON p.id = m.problem_id
    )
    UPDATE problem_matches m SET strong = (s.score >= 100 OR (s.good AND s.score >= 0.9 * s.top AND s.rn <= 3))
    FROM s WHERE s.problem_id = m.problem_id AND s.company_id = m.company_id`;
  // v13: Atlas+ (paid plan) and requests to join it.
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS plus_until TIMESTAMPTZ`;
  await sql`CREATE TABLE IF NOT EXISTS plus_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    plan TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  // v14: pay by UPI: the UPI reference and amount people send with their request.
  await sql`ALTER TABLE plus_requests ADD COLUMN IF NOT EXISTS upi_ref TEXT, ADD COLUMN IF NOT EXISTS amount INTEGER,
    ADD COLUMN IF NOT EXISTS ip_hash TEXT, ADD COLUMN IF NOT EXISTS visitor_id TEXT, ADD COLUMN IF NOT EXISTS plus_until TIMESTAMPTZ`;
  await sql`CREATE INDEX IF NOT EXISTS plus_requests_visitor_idx ON plus_requests (visitor_id) WHERE status = 'active'`;
  // v15: Ask Atlas (rate limit).
  await sql`CREATE TABLE IF NOT EXISTS ask_log (
    id SERIAL PRIMARY KEY,
    ip_hash TEXT,
    mode TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS ask_log_ip_idx ON ask_log (ip_hash, created_at)`;
}

// AI labs and big tech: add the company if needed, then its jobs feed (or careers link).
async function addTopTech(sql, only = null) {
      for (const [name, country, industry, sector, city, problem, ats, token] of TOP_TECH) {
        if (only && !only.includes(name)) continue;
        await sql`INSERT INTO companies (name, country, continent, industry, sector, city, problem, is_unicorn)
          SELECT ${name}, ${country}, ${CONTINENT_OF[country] || 'Other'}, ${industry}, ${sector}, ${city}, ${problem}, true
          WHERE NOT EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(${name}))
          ON CONFLICT (name) DO NOTHING`;
        // Same name in another country is a different company: leave it alone.
        const [c] = await sql`SELECT id FROM companies WHERE lower(name) = lower(${name}) AND country = ${country} ORDER BY is_unicorn DESC, id LIMIT 1`;
        if (!c) continue;
        await sql`INSERT INTO careers_boards (company_id, ats, token, status, source, board_name, evidence)
          VALUES (${c.id}, ${ats}, ${token}, 'verified', 'featured', ${name}, 'Top tech list')
          ON CONFLICT (company_id) DO UPDATE SET ats = EXCLUDED.ats, token = EXCLUDED.token, status = 'verified',
            source = 'featured', board_name = EXCLUDED.board_name, last_synced = NULL, last_error = NULL, updated_at = now()`;
      }
}

// One-time data loads, in order. Each records itself in meta once done, so it
// never re-runs (e.g. after an admin deletes something it added).
const DATA_STEPS = [
  [
    'seeded_v1',
    async (sql) => {
      const rows = SEED_COMPANIES;
      await sql`INSERT INTO companies (name, country, continent, industry, problem, is_unicorn)
        SELECT n, c, ct, i, p, true
        FROM unnest(${rows.map((r) => r[0])}::text[], ${rows.map((r) => r[1])}::text[],
                    ${rows.map((r) => CONTINENT_OF[r[1]] || 'Other')}::text[], ${rows.map((r) => r[2])}::text[],
                    ${rows.map((r) => r[3])}::text[]) AS t(n, c, ct, i, p)
        ON CONFLICT (name) DO NOTHING`;
    },
  ],
  [
    'unicorns_v1',
    async (sql) => {
      await sql`UPDATE companies SET is_unicorn = true WHERE name = ANY(${SEED_COMPANIES.map((r) => r[0])}::text[])`;
    },
  ],
  [
    'india_v2',
    async (sql, ctx) => {
      // [name, city, industry, sector, description, lastFundedYear, isUnicorn]
      await eachChunk(sql, ctx, INDIA, async (part) => {
        await sql`INSERT INTO companies (name, country, continent, industry, problem, city, sector, last_funded, is_unicorn)
          SELECT n, 'India', 'Asia', i, p, c, s, y, u
          FROM unnest(${part.map((r) => r[0])}::text[], ${part.map((r) => r[1] || null)}::text[],
                      ${part.map((r) => r[2])}::text[], ${part.map((r) => r[3] || null)}::text[],
                      ${part.map((r) => r[4] || `${r[3] || r[2]} startup`)}::text[],
                      ${part.map((r) => r[5] || null)}::int[], ${part.map((r) => r[6] === 1)}::boolean[])
            AS t(n, c, i, s, p, y, u)
          ON CONFLICT (name) DO UPDATE SET
            city = COALESCE(companies.city, EXCLUDED.city),
            sector = COALESCE(companies.sector, EXCLUDED.sector),
            last_funded = COALESCE(companies.last_funded, EXCLUDED.last_funded),
            is_unicorn = companies.is_unicorn OR EXCLUDED.is_unicorn
          WHERE companies.country = 'India'`;
      });
    },
  ],
  [
    'india_unicorns_v3',
    async (sql) => {
      // Fold alternate names in the funding data into the unicorn's name.
      for (const [canonical, aliases] of Object.entries(ALIASES)) {
        const [first, ...rest] = aliases;
        await sql`UPDATE companies SET name = ${canonical}
          WHERE lower(name) = lower(${first}) AND country = 'India'
            AND NOT EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(${canonical}))`;
        if (rest.length) {
          await sql`DELETE FROM companies WHERE country = 'India' AND lower(name) = ANY(${rest.map((a) => a.toLowerCase())}::text[])
            AND EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(${canonical}))`;
        }
      }
      const u = INDIA_UNICORNS;
      const n = u.map((r) => r[0]);
      const i = u.map((r) => r[1]);
      const s = u.map((r) => r[2]);
      const c = u.map((r) => r[3]);
      const p = u.map((r) => r[4]);
      await sql`UPDATE companies AS co SET is_unicorn = true, industry = t.i, sector = t.s,
          city = COALESCE(t.c, co.city), problem = t.p
        FROM unnest(${n}::text[], ${i}::text[], ${s}::text[], ${c}::text[], ${p}::text[]) AS t(n, i, s, c, p)
        WHERE lower(co.name) = lower(t.n) AND co.country = 'India'`;
      await sql`INSERT INTO companies (name, country, continent, industry, sector, city, problem, is_unicorn)
        SELECT t.n, 'India', 'Asia', t.i, t.s, t.c, t.p, true
        FROM unnest(${n}::text[], ${i}::text[], ${s}::text[], ${c}::text[], ${p}::text[]) AS t(n, i, s, c, p)
        WHERE NOT EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(t.n))
        ON CONFLICT (name) DO NOTHING`;
    },
  ],
  [
    'india_extra_v2',
    async (sql) => {
      for (const [name, industry, sector, city, problem, year] of INDIA_EXTRA) {
        await sql`INSERT INTO companies (name, country, continent, industry, sector, city, problem, last_funded)
          SELECT ${name}, 'India', 'Asia', ${industry}, ${sector}, ${city}, ${problem}, ${year}
          WHERE NOT EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(${name}))
          ON CONFLICT (name) DO NOTHING`;
      }
    },
  ],
  [
    'extras_v3',
    async (sql) => {
      for (const [name, industry, sector, city, problem, year] of INDIA_EXTRA) {
        await sql`INSERT INTO companies (name, country, continent, industry, sector, city, problem, last_funded)
          SELECT ${name}, 'India', 'Asia', ${industry}, ${sector}, ${city}, ${problem}, ${year}
          WHERE NOT EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(${name}))
          ON CONFLICT (name) DO NOTHING`;
      }
      for (const [name, country, industry, sector, city, problem] of GLOBAL_EXTRA) {
        await sql`INSERT INTO companies (name, country, continent, industry, sector, city, problem)
          SELECT ${name}, ${country}, ${CONTINENT_OF[country] || 'Other'}, ${industry}, ${sector}, ${city}, ${problem}
          WHERE NOT EXISTS (SELECT 1 FROM companies WHERE lower(name) = lower(${name}))
          ON CONFLICT (name) DO NOTHING`;
      }
    },
  ],
  [
    'global_v1',
    async (sql, ctx) => {
      // [name, country, city, industry, sector, description, year, isUnicorn]
      await eachChunk(sql, ctx, GLOBAL, async (part) => {
        await sql`INSERT INTO companies (name, country, continent, city, industry, sector, problem, last_funded, is_unicorn)
          SELECT t.n, t.co, t.ct, t.ci, t.i, t.s, t.p, t.y, t.u
          FROM unnest(${part.map((r) => r[0])}::text[], ${part.map((r) => r[1])}::text[],
                      ${part.map((r) => CONTINENT_OF[r[1]] || 'Other')}::text[], ${part.map((r) => r[2] || null)}::text[],
                      ${part.map((r) => r[3])}::text[], ${part.map((r) => r[4] || null)}::text[],
                      ${part.map((r) => r[5] || `${r[4] || r[3]} startup`)}::text[], ${part.map((r) => r[6] || null)}::int[],
                      ${part.map((r) => r[7] === 1)}::boolean[])
            AS t(n, co, ct, ci, i, s, p, y, u)
          WHERE NOT EXISTS (SELECT 1 FROM companies c WHERE lower(c.name) = lower(t.n))
          ON CONFLICT (name) DO NOTHING`;
      });
    },
  ],
  [
    'problems_v1',
    async (sql) => {
      // [title, details, industry, country, source, sourceUrl]
      const p = SEED_PROBLEMS;
      await sql`INSERT INTO problems (title, details, industry, country, continent, source, source_url, author)
        SELECT t.ti, t.d, t.i, t.c, t.ct, t.s, t.u, NULL
        FROM unnest(${p.map((r) => r[0])}::text[], ${p.map((r) => r[1])}::text[], ${p.map((r) => r[2])}::text[],
                    ${p.map((r) => r[3])}::text[], ${p.map((r) => CONTINENT_OF[r[3]] || 'Other')}::text[],
                    ${p.map((r) => r[4])}::text[], ${p.map((r) => r[5])}::text[]) AS t(ti, d, i, c, ct, s, u)
        WHERE NOT EXISTS (SELECT 1 FROM problems pr WHERE pr.title = t.ti)`;
    },
  ],
  [
    'descriptions_v1',
    async (sql) => {
      // Clear descriptions for startups that only said "<sector> unicorn".
      for (const [name, country, text] of COMPANY_DESCRIPTIONS) {
        await sql`UPDATE companies SET problem = ${text} WHERE lower(name) = lower(${name}) AND country = ${country}`;
      }
      // Re-match every problem against the clearer descriptions on the next runs.
      await sql`UPDATE problem_coverage SET matched_at = NULL`;
    },
  ],
  [
    'problems_v2',
    async (sql) => {
      // Problems that hiring startups on Atlas exist to solve (raised by the Atlas team).
      const p = WORK_PROBLEMS;
      await sql`INSERT INTO problems (title, details, industry, country, continent, author)
        SELECT t.ti, t.d, t.i, t.c, t.ct, 'Atlas'
        FROM unnest(${p.map((r) => r[0])}::text[], ${p.map((r) => r[1])}::text[], ${p.map((r) => r[2])}::text[],
                    ${p.map((r) => r[3])}::text[], ${p.map((r) => CONTINENT_OF[r[3]] || 'Other')}::text[]) AS t(ti, d, i, c, ct)
        WHERE NOT EXISTS (SELECT 1 FROM problems pr WHERE lower(pr.title) = lower(t.ti))`;
    },
  ],
  [
    'problems_v2_wording',
    async (sql) => {
      // Clearer wording so only investment-banking startups match it.
      const [from, to] = PROBLEM_REWORDS[0];
      await sql`UPDATE problems SET title = ${to[0]}, details = ${to[1]} WHERE title = ${from} AND author = 'Atlas'`;
      await sql`UPDATE problem_coverage pc SET matched_at = NULL FROM problems p WHERE p.id = pc.problem_id AND p.title = ${to[0]}`;
    },
  ],
  [
    'top_tech_v1',
    async (sql) => addTopTech(sql),
  ],
  [
    // Re-run after fixing Cohere's country (it already existed as a US company).
    'top_tech_v2',
    async (sql) => addTopTech(sql, ['Cohere']),
  ],
  [
    'name_clash_v1',
    async (sql) => {
      // Careers boards found for small startups that belong to a bigger company with the same name.
      const rows = await sql`SELECT id FROM companies WHERE name = ANY(${NAME_CLASHES}::text[]) AND NOT is_unicorn`;
      const ids = rows.map((r) => r.id);
      if (!ids.length) return;
      await sql`UPDATE careers_boards SET status = 'rejected', evidence = 'name clash: another company’s board', updated_at = now()
        WHERE company_id = ANY(${ids}::int[]) AND source = 'discovered'`;
      await sql`UPDATE roles SET active = false WHERE company_id = ANY(${ids}::int[]) AND active`;
    },
  ],
];

export const DATA_STEP_KEYS = DATA_STEPS.map(([key]) => key);

// Health check used by /status: data steps done, failed or pending, and counts.
// Read-only: never triggers data loading, so it always answers quickly.
export async function dataStatus() {
  noStore();
  const sql = getClient();
  const meta = await sql`SELECT key, value FROM meta`;
  const map = Object.fromEntries(meta.map((r) => [r.key, r.value]));
  const [counts] = await sql`SELECT
      (SELECT count(*)::int FROM companies) AS companies,
      (SELECT count(*)::int FROM companies WHERE country = 'India') AS india,
      (SELECT count(*)::int FROM companies WHERE country <> 'India') AS global,
      (SELECT count(*)::int FROM companies WHERE is_unicorn) AS unicorns,
      (SELECT count(*)::int FROM problems) AS problems,
      (SELECT count(*)::int FROM problems WHERE source IS NOT NULL) AS sourced_problems`;
  const chunksDone = meta.filter((r) => r.key.includes('#')).length;
  return {
    counts,
    steps: DATA_STEP_KEYS.map((key) => ({
      key,
      state: map[key] ? 'done' : map[`error:${key}`] ? 'failed' : 'pending',
      error: map[`error:${key}`] || null,
    })),
    loading: Boolean(map.data_lock),
    chunksDone,
    schema: map.schema_version || null,
  };
}
