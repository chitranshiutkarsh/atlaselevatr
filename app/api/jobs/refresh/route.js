import { runJobsRefresh } from '@/lib/careers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Keeps jobs fresh between the daily cron runs. A GitHub Actions schedule calls
// it every 15 minutes (.github/workflows/jobs-refresh.yml) and the jobs page pings
// it in the background; it does real work at most once every 3 minutes, and only
// one run happens at a time, so calling it often is harmless.
async function handle() {
  try {
    return Response.json(await runJobsRefresh({ budgetMs: 50000, minGapMinutes: 3, discover: 40, matchMax: 40 }));
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Refresh failed' }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
