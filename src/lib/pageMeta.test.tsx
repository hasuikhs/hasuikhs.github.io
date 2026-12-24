import React from 'react';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import App from '../App';
import { HUB, HUB_STUB_LABEL, NANAL, NOT_FOUND, SITE, YEOUN } from '../data/apps';
import PAGE_META from '../data/pageMeta.json';
import SITE_ICONS from '../data/siteIcons.json';
// Aliased: the testing-library lint rules take any `render*` call for a component render.
import { iconHref, metaTags, renderPage as pageHtml } from '../../scripts/page-meta';
import { writeRoutes } from '../../scripts/copy-routes';
import { handOverRoutes, legalRoutes, staticMarkup } from '../../scripts/legal-docs';
import { accountDeletionContent as guideOf, allLegalDocs, formatDate, legalApp, legalContent, listedVersions } from './legal';
import type { LegalAppKey, LegalDocKey } from './legal';

const accountDeletionContent = guideOf('yeoun') as NonNullable<ReturnType<typeof guideOf>>;

const ROOT = path.join(__dirname, '..', '..');
const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), 'utf8');
const SHELL = read('public', 'index.html');
const ORIGIN = 'https://hasuikhs.github.io';

type Page = {
  path?: string;
  file: string;
  title: string;
  description: string;
  image?: { path: string; width: number; height: number; alt: string };
  twitterCard?: string;
  noindex?: boolean;
  icon?: string;
  appleTouchIcon?: string;
};
const PAGES: Record<keyof typeof PAGE_META, Page> = PAGE_META;

const unescape = (value: string) =>
  value.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Every <meta>/<link> in an HTML string as its attributes (no DOM traversal: the tags are flat in <head>).
