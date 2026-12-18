// The apps' legal documents (src/content/legal), rendered once at build time. `yarn legal` (also run before
// `yarn start` and `yarn build`) writes documents.json, which the page shows (src/pages/Legal.tsx); copy-routes.js
// also writes the same document into each route's served HTML, so it reads without JavaScript.
// legal.json lists each app's documents and their versions, newest (in force) first; each version is the dated .md
// file in the app's folder (`<app>/<document>/<date>.md`), unchanged. An app may also name an account deletion
// guide (`<app>/account-deletion.md`): the site's own page, not a dated document, written to account-deletion.json
// and served the same way.
// A document may also list one announced version (`upcoming`: its effective date, the date it was announced and
// the notice file, both in the document's folder): it is served at its dated path as the version to come, and the
// version in force heads its page with the notice. The build always draws that announcement state; the page itself
// takes the announced version for the one in force from its effective date in Korea (src/lib/legal.ts), and
// `yarn legal` refuses to run from that date until it is moved to the front of `versions` (content/legal/README.md).
const fs = require('fs');
const path = require('path');

const { escapeAttr, escapeText, parse, renderBlocks } = require('./markdown');
const LEGAL = require('../src/content/legal/legal.json');

const CONTENT_DIR = path.join(__dirname, '..', 'src', 'content', 'legal');
const OUTPUT = path.join(CONTENT_DIR, 'documents.json');
const ACCOUNT_DELETION_OUTPUT = path.join(CONTENT_DIR, 'account-deletion.json');

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Same as joinDots in src/lib/text.ts: keeps a middle dot on the line of the word before it.
const joinDots = (text) => text.replace(/(\S)·/g, '$1\u2060·');

// '2026-11-20' -> '2026년 11월 20일' (formatDate in src/lib/legal.ts).
const formatDate = (iso) => {
  const [ , year, month, day ] = ISO_DATE.exec(iso).map(Number);
  return `${year}년 ${month}월 ${day}일`;
};

// '{name} 보기' with { name: '이용약관' } -> '이용약관 보기' (fill in src/lib/legal.ts).
const fill = (template, values) =>
  template.replace(/\{(\w+)\}/g, (_, key) => {
    if (!(key in values)) {
      throw new Error(`legal: no value for {${key}} in "${template}"`);
    }
    return values[key];
  });

// The version in force lives at the document's own path; an earlier one, or the announced one, under its date.
const versionPath = (doc, date) => (date === doc.versions[0] ? doc.path : `${doc.path}${date}/`);

const isUpcoming = (doc, date) => Boolean(doc.upcoming) && doc.upcoming.date === date;

// '2026년 12월 25일 시행 (예정)' / '2026년 11월 20일 시행 (현행)' / '2026년 11월 10일 시행': the version links.
const versionLabel = (labels, doc, date) => {
  const label = fill(labels.effective, { date: formatDate(date) });
  if (isUpcoming(doc, date)) {
    return fill(labels.upcoming, { label });
  }
  return date === doc.versions[0] ? fill(labels.current, { label }) : label;
};

// Every version a document links to, newest first: the announced one (if any), the one in force, earlier ones.
/**
 * @param {{ versions: string[], upcoming?: { date: string } }} doc
 * @returns {string[]}
 */
const listedVersions = (doc) => (doc.upcoming ? [ doc.upcoming.date, ...doc.versions ] : doc.versions);

// Today's date in Korea, 'YYYY-MM-DD' (kstIsoToday in src/lib/kstDate.ts).
const kstIsoToday = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now);
  const part = (type) => parts.find((p) => p.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
};

