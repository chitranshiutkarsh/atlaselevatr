import ResumeBuilder from '@/components/ResumeBuilder';
import { aiOn } from '@/lib/agent';

export const metadata = {
  title: 'Resume builder',
  description: 'Build a clean one-page resume, download it as a PDF, tailor it to a job and find roles that fit, free on Atlas.',
};

export default function ResumePage() {
  return (
    <div className="pt-12">
      <p className="label">Resume builder</p>
      <h1 className="mt-2 max-w-3xl font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        A one-page resume, tailored to the job.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-ink2">
        Fill it in once, download a clean PDF, see which words a job description wants that you&apos;re missing, and let Ask Atlas find
        roles that fit. Free, and it stays in your browser.
      </p>
      <div className="mt-8">
        <ResumeBuilder aiOn={aiOn()} />
      </div>
    </div>
  );
}
