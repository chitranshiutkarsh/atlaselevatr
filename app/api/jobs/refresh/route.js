import { runJobsRefresh } from '@/lib/careers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// The nightly refresh. A GitHub Actions schedule (.github/workflows/jobs-refresh.yml)
// calls this at 2 AM India time, again and again until "remaining" is 0, so every
// job board is re-read once a night: new roles appear, closed ones are hidden.
// Each call only touches boards not read in the last 18 hours, so a call during
// the day does almost nothing, and only one run happens at a time.
async function handle() {
  try {
    return Response.json(await runJobsRefresh({ budgetMs: 50000, discover: 40, matchMax: 30, boards: 300 }));
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Refresh failed' }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
