import AskAtlas from '@/components/AskAtlas';
import { aiOn } from '@/lib/agent';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Ask Atlas',
  description: 'Ask in plain words for roles, problems worth building and startups. Ask Atlas searches live job boards and the Atlas map.',
};

export default function AskPage({ searchParams }) {
  const q = typeof searchParams.q === 'string' ? searchParams.q.slice(0, 300) : '';
  return (
    <div className="pt-12">
      <p className="label">Ask Atlas</p>
      <h1 className="mt-2 max-w-3xl font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        Ask for the work you want, in plain words.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-ink2">
        Ask Atlas searches open roles from companies&apos; own job boards, the problems people raise and the 9,700+ startups on the map,
        then points you to the best fits. Add your resume and it matches roles to you.
      </p>
      <div className="mt-8 max-w-4xl">
        <AskAtlas aiOn={aiOn()} initial={q} />
      </div>
    </div>
  );
}