const isRealDate = (iso) => {
  const match = ISO_DATE.exec(iso);
  if (!match) {
    return false;
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === iso;
};

// The announced version comes after the one in force, and was announced before it takes effect.
function checkUpcoming(key, doc) {
  const { upcoming } = doc;
  if (!upcoming) {
    return;
  }
  [ upcoming.date, upcoming.announced ].forEach((date) => {
    if (!isRealDate(date)) {
      throw new Error(`legal: ${key} upcoming date "${date}" is not a YYYY-MM-DD date`);
    }
  });
  if (!(upcoming.date > doc.versions[0])) {
    throw new Error(`legal: ${key} upcoming ${upcoming.date} comes after the version in force (${doc.versions[0]})`);
  }
  if (!(upcoming.announced < upcoming.date)) {
    throw new Error(`legal: ${key} upcoming ${upcoming.date} is announced before it takes effect (${upcoming.announced})`);
  }
  if (typeof upcoming.notice !== 'string' || !/^[\w.-]+\.md$/.test(upcoming.notice) || upcoming.notice === `${upcoming.date}.md`) {
    throw new Error(`legal: ${key} upcoming names its notice, a .md file of its own in the document's folder`);
  }
}

// From an announced version's effective date it is the one in force: the page already shows it so (src/lib/legal.ts),
// and the build stops until legal.json says so too, so the served HTML catches up (content/legal/README.md).
/**
 * @param {{ apps: Record<string, { documents: Record<string, { versions: string[], upcoming?: { date: string } }> }> }} [legal]
 * @param {string} [today]
 */
function checkNotYetInForce(legal = LEGAL, today = kstIsoToday()) {
  Object.entries(legal.apps).forEach(([ appKey, app ]) => {
    Object.entries(app.documents).forEach(([ key, doc ]) => {
      if (doc.upcoming && doc.upcoming.date <= today) {
        throw new Error(
          `legal: ${appKey}/${key} ${doc.upcoming.date} is in force since that day (today is ${today} in Korea): ` +
            `put "${doc.upcoming.date}" at the front of its versions, drop "upcoming" and its notice ` +
            '(src/content/legal/README.md, 시행일 당일)',
        );
      }
    });
  });
}

function checkVersions(key, versions) {
  if (!Array.isArray(versions) || versions.length === 0) {
    throw new Error(`legal: ${key} lists no versions`);
  }
  versions.forEach((date, i) => {
    if (!isRealDate(date)) {
      throw new Error(`legal: ${key} version "${date}" is not a YYYY-MM-DD date`);
    }
    if (i > 0 && !(versions[i - 1] > date)) {
      throw new Error(`legal: ${key} versions run newest first, without repeats (${versions[i - 1]}, ${date})`);
    }
  });
}

// A page's blocks split into its one # title (plain text) and the rest.
function titled(source) {
  const blocks = parse(source);
  const [ title, ...rest ] = blocks;
  if (!title || title.type !== 'heading' || title.depth !== 1) {
    throw new Error('legal: a document starts with its # title');
  }
  if (rest.some((block) => block.type === 'heading' && block.depth === 1)) {
    throw new Error('legal: one # title per document');
  }
  if (title.text.includes('**')) {
    throw new Error('legal: the # title is plain text');
  }
  return { title, rest };
}

// One version: its # title as text, the rest as one HTML string per block. The file's own date line has to
// name the date it is filed under, so a copy saved under the wrong name fails here; an announced version's line
// also names the date it was announced.
/**
 * @param {string} source
 * @param {string} date
 * @param {string} [announced]
 */
function renderDocument(source, date, announced) {
  const { title, rest } = titled(source);
  const expected = `시행일: ${formatDate(date)}`;
  const dateLine = rest[0];
  if (!dateLine || dateLine.type !== 'paragraph' || !(dateLine.text === expected || dateLine.text.startsWith(`${expected} `))) {
    throw new Error(`legal: the line after the title reads "${expected}..."`);
  }
  if (announced && !dateLine.text.includes(`(공고일: ${formatDate(announced)})`)) {
    throw new Error(`legal: the date line names the announcement, "(공고일: ${formatDate(announced)})"`);
  }
  return { title: joinDots(title.text), blocks: renderBlocks(rest, { text: joinDots }) };
}

// The notice of an announced version, shown above the version in force: no title of its own (the page names it),
// and it gives the effective date and the date it was announced, so a notice left over from another revision fails.
function renderNotice(source, upcoming) {
  const blocks = parse(source);
  if (blocks.length === 0 || blocks.some((block) => block.type === 'heading')) {
    throw new Error('legal: a notice is paragraphs and lists, with no heading');
  }
  [ upcoming.date, upcoming.announced ].forEach((date) => {
    if (!source.includes(formatDate(date))) {
      throw new Error(`legal: the notice names ${formatDate(date)}`);
    }
  });
  return renderBlocks(blocks, { text: joinDots });
}

// { yeoun: { terms: { '2026-11-20': { title, blocks }, ... }, privacy: { ... } }, nanal: { ... } } from the .md
// files legal.json lists, each app's under its own folder.
/**
 * @param {string} [dir]
 * @param {{ apps: Record<string, { documents: Record<string, { versions: string[], upcoming?: { date: string, announced: string, notice: string } }> }> }} [legal]
 * @returns {Record<string, Record<string, Record<string, { title: string, blocks: string[], notice?: string[] }>>>}
 */
function buildDocuments(dir = CONTENT_DIR, legal = LEGAL) {
  const documents = {};
  Object.entries(legal.apps).forEach(([ appKey, app ]) => {
    documents[appKey] = {};
    Object.entries(app.documents).forEach(([ key, doc ]) => {
      const folder = `${appKey}/${key}`;
      checkVersions(folder, doc.versions);
      checkUpcoming(folder, doc);
      const { upcoming } = doc;
      const files = fs.readdirSync(path.join(dir, appKey, key)).filter((file) => file.endsWith('.md')).sort();
      const listed = [ ...listedVersions(doc).map((date) => `${date}.md`), ...(upcoming ? [ upcoming.notice ] : []) ].sort();
      if (files.join() !== listed.join()) {
        throw new Error(`legal: ${folder}/ holds ${files.join(', ')} but legal.json lists ${listed.join(', ')}`);
      }
      const read = (file, render) => {
        try {
          return render(fs.readFileSync(path.join(dir, appKey, key, file), 'utf8'));
        } catch (error) {
          throw new Error(`${folder}/${file}: ${error.message}`);
        }
      };
      documents[appKey][key] = {};
      listedVersions(doc).forEach((date) => {
        documents[appKey][key][date] = isUpcoming(doc, date)
          ? {
            ...read(`${date}.md`, (source) => renderDocument(source, date, upcoming.announced)),
            notice: read(upcoming.notice, (source) => renderNotice(source, upcoming)),
          }
          : read(`${date}.md`, (source) => renderDocument(source, date));
      });
    });
  });
  return documents;
}

// The account deletion guide: a # title and the page under it, with no versions or date line.
function renderGuide(source) {
  const { title, rest } = titled(source);
  return { title: joinDots(title.text), blocks: renderBlocks(rest, { text: joinDots }) };
}

// { yeoun: { title, blocks } }: the guide of each app that has one, read from the app's folder.
/**
 * @param {string} [dir]
 * @param {{ apps: Record<string, { accountDeletion?: { source: string } }> }} [legal]
 */
function buildAccountDeletion(dir = CONTENT_DIR, legal = LEGAL) {
  const guides = {};
  Object.entries(legal.apps).forEach(([ appKey, app ]) => {
    if (!app.accountDeletion) {
      return;
    }
    const source = `${appKey}/${app.accountDeletion.source}`;
    try {
      guides[appKey] = renderGuide(fs.readFileSync(path.join(dir, source), 'utf8'));
    } catch (error) {
      throw new Error(`${source}: ${error.message}`);
    }
  });
  return guides;
}

const serialize = (documents) => `${JSON.stringify(documents, null, 2)}\n`;

// Writes a file only when it changed (an unchanged file keeps its time, so a running dev server stays put).
function writeIfChanged(output, next) {
  const current = fs.existsSync(output) ? fs.readFileSync(output, 'utf8') : null;
  if (current !== next) {
    fs.writeFileSync(output, next);
  }
}

// documents.json and account-deletion.json.
function writeDocuments(output = OUTPUT, guideOutput = ACCOUNT_DELETION_OUTPUT) {
  writeIfChanged(output, serialize(buildDocuments()));
  writeIfChanged(guideOutput, serialize(buildAccountDeletion()));
}

const readDocuments = () => JSON.parse(fs.readFileSync(OUTPUT, 'utf8'));
const readAccountDeletion = () => JSON.parse(fs.readFileSync(ACCOUNT_DELETION_OUTPUT, 'utf8'));

// Every route a document is served at: app by app, document by document, newest version first (an announced one
// before the one in force).
const legalRoutes = (legal = LEGAL) =>
  Object.entries(legal.apps).flatMap(([ app, { documents } ]) =>
    Object.entries(documents).flatMap(([ key, doc ]) =>
      listedVersions(doc).map((date) => ({
        app,
        key,
        date,
        current: date === doc.versions[0],
        upcoming: isUpcoming(doc, date),
        path: versionPath(doc, date),
      }))));

// Where the version in force goes once an announced version takes effect: its dated path. The page draws it there
// from that date (src/lib/legal.ts); until then it sends the path to the plain one. Served as the plain shell (no
// document in it: the build draws the announcement state, where this path holds nothing), so it answers 200 instead
// of the 404 page before anyone redeploys.
const handOverRoutes = (legal = LEGAL) =>
  Object.entries(legal.apps).flatMap(([ app, { documents } ]) =>
    Object.entries(documents).flatMap(([ key, doc ]) =>
      (doc.upcoming ? [ { app, key, date: doc.versions[0], path: `${doc.path}${doc.versions[0]}/` } ] : [])));

// The header's back arrow (components/SiteHeader).
const ARROW =
  '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"></path></svg>';

const link = (href, text, attrs = '') => `<a href="${escapeAttr(href)}"${attrs}>${escapeText(text)}</a>`;

// The page's header as the served HTML draws it: the back link to the app page (React adds the theme switch).
const headerMarkup = (app) => [
  '<header class="site-header site-header--text"><div class="container site-header__inner">',
  `<a class="site-header__back" href="${escapeAttr(app.path)}">${ARROW}${escapeText(app.backLabel)}</a>`,
  '</div></header>',
].join('');

// The account deletion guide, with the same markup as src/pages/AccountDeletion.tsx: the title, a link to the
// app's privacy policy it restates, and the guide. No versions and no notice: it is not a dated document.
function accountDeletionMarkup(app, guide, labels) {
  const { privacy } = app.documents;
  return [
    '<div class="app">',
    headerMarkup(app),
    '<main id="main" class="container legal">',
    '<article class="legal-doc legal-doc--guide">',
    `<h1 class="legal-doc__title">${escapeText(guide.title)}</h1>`,
    '<div class="legal-doc__tools">',
    link(privacy.path, fill(labels.toOther, { name: privacy.name }), ' class="legal-doc__other"'),
    '</div>',
    `<div class="legal-doc__body">${guide.blocks.join('')}</div>`,
    '</article>',
    '</main>',
    '</div>',
  ].join('');
}

// The announcement above the version in force (src/pages/Legal.tsx LegalAnnouncement): the notice as written and
// a link to the announced version. Not in the status region: switching versions does not read it out again.
function announcementMarkup(doc, notice, labels) {
  return [
    `<aside class="legal-announce" aria-label="${escapeAttr(fill(labels.announcement, { name: doc.name }))}">`,
    `<div class="legal-announce__body">${notice.join('')}</div>`,
    '<p class="legal-announce__more">',
    link(versionPath(doc, doc.upcoming.date), fill(labels.toUpcoming, { name: doc.name })),
    '</p>',
    '</aside>',
  ].join('');
}

// What a route's served HTML holds in #root before the script runs: the page's header, notice and document,
// with the same markup as src/pages/Legal.tsx (React replaces it on start, and nothing under the header moves:
// src/pages/Legal.test.tsx compares the two); for an account deletion guide, its page (accountDeletionMarkup).
// '' for any other path.
function staticMarkup(sitePath, documents = readDocuments(), legal = LEGAL, guides = undefined) {
  const { labels } = legal;
  const guided = Object.entries(legal.apps).find(([ , app ]) => app.accountDeletion && app.accountDeletion.path === sitePath);
  if (guided) {
    const [ appKey, app ] = guided;
    return accountDeletionMarkup(app, (guides || readAccountDeletion())[appKey], labels);
  }
  const route = legalRoutes(legal).find((candidate) => candidate.path === sitePath);
  if (!route) {
    return '';
  }
  const app = legal.apps[route.app];
  const doc = app.documents[route.key];
  const content = documents[route.app][route.key][route.date];
  const currentDate = formatDate(doc.versions[0]);
  const noticeLine = (strong, detail) => [
    '<p class="legal-notice">',
    `<strong>${escapeText(strong)}</strong> `,
    `<span>${escapeText(detail)}</span> `,
    link(doc.path, fill(labels.toCurrent, { name: doc.name })),
    '</p>',
  ].join('');
  let notice = '';
  if (route.upcoming) {
    notice = noticeLine(
      labels.upcomingNotice,
      fill(labels.upcomingDetail, { date: formatDate(route.date), current: currentDate, name: doc.name }),
    );
  } else if (!route.current) {
    notice = noticeLine(labels.previous, fill(labels.previousDetail, { name: doc.name, date: currentDate }));
  }
  const announcement = route.current && doc.upcoming
    ? announcementMarkup(doc, documents[route.app][route.key][doc.upcoming.date].notice, labels)
    : '';
  const versions = listedVersions(doc).map((date) => {
    const href = versionPath(doc, date);
    return link(href, versionLabel(labels, doc, date), href === route.path ? ' aria-current="page"' : '');
  }).join('');
  // The app's other documents only: one app's policy never links to another app's terms.
  const others = Object.entries(app.documents)
    .filter(([ key ]) => key !== route.key)
    .map(([ , other ]) => link(other.path, fill(labels.toOther, { name: other.name }), ' class="legal-doc__other"'));
  return [
    '<div class="app">',
    headerMarkup(app),
    '<main id="main" class="container legal">',
    announcement,
    `<div class="legal__notice" role="status">${notice}</div>`,
    '<article class="legal-doc">',
    `<h1 class="legal-doc__title">${escapeText(content.title)}</h1>`,
    '<div class="legal-doc__tools">',
    '<div class="legal-doc__versions" role="group" aria-labelledby="legal-versions-label">',
    `<span class="legal-doc__label" id="legal-versions-label">${escapeText(labels.version)}</span>`,
    `<span class="legal-doc__version-links">${versions}</span>`,
    '</div>',
    others.join(''),
    '</div>',
    `<div class="legal-doc__body">${content.blocks.join('')}</div>`,
    '</article>',
    '</main>',
    '</div>',
  ].join('');
}

if (require.main === module) {
  checkNotYetInForce();
  writeDocuments();
}

module.exports = {
  ACCOUNT_DELETION_OUTPUT,
  CONTENT_DIR,
  OUTPUT,
  buildAccountDeletion,
  buildDocuments,
  checkNotYetInForce,
  fill,
  formatDate,
  handOverRoutes,
  joinDots,
  kstIsoToday,
  legalRoutes,
  listedVersions,
  renderDocument,
  renderGuide,
  renderNotice,
  serialize,
  staticMarkup,
  versionLabel,
  versionPath,
  writeDocuments,
};
