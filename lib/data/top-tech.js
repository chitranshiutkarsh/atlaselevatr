// AI labs, big tech and top product companies whose jobs Atlas lists directly.
// [name, country, industry, sector, city, problem they work on, hiring tool, board name]
// Hiring tool + board name were checked against each company's public job feed (Dec 2026).
// Big tech without a public job feed (Google, Meta, Apple, Amazon, Microsoft, Netflix)
// get their official careers search as a link instead.
const US = 'United States of America';

export const TOP_TECH = [
  // AI labs
  ['Anthropic', US, 'AI & Software', 'AI research', 'San Francisco', 'AI systems need to be safe, reliable and understandable', 'greenhouse', 'anthropic'],
  ['OpenAI', US, 'AI & Software', 'AI research', 'San Francisco', 'Powerful AI was not accessible to everyday users', 'ashby', 'openai'],
  ['xAI', US, 'AI & Software', 'AI research', 'Palo Alto', 'Building AI that helps people understand the universe', 'greenhouse', 'xai'],
  ['Cohere', 'Canada', 'AI & Software', 'Enterprise AI', 'Toronto', 'Businesses cannot safely use large language models on their own data', 'ashby', 'cohere'],
  ['Perplexity', US, 'AI & Software', 'AI search', 'San Francisco', 'Finding trustworthy answers online means wading through links and ads', 'ashby', 'perplexity'],
  ['Scale AI', US, 'AI & Software', 'AI data', 'San Francisco', 'AI models need huge amounts of accurately labelled data', 'greenhouse', 'scaleai'],
  ['ElevenLabs', 'United Kingdom', 'AI & Software', 'Voice AI', 'London', 'Content cannot easily be voiced or translated into other languages', 'ashby', 'elevenlabs'],
  ['Harvey', US, 'AI & Software', 'Legal AI', 'San Francisco', 'Legal work is slow, manual and expensive', 'ashby', 'harvey'],
  ['Replit', US, 'AI & Software', 'Developer tools', 'San Francisco', 'Building software takes years of learning and complex setup', 'ashby', 'replit'],
  ['Palantir', US, 'AI & Software', 'Data platforms', 'Denver', 'Large organisations cannot make sense of their scattered data', 'lever', 'palantir'],
  // Product and platform companies
  ['Databricks', US, 'AI & Software', 'Data & AI platform', 'San Francisco', 'Companies could not unify data and AI work in one place', 'greenhouse', 'databricks'],
  ['Stripe', US, 'Fintech', 'Payments', 'San Francisco', 'Accepting payments online required months of integration', 'greenhouse', 'stripe'],
  ['Figma', US, 'SaaS & B2B', 'Design tools', 'San Francisco', 'Designers and teams could not design together in real time', 'greenhouse', 'figma'],
  ['Notion', US, 'SaaS & B2B', 'Productivity', 'San Francisco', 'Team knowledge is scattered across too many tools', 'ashby', 'notion'],
  ['Linear', US, 'SaaS & B2B', 'Developer tools', 'San Francisco', 'Software teams lose time to slow, cluttered project tools', 'ashby', 'linear'],
  ['Ramp', US, 'Fintech', 'Spend management', 'New York', 'Companies waste time and money on manual expense management', 'ashby', 'ramp'],
  ['Brex', US, 'Fintech', 'Corporate cards', 'San Francisco', 'Startups struggle to get corporate cards and manage spend', 'greenhouse', 'brex'],
  ['Coinbase', US, 'Fintech', 'Crypto', 'Remote', 'Buying and holding crypto safely was hard for ordinary people', 'greenhouse', 'coinbase'],
  ['Robinhood', US, 'Fintech', 'Investing', 'Menlo Park', 'Investing was expensive and out of reach for most people', 'greenhouse', 'robinhood'],
  ['Airbnb', US, 'Travel & Hospitality', 'Stays', 'San Francisco', 'Travellers lacked affordable, local places to stay', 'greenhouse', 'airbnb'],
  ['Pinterest', US, 'Media & Creators', 'Visual discovery', 'San Francisco', 'People struggle to find and save ideas for things they want to do', 'greenhouse', 'pinterest'],
  ['Reddit', US, 'Media & Creators', 'Communities', 'San Francisco', 'People need trusted communities to discuss niche interests', 'greenhouse', 'reddit'],
  ['Spotify', 'Sweden', 'Media & Creators', 'Audio streaming', 'Stockholm', 'Music piracy hurt artists and listening was fragmented', 'lever', 'spotify'],
  ['Cloudflare', US, 'AI & Software', 'Internet security', 'San Francisco', 'Websites are slow and exposed to attacks', 'greenhouse', 'cloudflare'],
  ['Datadog', US, 'SaaS & B2B', 'Observability', 'New York', 'Engineering teams cannot see what is breaking across their systems', 'greenhouse', 'datadog'],
  ['MongoDB', US, 'AI & Software', 'Databases', 'New York', 'Developers fight rigid databases when building modern apps', 'greenhouse', 'mongodb'],
  ['GitLab', US, 'AI & Software', 'Developer tools', 'Remote', 'Software teams juggle too many disconnected tools to ship code', 'greenhouse', 'gitlab'],
  ['Okta', US, 'SaaS & B2B', 'Identity', 'San Francisco', 'Companies cannot securely manage who can log in to which app', 'greenhouse', 'okta'],
  ['Samsara', US, 'Mobility', 'Connected operations', 'San Francisco', 'Fleets and factories run blind without real-time data', 'greenhouse', 'samsara'],
  ['Waymo', US, 'Mobility', 'Self-driving', 'Mountain View', 'Road accidents caused by human drivers kill over a million people a year', 'greenhouse', 'waymo'],
  ['Zoox', US, 'Mobility', 'Robotaxis', 'Foster City', 'City transport is unsafe, polluting and congested', 'lever', 'zoox'],
  ['Supabase', US, 'AI & Software', 'Developer tools', 'Remote', 'Setting up a backend for an app takes too long', 'ashby', 'supabase'],
  ['Asana', US, 'SaaS & B2B', 'Work management', 'San Francisco', 'Teams lose track of who is doing what and by when', 'greenhouse', 'asana'],
  ['Twilio', US, 'SaaS & B2B', 'Communications APIs', 'San Francisco', 'Building calls and messaging into apps required telecom deals', 'greenhouse', 'twilio'],
  ['Instacart', US, 'Commerce', 'Grocery delivery', 'San Francisco', 'Grocery shopping takes hours out of busy weeks', 'greenhouse', 'instacart'],
  ['Lyft', US, 'Mobility', 'Ride hailing', 'San Francisco', 'Getting a ride in cities was unreliable and expensive', 'greenhouse', 'lyft'],
  ['Dropbox', US, 'SaaS & B2B', 'File storage', 'Remote', 'People could not get to their files from every device', 'greenhouse', 'dropbox'],
  ['Discord', US, 'Media & Creators', 'Communities', 'San Francisco', 'Friends and communities lacked a good place to hang out online', 'greenhouse', 'discord'],
  // Big tech: careers search links (no public job feed)
  ['Google', US, 'AI & Software', 'Big tech', 'Mountain View', "The world's information was hard to find and use", 'link', 'https://www.google.com/about/careers/applications/jobs/results'],
  ['Meta', US, 'Media & Creators', 'Big tech', 'Menlo Park', 'People wanted to stay connected with friends and communities online', 'link', 'https://www.metacareers.com/jobs'],
  ['Apple', US, 'AI & Software', 'Big tech', 'Cupertino', 'Technology was too complicated for most people to enjoy', 'link', 'https://jobs.apple.com/en-in/search'],
  ['Amazon', US, 'Commerce', 'Big tech', 'Seattle', 'Shopping for anything, anywhere, was slow and limited', 'link', 'https://www.amazon.jobs/en/search'],
  ['Microsoft', US, 'AI & Software', 'Big tech', 'Redmond', 'People and businesses needed software to be more productive', 'link', 'https://jobs.careers.microsoft.com/global/en/search'],
  ['Netflix', US, 'Media & Creators', 'Big tech', 'Los Gatos', 'Watching films and shows meant schedules, ads and trips to the store', 'link', 'https://explore.jobs.netflix.net/careers'],
  ['NVIDIA', US, 'AI & Software', 'Big tech', 'Santa Clara', 'AI and graphics need far more computing power than ordinary chips give', 'link', 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite'],
  ['Google DeepMind', 'United Kingdom', 'AI & Software', 'AI research', 'London', 'Building AI that can solve science’s hardest problems', 'link', 'https://deepmind.google/about/careers/'],
];
