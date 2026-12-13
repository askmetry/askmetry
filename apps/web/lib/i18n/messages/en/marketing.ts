import { CHECK_SCOPE } from '@askmetry/core/hosted/config';
import type de from '../de/marketing';

const CHECK_Q = CHECK_SCOPE.measured;
const CHECK_Q_CHATGPT = Math.min(CHECK_SCOPE.measured, CHECK_SCOPE.engineMaxPrompts.chatgpt ?? CHECK_SCOPE.measured);

const marketing: typeof de = {
  meta: {
    title: 'Askmetry – Concrete actions for more visibility in ChatGPT, Gemini and Google AI',
    description:
      'Askmetry checks whether ChatGPT, Gemini and Google AI mention your company, who gets recommended instead of you – and derives concrete actions, sorted by impact. Free quick check by URL, one-off report instead of a subscription.',
    ogTitle: 'What you can do so ChatGPT and Google AI mention you more often',
  },
  nav: {
    label: 'Main navigation',
    how: 'How it works',
    pricing: 'Pricing',
    faq: 'FAQ',
    signIn: 'Sign in',
    myReports: 'My reports',
    skip: 'Skip to content',
    home: 'Askmetry – home',
  },
  hero: {
    eyebrow: 'AI visibility · Concrete actions · No subscription',
    title: 'Does ChatGPT mention your company – or your competitors?',
    sub: 'Enter your website. In 2–3 minutes you’ll see where ChatGPT, Gemini and Google AI mention you, where others are ahead – and what you can do.',
    statSource: 'Source',
    priceLine: (from: string) => `Reports from ${from} excl. VAT, one-off. No subscription.`,
    points: ['Free quick check', 'No account, no email', 'Hosted in Germany'],
  },
  form: {
    label: 'Your website address',
    placeholder: 'your-company.com',
    submit: 'Check now for free',
    submitting: 'Starting …',
    errors: {
      empty: 'Please enter your website address, e.g. your-company.com.',
      invalid_url: "That doesn't look like a website address. Try something like your-company.com.",
      unreachable: "We couldn't load this website. Is the address correct?",
      rate_limited: 'Several checks have already been started from your connection today. Please try again tomorrow.',
      disabled: "We can't start new free checks right now. Please try again later.",
      generic: "That didn't work just now. Please try again in a few minutes.",
    },
  },
  preview: {
    badge: 'Example · fictional brand',
    brand: 'Nordwerk',
    measured: 'Baseline report · 240 answers',
    score: 'AI visibility',
    verdict: 'Rarely visible',
    sentence: 'Mentioned in 28 of 240 answers – Provider A in 149.',
    engines: 'By AI engine',
    ranking: 'Who leads in AI search',
    you: 'You',
    competitor: (letter: string) => `Provider ${letter}`,
    found: '9 actions found',
    topLabel: 'Most important first',
    insight: 'Create a listing on comparison-site-example.com – the AIs cite it in 24% of answers, and Nordwerk is not listed there.',
    engineNames: { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', perplexity: 'Perplexity', google_aio: 'AI Overviews', google_ai_mode: 'AI Mode' },
  },
  measure: {
    title: 'You get actions – not just numbers',
    sub: 'Askmetry turns your measurement into what’s missing – and what to do about it.',
    kindsTitle: 'Typical actions',
    kinds: [
      { cat: 'external', title: 'Get onto the right platforms', text: 'Directories, comparison sites and trade media the AIs cite.' },
      { cat: 'content', title: 'Missing pages and content', text: 'Comparison pages, answers to customer questions, clear service pages.' },
      { cat: 'community', title: 'Reviews and mentions', text: 'Where they count in your industry – and how to get more.' },
      { cat: 'tech', title: 'Technical setup and structured data', text: 'Allow AI crawlers, add Schema.org – ready to hand to your agency.' },
    ],
    plan: 'In the strategy report: the most important actions as a 30-day plan.',
    reportTitle: "What's in the report",
    card: {
      label: 'What an action looks like',
      rank: 'Action 1 of 9',
      cat: 'external',
      title: 'Create a listing on comparison-site-example.com',
      impactLabel: 'Impact',
      impact: 'High impact',
      whyTitle: 'Why',
      why: 'ChatGPT and Google AI cite this site in 24% of answers. Providers A and B have a profile there, Nordwerk does not.',
      stepsTitle: 'How to do it',
      steps: [
        'Create a company profile on comparison-site-example.com or claim the existing one',
        'Describe services, service area and contact the same way as on your website',
        'Ask three happy customers to leave a review there',
      ],
      promptTitle: 'Ready-made prompt for your AI assistant',
      prompt: 'Write a profile text for comparison-site-example.com for Nordwerk. Use the services listed on nordwerk-example.com …',
    },
  },
  how: {
    title: 'How it works',
    steps: [
      {
        title: 'Enter your URL',
        text: 'An agent works through its checklist – you watch live.',
      },
      {
        title: 'See the result right away',
        text: 'Your visibility score, the number of actions – and one of them in full.',
      },
      {
        title: 'Carry out the actions',
        text: 'The report brings every action with steps and ready-made prompts – online and as a PDF.',
      },
    ],
    result: { score: 'AI visibility', found: '9 improvement actions found', example: 'e.g. create a listing on comparison-site-example.com' },
    plan: {
      title: '30-day plan in the strategy report',
      rows: [
        { when: 'Week 1', what: 'Prerequisites, e.g. allow AI crawlers' },
        { when: 'Weeks 2–3', what: 'Comparison and topic pages' },
        { when: 'Week 4', what: 'Platforms and reviews' },
      ],
    },
    checklist: ['Read the website', 'Identify offering and competitors', 'Draft customer questions', 'Ask the AI engines', 'Derive actions'],
    notes: {
      check: 'Free · approx. 2–3 minutes',
      result: 'No email · right in your browser',
      report: (from: string) => `Reports from ${from} excl. VAT, one-off`,
    },
  },
  get: {
    items: [
      { title: 'Actions, sorted by impact', text: 'With a reason, steps and a ready-made prompt.' },
      { title: 'Where you stand, in one number', text: 'AI visibility from 0 to 100, per AI engine.' },
      { title: 'Who gets mentioned instead of you', text: 'Per question, with every answer in full.' },
      { title: 'Which sources the AIs rely on', text: 'And where you are still missing there.' },
      { title: 'PDF by email', text: 'Ready to forward to your boss, team or agency.' },
    ],
    copyPrompt: 'Copy prompt',
    cats: { content: 'Your content', external: 'Other websites', community: 'Community', tech: 'Technical' },
  },
  pricing: {
    title: 'Pricing',
    sub: 'Pay once, no subscription. The quick check is free.',
    beta: 'Beta price',
    instead: (list: string) => `regular price later ${list}`,
    net: 'excl. VAT, one-off',
    popular: 'Recommended',
    entry: 'To get started',
    cta: 'Start with the free check',
    ctaNote: 'You can buy right after the quick check.',
    compact: {
      name: 'Baseline report',
      for: 'Where do you stand – and what helps most?',
      features: [
        '20 customer questions, each 2× in 6 AI engines (240 answers)',
        'Comparison with up to 3 competitors',
        'All actions with steps and ready-made prompts',
        'The most important sources the AIs use',
        'PDF report by email',
      ],
    },
    strategy: {
      name: 'Strategy report',
      for: 'Your roadmap: every action grouped by topic, plus the 30-day plan.',
      highlight: '30-day plan: what to do in which week',
      features: [
        '60 customer questions grouped by topic, each 2× in 6 AI engines (720 answers)',
        'Comparison with up to 5 competitors',
        'Sources per topic',
        'Everything in the baseline report',
      ],
    },
    remeasure: {
      title: 'Re-measurement',
      text: (compact: string, strategy: string) =>
        `The same questions after 2–3 months, with a before-and-after comparison. ${compact} for the baseline report, ${strategy} for the strategy report. Not included in the price.`,
    },
    compare: {
      title: 'For comparison',
      agency: 'GEO audit by an agency',
      agencyPrice: 'typically from around €1,500',
      tool: 'Tracking tool subscription',
      toolPrice: 'from around €95 a month – over €1,100 a year',
      source: 'Typical market prices, own research, as of 11/2026.',
      us: 'Askmetry: baseline report + re-measurement',
      usPrice: (sum: string) => `${sum} excl. VAT`,
      note: 'Not equivalent: subscription tools measure continuously. To get started, one measurement plus a re-measurement is enough for many.',
    },
    legal: 'All prices excl. VAT. Businesses only. Invoice with VAT shown (or a reverse-charge note).',
  },
  honest: {
    title: 'Measured honestly',
    sub: 'We show what was measured – and where the limits are.',
    points: [
      {
        title: 'Real answers with live web search',
        text: 'ChatGPT, Claude, Gemini and Perplexity through their official APIs with web search; for Google, the actual results page.',
      },
      {
        title: 'Asked repeatedly, variance shown',
        text: 'Every question twice per AI. You see how many answers each number is based on.',
      },
      {
        title: 'The API is not the app',
        text: 'History, location and personalization are missing. The numbers are a solid trend, not a screenshot.',
      },
      {
        title: 'No guaranteed placements',
        text: 'Nobody can guarantee mentions. We only recommend actions a small team can carry out and that are backed by your measurement.',
      },
    ],
    notYet: 'Not included yet: Microsoft Copilot.',
  },
  trust: {
    title: 'Hosted in Germany · open source',
    hosting: {
      title: 'Hosted in Germany',
      text: 'Servers in Germany (Hetzner), operated by lindotech GmbH, Hamburg. The questions are sent to the AI providers, partly processed in the US. No tracking cookies, no advertising or analytics tools. Bot protection: Cloudflare Turnstile. A data processing agreement is available online.',
      avv: 'View the DPA',
    },
    oss: {
      title: 'Open source (AGPL)',
      text: 'See how we measure – or run Askmetry yourself with your own API keys.',
      link: 'Code on GitHub',
    },
  },
  faq: {
    title: 'Frequently asked questions',
    items: [
      {
        q: 'How is this different from subscription tools?',
        a: "Tracking tools measure continuously and charge every month. That's worth it if you optimize every week. Askmetry is a one-off report: measure where you stand, act on it, re-measure after 2–3 months. For many companies that's enough, especially at the start.",
      },
      {
        q: 'How long does it take?',
        a: "The quick check usually takes 2–3 minutes. You see which item on its checklist the agent is working on, and then the result right away – no email address needed. A report starts right after payment and is usually ready in under an hour, after 24 hours at the latest. We'll email you.",
      },
      {
        q: 'Which AIs are measured?',
        a: `In the report: ChatGPT, Claude, Gemini, Perplexity, Google AI Overviews and Google AI Mode. The free check asks Gemini, Perplexity and both Google variants ${CHECK_Q} questions and ChatGPT the first ${CHECK_Q_CHATGPT}, once each. Microsoft Copilot is not included yet.`,
      },
      {
        q: 'Is there a guarantee that I will be mentioned afterwards?',
        a: 'No – and nobody serious can. AIs put their answers together from scratch every time. We show you which actions are most likely to help based on your data, and the re-measurement shows whether they worked.',
      },
      {
        q: 'What exactly are the actions?',
        a: 'Concrete tasks that follow from your measurement: for example a listing on a site the AIs cite often, a missing comparison or FAQ page, structured data or more reviews. Every action comes with a reason, steps, an estimate of its impact, and a ready-made prompt. In the strategy report, the most important ones also come as a 30-day plan.',
      },
      {
        q: 'Do I need technical knowledge?',
        a: 'No. Every action comes with steps and a ready-made prompt you can paste into your AI assistant. Technical items are written so you can hand them to your web agency.',
      },
      {
        q: 'What happens to my data?',
        a: 'For the quick check, we store your website address, the generated questions and the AI answers; your email address only if you ask to be notified (stored with the check; deleted after 7 days if unconfirmed, or with the check after 90 days without a purchase if confirmed), create an account or buy. To limit free checks, we use a hash instead of your IP address and delete it after 7 days; server logs are deleted after 14 days. The AI providers receive the questions, brand and competitor names and content from your public website – not your name or email address. Details are in the privacy policy.',
      },
      {
        q: 'Will I get an invoice?',
        a: 'Yes, with VAT shown (or a reverse-charge note). Payment is handled by Stripe, where you can enter your VAT ID. All prices are net prices.',
      },
      {
        q: 'Why businesses only?',
        a: 'The report is meant for companies, freelancers and organizations that win customers through their website. So we only sell to businesses (as defined in § 14 BGB, German Civil Code). That keeps the process lean and the price low.',
      },
      {
        q: 'What happens after I buy?',
        a: "To buy, you create an account with your email address and confirm that you're buying as a business. The measurement starts right after payment – you can adjust the questions beforehand on your quick-check page. When the report is ready, you get it as a PDF by email and can view it online. After about 8 weeks, we'll remind you once about the re-measurement – one click to unsubscribe.",
      },
      {
        q: 'Can I run Askmetry myself?',
        a: 'Yes. Askmetry is open source (AGPL). With your own API keys you can run it on your own server and measure regularly. Instructions are on GitHub.',
      },
    ],
  },
  final: {
    title: 'Find out what you can improve.',
    sub: 'Free, no email. Result in 2–3 minutes.',
  },
  footer: {
    claim: 'Measure and improve AI visibility – honestly, once, without a subscription.',
    legalLabel: 'Legal',
    imprint: 'Legal notice',
    privacy: 'Privacy',
    terms: 'Terms',
    dpa: 'DPA',
    subprocessors: 'Sub-processors',
    github: 'GitHub',
    copyright: (year: number) => `© ${year} lindotech GmbH, Hamburg`,
  },
};
export default marketing;
