import type { Metadata } from 'next';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://jee-practice.jee2027.workers.dev'
).replace(/\/+$/, '');

export const SITE_NAME = 'JEE Main 2027 Practice';

/** Clamp a title to at most 60 characters (word-boundary where possible). */
export function clampTitle(title: string): string {
  const t = title.replace(/\s+/g, ' ').trim();
  if (t.length <= 60) return t;
  let cut = t.slice(0, 59);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace >= 40) cut = cut.slice(0, lastSpace);
  return `${cut.trimEnd()}…`;
}

/**
 * Normalise a meta description into the 140–155 character target band.
 * Short copy is padded with a generic practice sentence; long copy is
 * truncated at a word boundary.
 */
export function metaDescription(input: string): string {
  let d = input.replace(/\s+/g, ' ').trim();
  const filler = ' Practice chapter-wise with answer keys, solutions and mistake tracking.';
  while (d.length < 140) d += filler;
  if (d.length > 155) {
    let cut = d.slice(0, 154);
    const lastSpace = cut.lastIndexOf(' ');
    if (lastSpace >= 140) cut = cut.slice(0, lastSpace);
    d = cut.trimEnd();
    if (!/[.!?…]$/.test(d)) d += '…';
  }
  return d;
}

type PageMetaOptions = {
  title: string;
  description: string;
  /** Path beginning with '/', e.g. '/tests' or '/subjects/physics/kinematics'. */
  path: string;
  type?: 'website' | 'article';
  noindex?: boolean;
};

/** Build consistent, self-referencing metadata for a public route. */
export function pageMetadata({ title, description, path, type = 'website', noindex = false }: PageMetaOptions): Metadata {
  const cleanTitle = clampTitle(title);
  const cleanDescription = metaDescription(description);
  const canonical = new URL(path, SITE_URL).toString();
  const image = `${SITE_URL}/opengraph-image`;
  return {
    title: cleanTitle,
    description: cleanDescription,
    alternates: { canonical },
    keywords: [
      'JEE Main 2027',
      'JEE Main PYQ',
      'JEE Main mock test',
      'JEE Main previous year papers',
      'JEE Main chapter test',
    ],
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      title: cleanTitle,
      description: cleanDescription,
      url: canonical,
      siteName: SITE_NAME,
      type,
      images: [{ url: image, width: 1200, height: 630, alt: cleanTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: cleanTitle,
      description: cleanDescription,
      images: [image],
    },
  };
}

export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    inLanguage: 'en-IN',
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  };
}

export function organizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description:
      'JEE Main 2027 chapter-wise practice, PYQ papers, and mistake analysis for Physics, Chemistry and Mathematics.',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'New Delhi',
      addressRegion: 'Delhi',
      addressCountry: 'IN',
    },
  };
}

export type FaqPair = { question: string; answer: string };

export function faqSchema(pairs: FaqPair[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: pairs.map((p) => ({
      '@type': 'Question',
      name: p.question,
      acceptedAnswer: { '@type': 'Answer', text: p.answer },
    })),
  };
}

export function quizSchema(opts: {
  name: string;
  url: string;
  subject: string;
  chapter?: string;
  numberOfQuestions?: number;
  minutes?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Quiz',
    name: opts.name,
    url: opts.url,
    inLanguage: 'en-IN',
    educationalLevel: 'Senior Secondary',
    ...(opts.numberOfQuestions ? { numberOfQuestions: opts.numberOfQuestions } : {}),
    ...(opts.minutes ? { timeRequired: `PT${opts.minutes}M` } : {}),
    about: {
      '@type': 'Thing',
      name: opts.chapter ? `${opts.chapter} (${opts.subject})` : opts.subject,
    },
    isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/` },
  };
}

export function learningResourceSchema(opts: {
  name: string;
  url: string;
  description: string;
  subject: string;
  chapter?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: opts.name,
    url: opts.url,
    description: opts.description,
    inLanguage: 'en-IN',
    learningResourceType: 'Study notes',
    educationalLevel: 'Senior Secondary',
    about: {
      '@type': 'Thing',
      name: opts.chapter ? `${opts.chapter} (${opts.subject})` : opts.subject,
    },
    isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/` },
  };
}
