// The apps' legal documents, their versions and routes, read from src/content/legal: legal.json lists each app's
// documents and their versions (newest, the one in force, first) and, for a document with an announced revision,
// that version to come (`upcoming`), documents.json is their text rendered at build time by scripts/legal-docs.js. The helpers mirror that script's, so the page and the served HTML (copy-routes.js)
// agree. account-deletion.json holds the account deletion guide of each app that has one, rendered by the same
// script.
import ACCOUNT_DELETION_CONTENT from '../content/legal/account-deletion.json';
import DOCUMENTS from '../content/legal/documents.json';
import LEGAL from '../content/legal/legal.json';
import PAGE_META from '../data/pageMeta.json';
import { kstIsoToday } from './kstDate';

export type LegalAppKey = keyof typeof LEGAL.apps;

// Every document any app has ('terms' | 'privacy'); an app lists only its own (나날 has no terms).
export type LegalDocKey = { [App in LegalAppKey]: keyof (typeof LEGAL.apps)[App]['documents'] }[LegalAppKey];

// `notice`: the announcement of a version to come, shown above the version in force until its effective date.
type LegalContent = { title: string; blocks: string[]; notice?: string[] };

type LegalUpcomingSource = { date: string; announced: string; notice: string };

type LegalDocSource = { name: string; path: string; versions: string[]; upcoming?: LegalUpcomingSource };

type LegalGuideSource = { name: string; path: string; source: string };

type LegalAppSource = {
  name: string;
  path: string;
  backLabel: string;
  accountDeletion?: LegalGuideSource;
  documents: Partial<Record<LegalDocKey, LegalDocSource>>;
};

export type LegalApp = {
  key: LegalAppKey;
  name: string;
  // The app page the legal pages' back link returns to, and its label ('여운 소개').
  path: string;
  backLabel: string;
};

export type LegalVersion = {
  date: string;
  // '2026년 11월 20일 시행 (현행)', the version link's text ('2026년 12월 25일 시행 (예정)' for one to come).
  label: string;
  path: string;
  current: boolean;
  upcoming: boolean;
};

export type LegalDoc = {
  app: LegalAppKey;
  key: LegalDocKey;
  name: string;
  path: string;
  // The version in force first, then the earlier ones.
  versions: LegalVersion[];
  // The version announced and not yet in force, with the date it was announced; none once it takes effect.
  upcoming?: LegalVersion & { announced: string };
};

const APPS: Record<LegalAppKey, LegalAppSource> = LEGAL.apps;
const CONTENT: Record<LegalAppKey, Partial<Record<LegalDocKey, Record<string, LegalContent>>>> = DOCUMENTS;
const GUIDES: Partial<Record<LegalAppKey, LegalContent>> = ACCOUNT_DELETION_CONTENT;

export const LEGAL_LABELS = LEGAL.labels;

export const LEGAL_APP_KEYS = Object.keys(APPS) as LegalAppKey[];

export function legalApp(key: LegalAppKey): LegalApp {
  const { name, path, backLabel } = APPS[key];
  return { key, name, path, backLabel };
}

// '2026-11-20' -> '2026년 11월 20일'.
export const formatDate = (iso: string) => {
  const [ year, month, day ] = iso.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일`;
};

// '{name} 보기' with { name: '이용약관' } -> '이용약관 보기'. A placeholder with no value stays as written.
export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

// The documents an app has, in legal.json's order.
export const legalDocKeys = (app: LegalAppKey) => Object.keys(APPS[app].documents) as LegalDocKey[];

// A document as of `today` (in Korea, 'YYYY-MM-DD'). An announced version is the one to come until its effective
// date and the one in force from that day on: the plain path shows it, the version it replaces moves under its date
// and the announcement goes, all without a new build (legal.json still lists it as `upcoming` until someone moves it
// into `versions`, content/legal/README.md; the served HTML keeps the announcement state until then).
export function legalDoc(app: LegalAppKey, key: LegalDocKey, today: string = kstIsoToday()): LegalDoc {
  const doc = APPS[app].documents[key];
  if (!doc) {
    throw new Error(`legal: ${app} has no ${key}`);
  }
  const { upcoming } = doc;
  const pending = upcoming && today < upcoming.date ? upcoming : undefined;
  const dates = upcoming && !pending ? [ upcoming.date, ...doc.versions ] : doc.versions;
  const [ newest ] = dates;
  const version = (date: string): LegalVersion => {
    const current = date === newest;
    const isUpcoming = date === pending?.date;
    const label = fill(LEGAL.labels.effective, { date: formatDate(date) });
    const mark = (isUpcoming && LEGAL.labels.upcoming) || (current && LEGAL.labels.current) || '{label}';
    return {
      date,
      label: fill(mark, { label }),
      path: current ? doc.path : `${doc.path}${date}/`,
      current,
      upcoming: isUpcoming,
    };
  };
  return {
    app,
    key,
    name: doc.name,
    path: doc.path,
    versions: dates.map(version),
    ...(pending ? { upcoming: { ...version(pending.date), announced: pending.announced } } : {}),
  };
}

// The versions a document links to, newest first: the one to come (if any), the one in force, the earlier ones.
export const listedVersions = (doc: LegalDoc): LegalVersion[] => (doc.upcoming ? [ doc.upcoming, ...doc.versions ] : doc.versions);

// Every document of every app, app by app.
export const allLegalDocs = (today?: string) =>
  LEGAL_APP_KEYS.flatMap((app) => legalDocKeys(app).map((key) => legalDoc(app, key, today)));

export const legalContent = (app: LegalAppKey, key: LegalDocKey, date: string): LegalContent | undefined =>
  CONTENT[app][key]?.[date];

// An app's account deletion guide: its name and path (legal.json), or undefined for an app without one.
export const accountDeletion = (app: LegalAppKey): LegalGuideSource | undefined => APPS[app].accountDeletion;

// The guide's text, rendered at build time.
export const accountDeletionContent = (app: LegalAppKey): LegalContent | undefined => GUIDES[app];

// The title a route's served HTML has (pageMeta.json); the page sets the same one.
export const pageTitleOf = (path: string) =>
  Object.values(PAGE_META).find((page) => 'path' in page && page.path === path)?.title;