const tagsOf = (html: string, name: 'meta' | 'link') =>
  Array.from(html.matchAll(new RegExp(`<${name}\\s([^>]*?)\\/?>`, 'g')), (match) =>
    Object.fromEntries(Array.from(match[1].matchAll(/([\w:-]+)="([^"]*)"/g), (attr) => [ attr[1], unescape(attr[2]) ])));

// The contents of every <meta name|property="key">.
const metaValues = (html: string, key: string) =>
  tagsOf(html, 'meta').filter((attrs) => attrs.name === key || attrs.property === key).map((attrs) => attrs.content);

const titlesOf = (html: string) => Array.from(html.matchAll(/<title>([^<]*)<\/title>/g), (match) => unescape(match[1]));

// The hash a preview image URL carries: a re-rendered card gets a new URL, so caches fetch it again.
const versionOf = (publicPath: string) =>
  createHash('sha1').update(readFileSync(path.join(ROOT, 'public', publicPath))).digest('hex').slice(0, 8);

const pngSize = (file: string) => {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

// A version like 1.9.0, '버전 1…', or a stub date or countdown (MM.DD, D-3, 오늘) that would go stale in a cached preview.
const STALE = /(^|[^\d.])\d{1,2}\.\d{1,2}\.\d{1,3}(?![\d.])|버전 ?\d|\b\d{2}\.\d{2}\b|D-\d|오늘/;

describe('page meta', () => {
  test('titles and descriptions are the ones the pages show', () => {
    expect(PAGES.hub.title).toBe(HUB.title);
    expect(PAGES.yeoun.title).toBe(`${YEOUN.name} — ${YEOUN.tagline}`);
    expect(PAGES.yeoun.description).toBe(YEOUN.summary);
    expect(PAGES.nanal.title).toBe(`${NANAL.name} — ${NANAL.tagline}`);
    expect(PAGES.nanal.description).toBe(NANAL.summary);
    // The hub introduces both apps.
    [ YEOUN.name, NANAL.name ].forEach((name) => expect(PAGES.hub.description).toContain(name));
    expect(PAGES.notFound.title).toBe(NOT_FOUND.title);
    expect(PAGES.notFound.description).toBe(NOT_FOUND.body);
    expect(JSON.stringify(PAGE_META)).not.toMatch(STALE);
  });

  test('each route is written where GitHub Pages serves it', () => {
    expect(PAGES.hub).toMatchObject({ path: '/', file: 'index.html' });
    expect(PAGES.yeoun).toMatchObject({ path: `/${YEOUN.slug}/`, file: `${YEOUN.slug}/index.html` });
    expect(PAGES.nanal).toMatchObject({ path: `/${NANAL.slug}/`, file: `${NANAL.slug}/index.html` });
    expect(PAGES.nanal.noindex).toBeUndefined();
    expect(PAGES.notFound).toMatchObject({ file: '404.html', noindex: true });
    expect(PAGES.notFound.path).toBeUndefined();
    expect(JSON.parse(read('package.json')).homepage).toBe(ORIGIN);
  });

  test.each([
    [ '/', PAGES.hub.title ],
    [ '/yeoun', PAGES.yeoun.title ],
    [ '/nanal', PAGES.nanal.title ],
    [ '/nope', PAGES.notFound.title ],
    [ '/yeoun/terms/', PAGES.yeounTerms.title ],
    [ '/yeoun/terms/2026-11-10/', PAGES['yeounTerms-2026-11-10'].title ],
    [ '/yeoun/privacy/', PAGES.yeounPrivacy.title ],
    [ '/yeoun/privacy/2026-11-20/', PAGES['yeounPrivacy-2026-11-20'].title ],
    [ '/yeoun/privacy/2026-11-10/', PAGES['yeounPrivacy-2026-11-10'].title ],
    [ '/yeoun/account-deletion/', PAGES.yeounAccountDeletion.title ],
    [ '/nanal/privacy/', PAGES.nanalPrivacy.title ],
    [ '/nanal/privacy', PAGES.nanalPrivacy.title ],
  ])('%s sets the same document title as its served HTML', (route, title) => {
    render(
      <MemoryRouter initialEntries={ [ route ] }>
        <App />
      </MemoryRouter>,
    );
    expect(document.title).toBe(title);
  });

  test('the dev shell already holds the hub title and description', () => {
    expect(titlesOf(SHELL)).toEqual([ PAGES.hub.title ]);
    expect(metaValues(SHELL, 'description')).toEqual([ PAGES.hub.description ]);
  });
});

describe('served HTML', () => {
  test('the app page carries a large preview card with absolute https URLs', () => {
    const html = pageHtml(SHELL, PAGES.yeoun);
    const url = `${ORIGIN}/yeoun/`;
    expect(titlesOf(html)).toEqual([ PAGES.yeoun.title ]);
    expect(metaValues(html, 'description')).toEqual([ PAGES.yeoun.description ]);
    expect(tagsOf(html, 'link').filter((attrs) => attrs.rel === 'canonical').map((attrs) => attrs.href)).toEqual([ url ]);
    expect(metaValues(html, 'og:type')).toEqual([ 'website' ]);
    expect(metaValues(html, 'og:locale')).toEqual([ 'ko_KR' ]);
    expect(metaValues(html, 'og:url')).toEqual([ url ]);
    expect(metaValues(html, 'og:title')).toEqual([ PAGES.yeoun.title ]);
    expect(metaValues(html, 'og:description')).toEqual([ PAGES.yeoun.description ]);
    expect(metaValues(html, 'og:image')).toEqual([ `${ORIGIN}/og/yeoun.png?v=${versionOf('/og/yeoun.png')}` ]);
    expect(versionOf('/og/yeoun.png')).toMatch(/^[0-9a-f]{8}$/);
    expect(metaValues(html, 'og:image:type')).toEqual([ 'image/png' ]);
    expect(metaValues(html, 'og:image:width')).toEqual([ '1200' ]);
    expect(metaValues(html, 'og:image:height')).toEqual([ '630' ]);
    expect(metaValues(html, 'og:image:alt')).toEqual([ PAGES.yeoun.image?.alt ]);
    expect(metaValues(html, 'twitter:card')).toEqual([ 'summary_large_image' ]);
    expect(metaValues(html, 'twitter:image:alt')).toEqual([ PAGES.yeoun.image?.alt ]);
    expect(metaValues(html, 'robots')).toEqual([]);
  });

  test('the hub has its own URL and a small icon card', () => {
    const html = pageHtml(SHELL, PAGES.hub);
    expect(titlesOf(html)).toEqual([ PAGES.hub.title ]);
    expect(metaValues(html, 'og:url')).toEqual([ `${ORIGIN}/` ]);
    expect(metaValues(html, 'og:image')).toEqual([ `${ORIGIN}/logo512.png?v=${versionOf('/logo512.png')}` ]);
    expect(metaValues(html, 'twitter:card')).toEqual([ 'summary' ]);
  });

  test('나날 carries a small card with its 512px app icon', () => {
    const html = pageHtml(SHELL, PAGES.nanal);
    expect(titlesOf(html)).toEqual([ '나날 — 가계부·자산 관리' ]);
    expect(metaValues(html, 'og:url')).toEqual([ `${ORIGIN}/nanal/` ]);
    expect(metaValues(html, 'og:image')).toEqual([ `${ORIGIN}/apps/nanal-icon.png?v=${versionOf('/apps/nanal-icon.png')}` ]);
    expect(metaValues(html, 'og:image:width')).toEqual([ '512' ]);
    expect(metaValues(html, 'twitter:card')).toEqual([ 'summary' ]);
    expect(pngSize(path.join(ROOT, 'public', 'apps', 'nanal-icon.png'))).toEqual({ width: 512, height: 512 });
    expect(PAGES.nanal.description).not.toMatch(/khasui|김한석/);
  });

  // The served shell paints 나날's page in its own palette before the script runs (no paper flash), and only
  // that page: 404.html is the same shell, so a deeper path (the not-found page) must stay in the site's colours.
  describe('the shell\'s first-paint script', () => {
    // As built: %PUBLIC_URL% is '' at the domain root.
    const script = ((SHELL.match(/<script>([\s\S]*?)<\/script>/) ?? [])[1] ?? '').replace(/%PUBLIC_URL%/g, '');
    const before = window.location.pathname;
    let meta: HTMLMetaElement;
    let icon: HTMLLinkElement;

    beforeEach(() => {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = '#fbf6ee';
      icon = document.createElement('link');
      icon.rel = 'icon';
      icon.setAttribute('href', SITE_ICONS.icon);
      document.head.append(icon, meta);
      window.localStorage.setItem('site-theme', 'dark');
    });

    afterEach(() => {
      meta.remove();
      icon.remove();
      window.localStorage.removeItem('site-theme');
      document.documentElement.removeAttribute('data-app');
      document.documentElement.removeAttribute('data-theme');
      window.history.replaceState(null, '', before);
    });

    const runAt = (pathname: string) => {
      window.history.replaceState(null, '', pathname);
      // eslint-disable-next-line no-new-func
      new Function(script)();
    };

    test.each([ '/nanal', '/nanal/' ])('%s gets the Ink & Pine palette and bar', (pathname) => {
      expect(script).not.toBe('');
      runAt(pathname);
      expect(document.documentElement).toHaveAttribute('data-app', 'nanal');
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(meta.content).toBe('#0c121c');
      expect(icon.getAttribute('href')).toBe(PAGES.nanal.icon);
    });

    // The served /nanal/ runs the same script: its versioned icon (page-meta.js) is left as it is.
    test('the served 나날 page keeps its versioned icon', () => {
      const served = iconHref(PAGES.nanal, 'icon');
      icon.setAttribute('href', served);
      runAt('/nanal/');
      expect(icon.getAttribute('href')).toBe(served);
    });

    test('runs without an icon link', () => {
      icon.remove();
      expect(() => runAt('/nanal')).not.toThrow();
    });

    test.each([ '/nanal/x', '/nanal/x/y', '/nanalx', '/yeoun', '/' ])('%s keeps the site\'s palette and bar', (pathname) => {
      runAt(pathname);
      expect(document.documentElement).not.toHaveAttribute('data-app');
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
      expect(meta.content).toBe('#0d0d0d');
      expect(icon.getAttribute('href')).toBe(SITE_ICONS.icon);
    });
  });

  test('the not-found page is kept out of search and claims no URL or preview', () => {
    const html = pageHtml(SHELL, PAGES.notFound);
    expect(titlesOf(html)).toEqual([ PAGES.notFound.title ]);
    expect(metaValues(html, 'robots')).toEqual([ 'noindex' ]);
    expect(metaValues(html, 'og:url')).toEqual([]);
    expect(metaValues(html, 'og:image')).toEqual([]);
    expect(tagsOf(html, 'link').filter((attrs) => attrs.rel === 'canonical')).toEqual([]);
  });

  test('every preview URL is absolute https, never a %PUBLIC_URL% placeholder', () => {
    Object.values(PAGES).forEach((page) => {
      metaTags(page).join('').match(/(?:content|href)="[^"]*"/g)?.forEach((attr) => {
        expect(attr).not.toMatch(/%PUBLIC_URL%/);
      });
      [ 'og:url', 'og:image' ].forEach((key) => {
        metaValues(pageHtml(SHELL, page), key).forEach((value) => expect(value).toMatch(/^https:\/\/[^/]+\//));
      });
    });
  });

  test('rendering again replaces the block instead of adding a second one', () => {
    const twice = pageHtml(pageHtml(SHELL, PAGES.hub), PAGES.yeoun);
    expect(twice).toBe(pageHtml(SHELL, PAGES.yeoun));
    expect(twice.match(/<!--page-meta-->/g)).toHaveLength(1);
  });

  test('text is escaped into attributes and the title', () => {
    const page = { ...PAGES.yeoun, title: '"따옴표" & <꺾쇠>', description: 'a "b" <c>' };
    const html = pageHtml(SHELL, page);
    expect(titlesOf(html)).toEqual([ page.title ]);
    expect(metaValues(html, 'og:title')).toEqual([ page.title ]);
    expect(metaValues(html, 'description')).toEqual([ page.description ]);
    expect(html).not.toContain('<꺾쇠>');
  });

  test('a shell without exactly one title and description fails the build', () => {
    expect(() => pageHtml(SHELL.replace(/<title>[^<]*<\/title>/, ''), PAGES.hub)).toThrow(/exactly one/);
    expect(() => pageHtml(SHELL.replace('</head>', '<title>x</title></head>'), PAGES.hub)).toThrow(/exactly one/);
  });

  test('postbuild writes every route from the shell, and running it again changes nothing', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'page-meta-'));
    try {
      writeFileSync(path.join(dir, 'index.html'), SHELL);
      writeRoutes(dir);
      const first = Object.values(PAGES).map((page) => readFileSync(path.join(dir, page.file), 'utf8'));
      Object.values(PAGES).forEach((page, i) => expect(titlesOf(first[i])).toEqual([ page.title ]));
      writeRoutes(dir);
      expect(Object.values(PAGES).map((page) => readFileSync(path.join(dir, page.file), 'utf8'))).toEqual(first);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('preview images', () => {
  test.each(Object.entries(PAGES).filter(([ , page ]) => page.image))('%s: the image is a PNG of the declared size', (_id, page) => {
    const image = page.image as NonNullable<Page['image']>;
    const file = path.join(ROOT, 'public', image.path);
    expect(existsSync(file)).toBe(true);
    expect(pngSize(file)).toEqual({ width: image.width, height: image.height });
    // WhatsApp drops preview images much over 300KB.
    expect(statSync(file).size).toBeLessThan(300 * 1024);
  });

  // 1.91:1 is what Facebook, LinkedIn and Slack show whole; X and KakaoTalk crop it to 2:1, about 15px off
  // the top and bottom, which the card keeps clear (scripts/og/yeoun.html).
  test('a large card is 1200x630', () => {
    const large = Object.values(PAGES).filter((page) => page.twitterCard === 'summary_large_image');
    expect(large.length).toBeGreaterThan(0);
    large.forEach((page) => expect(page.image).toMatchObject({ width: 1200, height: 630 }));
  });

  // The card is a page of the site's own stylesheets (scripts/og), rendered to the PNG by `yarn og:card`.
  test('the app card draws only strings from apps.ts, with no date, badge or version', () => {
    const card = read('scripts', 'og', 'yeoun.html');
    const body = card.slice(card.indexOf('<body>'));
    const texts = body
      .replace(/<[^>]+>/g, '\n')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const allowed = new Set([
      YEOUN.name,
      YEOUN.eyebrow,
      ...YEOUN.catchphrase.replace(/,\s+/, ',\n').split('\n'),
      HUB_STUB_LABEL,
      SITE.platform,
    ]);
    expect(texts.length).toBeGreaterThanOrEqual(5);
    texts.forEach((text) => expect({ text, allowed: allowed.has(text) }).toEqual({ text, allowed: true }));
    expect(body).not.toMatch(STALE);
  });

  test('every local file the card loads exists', () => {
    const card = read('scripts', 'og', 'yeoun.html');
    const local = Array.from(card.matchAll(/(?:href|src)="(\.\.\/[^"]+)"/g), (match) => match[1]);
    expect(local.length).toBeGreaterThanOrEqual(5);
    local.forEach((ref) => expect({ ref, exists: existsSync(path.join(ROOT, 'scripts', 'og', ref)) }).toEqual({ ref, exists: true }));
  });

  test('postbuild also works when a route directory is already there', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'page-meta-'));
    try {
      writeFileSync(path.join(dir, 'index.html'), SHELL);
      mkdirSync(path.join(dir, 'yeoun'));
      expect(() => writeRoutes(dir)).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Each app's pages carry its own tab icon: 나날's pages (every served page under /nanal/) 나날's, with a version
// like a preview image; the hub, 여운's pages and the not-found page the site's, as the shell names it.
describe('tab icons', () => {
  const NANAL_ICONS = { icon: '/apps/nanal-favicon.png', appleTouchIcon: '/apps/nanal-apple-touch-icon.png' };
  const linkHref = (html: string, rel: string) => tagsOf(html, 'link').filter((attrs) => attrs.rel === rel).map((attrs) => attrs.href);
  const isNanal = (page: Page) => Boolean(page.path?.startsWith(`/${NANAL.slug}/`));

  test('the shell names the site\'s icons', () => {
    expect(linkHref(SHELL, 'icon')).toEqual([ `%PUBLIC_URL%${SITE_ICONS.icon}` ]);
    expect(linkHref(SHELL, 'apple-touch-icon')).toEqual([ `%PUBLIC_URL%${SITE_ICONS.appleTouchIcon}` ]);
  });

  test('every 나날 page declares 나날\'s icons, and no other page declares any', () => {
    const nanalPages = Object.values(PAGES).filter(isNanal);
    expect(nanalPages.map((page) => page.path)).toEqual(expect.arrayContaining([ '/nanal/', '/nanal/privacy/' ]));
    Object.values(PAGES).forEach((page) => {
      const icons = { icon: page.icon, appleTouchIcon: page.appleTouchIcon };
      expect({ path: page.file, icons }).toEqual({ path: page.file, icons: isNanal(page) ? NANAL_ICONS : { icon: undefined, appleTouchIcon: undefined } });
    });
  });

  test('나날\'s icons are a 48px tab icon and a 180px home-screen icon', () => {
    expect(pngSize(path.join(ROOT, 'public', NANAL_ICONS.icon))).toEqual({ width: 48, height: 48 });
    expect(pngSize(path.join(ROOT, 'public', NANAL_ICONS.appleTouchIcon))).toEqual({ width: 180, height: 180 });
    expect(pngSize(path.join(ROOT, 'public', SITE_ICONS.icon))).toEqual({ width: 48, height: 48 });
  });

  test.each(Object.entries(PAGES))('%s is served with its own icons, one tag each', (_id, page) => {
    const html = pageHtml(SHELL, page, undefined, page.path ? staticMarkup(page.path) : '');
    const expected = isNanal(page)
      ? [ `${NANAL_ICONS.icon}?v=${versionOf(NANAL_ICONS.icon)}`, `${NANAL_ICONS.appleTouchIcon}?v=${versionOf(NANAL_ICONS.appleTouchIcon)}` ]
      : [ SITE_ICONS.icon, SITE_ICONS.appleTouchIcon ];
    expect([ linkHref(html, 'icon'), linkHref(html, 'apple-touch-icon') ]).toEqual([ [ expected[0] ], [ expected[1] ] ]);
  });

  test('rendering again over a 나날 page puts the site\'s icons back', () => {
    expect(pageHtml(pageHtml(SHELL, PAGES.nanal), PAGES.hub)).toBe(pageHtml(SHELL, PAGES.hub));
    expect(pageHtml(pageHtml(SHELL, PAGES.yeoun), PAGES.nanal)).toBe(pageHtml(SHELL, PAGES.nanal));
  });

  test('a shell without exactly one icon link fails the build', () => {
    expect(() => pageHtml(SHELL.replace(/<link rel="icon"[^>]*>/, ''), PAGES.hub)).toThrow(/exactly one <link> for icon/);
    expect(() => pageHtml(SHELL.replace('</head>', '<link rel="apple-touch-icon" href="/x.png"></head>'), PAGES.hub))
      .toThrow(/exactly one <link> for appleTouchIcon/);
  });

  test('postbuild writes each route\'s icons, and a second run adds no tag', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'page-meta-'));
    try {
      writeFileSync(path.join(dir, 'index.html'), SHELL);
      writeRoutes(dir);
      writeRoutes(dir);
      const iconOf = (file: string) => linkHref(readFileSync(path.join(dir, file), 'utf8'), 'icon');
      const nanalIcon = `${NANAL_ICONS.icon}?v=${versionOf(NANAL_ICONS.icon)}`;
      expect(iconOf('nanal/index.html')).toEqual([ nanalIcon ]);
      expect(iconOf('nanal/privacy/index.html')).toEqual([ nanalIcon ]);
      [ 'index.html', 'yeoun/index.html', 'yeoun/privacy/index.html', '404.html' ].forEach((file) => {
        expect({ file, icon: iconOf(file) }).toEqual({ file, icon: [ SITE_ICONS.icon ] });
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('legal documents', () => {
  type Route = { app: LegalAppKey; key: LegalDocKey; date: string; current: boolean; upcoming: boolean; path: string };
  const ROUTES = legalRoutes() as Route[];
  // The dated path the version in force moves to once an announced version takes effect (served as the plain shell):
  // none now, with nothing announced.
  const HAND_OVER = handOverRoutes() as Omit<Route, 'current' | 'upcoming'>[];
  const pageAt = (sitePath: string) => Object.values(PAGES).find((page) => page.path === sitePath);
  const NAMES: Record<LegalDocKey, string> = { terms: '이용약관', privacy: '개인정보처리방침' };

  test('the routes: each document in force at its plain path, the earlier versions under their dates, and none announced', () => {
    expect(ROUTES.map((route) => route.path)).toEqual([
      '/yeoun/terms/',
      '/yeoun/terms/2026-11-10/',
      '/yeoun/privacy/',
      '/yeoun/privacy/2026-11-20/',
      '/yeoun/privacy/2026-11-10/',
      '/nanal/privacy/',
    ]);
    expect(ROUTES.filter((route) => route.upcoming)).toEqual([]);
    expect(HAND_OVER).toEqual([]);
    // The Yeoun privacy policy in force is the 2026-12-25 revision: its dated page went with the announcement.
    expect(ROUTES.find((route) => route.path === '/yeoun/privacy/')).toMatchObject({ date: '2026-12-25', current: true });
    expect(PAGES).not.toHaveProperty('yeounPrivacy-2026-12-25');
    expect(pageAt('/yeoun/privacy/2026-12-25/')).toBeUndefined();
    expect(PAGES.yeounPrivacy.description).toBe('2026년 12월 25일부터 시행하는 여운 개인정보처리방침이에요. 어떤 정보를 왜 처리하고 언제 지우는지 담았어요.');
  });

  test('every version has a served page; the one in force is indexed, an earlier one is noindex', () => {
    ROUTES.forEach((route) => {
      const page = pageAt(route.path);
      expect({ path: route.path, found: Boolean(page) }).toEqual({ path: route.path, found: true });
      expect(page?.file).toBe(`${route.path.slice(1)}index.html`);
      expect(Boolean(page?.noindex)).toBe(!route.current);
    });
    // No page claims a document path that is not a version (one left behind after a version was removed), other
    // than the dated path the version in force moves to when an announced one takes effect.
    Object.values(PAGES)
      .filter((page) => page.path && /^\/(yeoun|nanal)\/(terms|privacy)\//.test(page.path))
      .forEach((page) => expect([ ...ROUTES, ...HAND_OVER ].map((route) => route.path)).toContain(page.path));
  });

  // /yeoun/privacy/2026-11-20/ was that path while the 2026-12-25 revision was announced (the plain shell, with the
  // page entry of an earlier version); now the revision is in force and the path is that earlier version's page.
  test('the dated path the 2026-11-20 privacy policy moved to is served with the document, noindex, as an earlier version', () => {
    const route = ROUTES.find((candidate) => candidate.path === '/yeoun/privacy/2026-11-20/') as Route;
    expect(route).toEqual({ app: 'yeoun', key: 'privacy', date: '2026-11-20', current: false, upcoming: false, path: '/yeoun/privacy/2026-11-20/' });
    const page = pageAt(route.path) as Page;
    expect(page).toMatchObject({
      file: 'yeoun/privacy/2026-11-20/index.html',
      title: '여운 개인정보처리방침 (2026년 11월 20일 시행)',
      description: '2026년 11월 20일부터 시행한 여운 개인정보처리방침의 이전 판이에요.',
      noindex: true,
    });
    const html = pageHtml(SHELL, page, undefined, staticMarkup(route.path));
    expect(html).toContain('<div id="root"><!--prerendered--><div class="app">');
    expect(html).toContain('이전 판입니다.');
    expect(html).toContain('<p>시행일: 2026년 11월 20일 (공고일: 2026년 11월 13일)</p>');
    expect(metaValues(html, 'robots')).toEqual([ 'noindex' ]);
  });

  // No document announces a revision now, so the path a version in force hands over is checked on fake data: a
  // list with a revision announced (scripts/legal-docs.js takes the list), and the page entry such a path gets
  // (README, 개정을 공고하는 법).
  test('the dated path a version in force moves to is served, noindex, as the plain shell (fake data)', () => {
    const announcing = {
      labels: {},
      apps: {
        x: {
          name: '엑스',
          path: '/x/',
          backLabel: '엑스 소개',
          documents: {
            a: {
              name: '개인정보처리방침',
              path: '/x/a/',
              versions: [ '2026-01-02' ],
              upcoming: { date: '2026-02-01', announced: '2026-01-20', notice: '2026-02-01.notice.md' },
            },
          },
        },
      },
    } as unknown as Parameters<typeof handOverRoutes>[0];
    const handOver = handOverRoutes(announcing);
    expect(handOver).toEqual([ { app: 'x', key: 'a', date: '2026-01-02', path: '/x/a/2026-01-02/' } ]);
    const [ route ] = handOver;
    // No document in the build at that path (the page draws it from the effective date): the shell's empty root.
    expect(staticMarkup(route.path, {}, announcing)).toBe('');
    const page: Page = {
      path: route.path,
      file: 'x/a/2026-01-02/index.html',
      title: '엑스 개인정보처리방침 (2026년 1월 2일 시행)',
      description: '2026년 1월 2일부터 시행한 엑스 개인정보처리방침의 이전 판이에요.',
      noindex: true,
    };
    const html = pageHtml(SHELL, page, undefined, staticMarkup(route.path, {}, announcing));
    expect(titlesOf(html)).toEqual([ page.title ]);
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<noscript>');
    expect(metaValues(html, 'robots')).toEqual([ 'noindex' ]);
  });

  test('titles name the document, an earlier version with its date; the one in force gives its date in the description', () => {
    ROUTES.forEach((route) => {
      const page = pageAt(route.path) as Page;
      const date = formatDate(route.date);
      const app = legalApp(route.app).name;
      let expected = { title: `${app} ${NAMES[route.key]} (${date} 시행)`, description: new RegExp(`^${date}부터 시행한 ${app} ${NAMES[route.key]}의 이전 판이에요`) };
      if (route.current) {
        expected = { title: `${app} ${NAMES[route.key]}`, description: new RegExp(`^${date}부터 시행하는 ${app} ${NAMES[route.key]}이에요`) };
      } else if (route.upcoming) {
        expected = { title: `${app} ${NAMES[route.key]} (${date} 시행 예정)`, description: new RegExp(`^${date}부터 시행하는 ${app} ${NAMES[route.key]} 개정본이에요`) };
      }
      expect(page.title).toBe(expected.title);
      expect(page.description).toMatch(expected.description);
      expect(page.description).not.toMatch(/khasui|김한석/);
    });
  });

  test.each(ROUTES.map((route) => [ route.path, route ] as const))('%s is served with its title, canonical, robots and the document', (_path, route) => {
    const page = pageAt(route.path) as Page;
    const html = pageHtml(SHELL, page, undefined, staticMarkup(route.path));
    const url = `${ORIGIN}${route.path}`;
    expect(titlesOf(html)).toEqual([ page.title ]);
    expect(metaValues(html, 'description')).toEqual([ page.description ]);
    expect(tagsOf(html, 'link').filter((attrs) => attrs.rel === 'canonical').map((attrs) => attrs.href)).toEqual([ url ]);
    expect(metaValues(html, 'og:url')).toEqual([ url ]);
    expect(metaValues(html, 'robots')).toEqual(route.current ? [] : [ 'noindex' ]);
    // The document itself, readable without the script; no line saying it needs JavaScript.
    const content = legalContent(route.app, route.key, route.date);
    expect(html).toContain(`<div id="root"><!--prerendered--><div class="app">`);
    expect(html).toContain(`<h1 class="legal-doc__title">${content?.title}</h1>`);
    expect(html).toContain(content?.blocks.join(''));
    expect(html).not.toContain('<noscript>');
    expect(html.includes('이전 판입니다.')).toBe(!route.current && !route.upcoming);
    expect(html.includes('시행 예정 판입니다.')).toBe(route.upcoming);
  });

  test('rendering a document page again replaces the document instead of adding a second one', () => {
    const [ route ] = ROUTES;
    const page = pageAt(route.path) as Page;
    const once = pageHtml(SHELL, page, undefined, staticMarkup(route.path));
    expect(pageHtml(once, page, undefined, staticMarkup(route.path))).toBe(once);
    expect(once.match(/<!--prerendered-->/g)).toHaveLength(1);
  });

  test('postbuild writes each document into its route, and the other pages keep an empty root', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'page-meta-'));
    try {
      writeFileSync(path.join(dir, 'index.html'), SHELL);
      writeRoutes(dir);
      ROUTES.forEach((route) => {
        const html = readFileSync(path.join(dir, route.path.slice(1), 'index.html'), 'utf8');
        expect(html).toContain(legalContent(route.app, route.key, route.date)?.blocks.join(''));
        expect(titlesOf(html)).toEqual([ pageAt(route.path)?.title ]);
      });
      // The pages that are no document. (While the 2026-12-25 privacy policy was announced, the path its
      // predecessor was to move to, yeoun/privacy/2026-11-20/, was one of them; it holds that version now, above.)
      [ 'index.html', 'yeoun/index.html', 'nanal/index.html', '404.html' ].forEach((file) => {
        const html = readFileSync(path.join(dir, file), 'utf8');
        expect(html).toContain('<div id="root"></div>');
        expect(html).toContain('<noscript>');
      });
      expect(existsSync(path.join(dir, 'yeoun', 'privacy', '2026-12-25', 'index.html'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a page for every version keeps legalDoc and pageMeta.json in step, before and after an announced version takes effect', () => {
    [ '2026-12-18', '2026-12-25' ].forEach((today) => {
      allLegalDocs(today).forEach((doc) => {
        listedVersions(doc).forEach((version) => expect({ today, path: version.path, found: Boolean(pageAt(version.path)) })
          .toEqual({ today, path: version.path, found: true }));
      });
    });
  });

  // 나날's policy: a small card with the 나날 app icon (its intro page's card), not Yeoun's.
  test('the 나날 privacy policy is served at /nanal/privacy/ with 나날\'s icon card and the prerendered document', () => {
    const page = PAGES.nanalPrivacy;
    expect(page).toMatchObject({ path: '/nanal/privacy/', file: 'nanal/privacy/index.html', title: '나날 개인정보처리방침' });
    expect(page.noindex).toBeUndefined();
    expect(page.image).toEqual(PAGES.nanal.image);
    expect(page.twitterCard).toBe('summary');
    const html = pageHtml(SHELL, page, undefined, staticMarkup(page.path as string));
    expect(metaValues(html, 'og:image')).toEqual([ `${ORIGIN}/apps/nanal-icon.png?v=${versionOf('/apps/nanal-icon.png')}` ]);
    expect(metaValues(html, 'og:image:alt')).toEqual([ '나날 앱 아이콘' ]);
    expect(metaValues(html, 'og:title')).toEqual([ '나날 개인정보처리방침' ]);
    expect(html).toContain('<h1 class="legal-doc__title">나날 개인정보처리방침</h1>');
    expect(html).toContain('<a class="site-header__back" href="/nanal/">');
    // The served shell is the site's: the first-paint script leaves /nanal/privacy/ in the site's palette.
    expect(html).not.toMatch(/<html[^>]*data-app=/);
  });
});

// The page Google Play's account deletion policy links to: found by search and readable without JavaScript.
describe('account deletion page', () => {
  const PATH = '/yeoun/account-deletion/';
  const page = PAGES.yeounAccountDeletion;

  test('is written where GitHub Pages serves it, indexed, with a plain title and description', () => {
    expect(page).toMatchObject({ path: PATH, file: 'yeoun/account-deletion/index.html', title: '여운 계정 삭제' });
    expect(page.noindex).toBeUndefined();
    expect(page.description).toBe('여운 계정과 서버에 저장된 기록을 지우는 방법이에요. 앱에서 탈퇴하거나, 앱 없이 메일로 삭제를 요청할 수 있어요.');
    expect(page.image).toEqual(PAGES.yeounPrivacy.image);
    expect(page.twitterCard).toBe('summary');
  });

  test('is served with its title, canonical URL and the whole guide, and no line saying it needs JavaScript', () => {
    const html = pageHtml(SHELL, page, undefined, staticMarkup(PATH));
    const url = `${ORIGIN}${PATH}`;
    expect(titlesOf(html)).toEqual([ page.title ]);
    expect(metaValues(html, 'description')).toEqual([ page.description ]);
    expect(tagsOf(html, 'link').filter((attrs) => attrs.rel === 'canonical').map((attrs) => attrs.href)).toEqual([ url ]);
    expect(metaValues(html, 'og:url')).toEqual([ url ]);
    expect(metaValues(html, 'og:title')).toEqual([ page.title ]);
    expect(metaValues(html, 'robots')).toEqual([]);
    expect(html).toContain('<div id="root"><!--prerendered--><div class="app">');
    expect(html).toContain(`<h1 class="legal-doc__title">${accountDeletionContent.title}</h1>`);
    expect(html).toContain(accountDeletionContent.blocks.join(''));
    expect(html).not.toContain('<noscript>');
  });

  test('postbuild writes the guide into its route', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'page-meta-'));
    try {
      writeFileSync(path.join(dir, 'index.html'), SHELL);
      writeRoutes(dir);
      const html = readFileSync(path.join(dir, 'yeoun', 'account-deletion', 'index.html'), 'utf8');
      expect(titlesOf(html)).toEqual([ page.title ]);
      expect(html).toContain(accountDeletionContent.blocks.join(''));
      expect(html).toContain('<a href="mailto:hasuidev@gmail.com">hasuidev@gmail.com</a>');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
