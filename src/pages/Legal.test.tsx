import React from 'react';
import { readFileSync } from 'fs';
import path from 'path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

import App from '../App';
import { YEOUN } from '../data/apps';
import PAGE_META from '../data/pageMeta.json';
import { allLegalDocs, legalContent as anyContent, legalDoc as anyDoc, legalDocKeys, listedVersions } from '../lib/legal';
import type { LegalAppKey, LegalDocKey } from '../lib/legal';
import { legalRoutes, staticMarkup } from '../../scripts/legal-docs';

// Which version is in force follows legal.json, and today's date in Korea only while a revision is announced
// (lib/legal legalDoc). None is now: the Yeoun privacy policy's revision, announced on 2026-12-18, is in force since
// 2026-12-25 and listed so. Every test still runs on a named day, the day it took effect, unless it says otherwise
// (setNow), whatever the machine's own date.
const TODAY = '2026-12-25';
const EFFECTIVE_AT = new Date('2026-12-25T00:00:00+09:00');
const setNow = (instant: Date) => {
  jest.useFakeTimers('modern');
  jest.setSystemTime(instant);
};

// Yeoun's two documents (the describe block below); 나날's privacy policy has its own block further down.
const LEGAL_DOC_KEYS = legalDocKeys('yeoun');
const legalDoc = (key: LegalDocKey) => anyDoc('yeoun', key, TODAY);
const legalContent = (key: LegalDocKey, date: string) => anyContent('yeoun', key, date);

function LocationProbe() {
  const { pathname } = useLocation();
  return <output data-testid="location">{ pathname }</output>;
}

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={ [ path ] }>
    <App />
    <LocationProbe />
  </MemoryRouter>,
);

const locationNow = () => screen.getByTestId('location').textContent;
const metaTitle = (path: string) => Object.values(PAGE_META).find((page) => 'path' in page && page.path === path)?.title;

// The version links as [text, href, aria-current].
const versionLinks = () => within(screen.getByRole('group', { name: '시행일' })).getAllByRole('link')
  .map((link) => [ link.textContent, link.getAttribute('href'), link.getAttribute('aria-current') ]);

// A node as markup with its attributes sorted (React and the build script write them in different orders).
const canonical = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE) {
    return JSON.stringify(node.textContent);
  }
  if (!(node instanceof Element)) {
    return '';
  }
  const attrs = Array.from(node.attributes).map((attr) => `${attr.name}=${JSON.stringify(attr.value)}`).sort();
  return `<${[ node.localName, ...attrs ].join(' ')}>${Array.from(node.childNodes).map(canonical).join('')}</${node.localName}>`;
};

// A link opens the next page at the top (App ScrollToTop); jsdom has no scrolling.
beforeEach(() => {
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  setNow(EFFECTIVE_AT);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const NAMES = { terms: '이용약관', privacy: '개인정보처리방침' } as const;

// Each Yeoun document's versions, the one in force first: its date, and the two dates its own first line gives.
const VERSIONS: Record<LegalDocKey, { date: string; effective: string; announced: string }[]> = {
  terms: [
    { date: '2026-11-20', effective: '2026년 11월 20일', announced: '2026년 11월 13일' },
    { date: '2026-11-10', effective: '2026년 11월 10일', announced: '2026년 11월 3일' },
  ],
  privacy: [
    { date: '2026-12-25', effective: '2026년 12월 25일', announced: '2026년 12월 18일' },
    { date: '2026-11-20', effective: '2026년 11월 20일', announced: '2026년 11월 13일' },
    { date: '2026-11-10', effective: '2026년 11월 10일', announced: '2026년 11월 3일' },
  ],
};

test('the version shown is drawn as the selected one, the others as links', () => {
  const css = readFileSync(path.join(__dirname, '..', 'styles', 'legal.css'), 'utf8');
  expect(css).toMatch(/\.legal-doc__versions a \{[^}]*border: 1px solid var\(--line\);[^}]*color: var\(--brand-text\);/);
  expect(css).toMatch(/\.legal-doc__versions a\[aria-current='page'\] \{[^}]*border-color: var\(--brand\);[^}]*background: var\(--paper-deep\);[^}]*color: var\(--fg\);/);
  expect(css).not.toMatch(/legal-doc__select/);
});

describe.each(LEGAL_DOC_KEYS)('%s', (key) => {
  const doc = legalDoc(key);
  const [ current, ...earlier ] = doc.versions;
  const [ previous ] = earlier;
  const other = legalDoc(key === 'terms' ? 'privacy' : 'terms');
  const title = legalContent(key, current.date)?.title ?? '';
  const rows = VERSIONS[key];
  const row = (date: string) => rows.find((candidate) => candidate.date === date) as (typeof rows)[number];
  // A version's own first line, and the version links with the one at `shown` marked as the page shown. Nothing is
  // announced, so no version to come heads the list.
  const dateLine = (date: string) => `시행일: ${row(date).effective} (공고일: ${row(date).announced})`;
  const linksShowing = (shown: string) => rows.map(({ date, effective }, i) => {
    const at = i === 0 ? doc.path : `${doc.path}${date}/`;
    return [ `${effective} 시행${i === 0 ? ' (현행)' : ''}`, at, at === shown ? 'page' : null ];
  });

  test('the plain path shows the version in force, with or without the trailing slash', () => {
    expect(doc.upcoming).toBeUndefined();
    expect(doc.versions.map((version) => version.date)).toEqual(rows.map((version) => version.date));
    [ doc.path, doc.path.replace(/\/$/, '') ].forEach((path) => {
      const { unmount } = renderAt(path);
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
      expect(versionLinks()).toEqual(linksShowing(current.path));
      expect(screen.queryByText('이전 판입니다.')).not.toBeInTheDocument();
      expect(screen.getByRole('main')).toHaveTextContent(dateLine(current.date));
      expect(document.title).toBe(metaTitle(doc.path));
      expect(document.title).toBe(`여운 ${NAMES[key]}`);
      unmount();
    });
  });

  test.each(earlier.map((version) => [ version.path, version ] as const))(
    'an earlier version says so at the top and links to the version in force: %s',
    (_path, version) => {
      renderAt(version.path);
      const main = screen.getByRole('main');
      // A status region (read out when the selector switches to this version), first in the page.
      const notice = within(main).getByRole('status');
      expect(notice).toHaveTextContent(
        `이전 판입니다. 현행 ${NAMES[key]}은 ${rows[0].effective}부터 시행하고 있어요. 현행 ${NAMES[key]} 보기`,
      );
      expect(within(notice).getByText('이전 판입니다.').tagName).toBe('STRONG');
      expect(within(notice).getByRole('link', { name: `현행 ${NAMES[key]} 보기` })).toHaveAttribute('href', current.path);
      const heading = within(main).getByRole('heading', { level: 1 });
      expect(notice.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(versionLinks()).toEqual(linksShowing(version.path));
      expect(main).toHaveTextContent(dateLine(version.date));
      expect(document.title).toBe(metaTitle(version.path));
      expect(document.title).toBe(`여운 ${NAMES[key]} (${row(version.date).effective} 시행)`);
    },
  );

  test('the versions are a labelled group of links that switch by route and keep focus; arrow keys do nothing', () => {
    renderAt(doc.path);
    // No select any more: arrowing through its options switched the version on every key.
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    const group = screen.getByRole('group', { name: '시행일' });
    const links = within(group).getAllByRole('link');
    const toCurrent = within(group).getByRole('link', { name: `${rows[0].effective} 시행 (현행)` });
    const toPrevious = within(group).getByRole('link', { name: `${rows[1].effective} 시행` });

    toCurrent.focus();
    fireEvent.keyDown(toCurrent, { key: 'ArrowDown' });
    fireEvent.keyDown(toCurrent, { key: 'ArrowRight' });
    expect(locationNow()).toBe(current.path);

    toPrevious.focus();
    fireEvent.click(toPrevious);
    expect(locationNow()).toBe(previous.path);
    expect(screen.getByText('이전 판입니다.')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent(dateLine(previous.date));
    // Same elements, the clicked one still focused and now the current page: the page stays mounted.
    expect(within(screen.getByRole('group', { name: '시행일' })).getAllByRole('link')).toEqual(links);
    expect(toPrevious).toHaveFocus();
    expect(toPrevious).toHaveAttribute('aria-current', 'page');
    expect(toCurrent).not.toHaveAttribute('aria-current');
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);

    toCurrent.focus();
    fireEvent.click(toCurrent);
    expect(locationNow()).toBe(current.path);
    expect(screen.queryByText('이전 판입니다.')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent(dateLine(current.date));
    expect(toCurrent).toHaveFocus();
    expect(toCurrent).toHaveAttribute('aria-current', 'page');
  });

  test.each(doc.versions.map((version) => [ version.path ] as const))(
    'the page draws the same main as the served HTML, so nothing moves when the script starts: %s',
    (path) => {
      renderAt(path);
      // The served HTML, left out of the document (its ids would clash with the page's).
      const holder = document.createElement('div');
      holder.innerHTML = staticMarkup(path);
      const served = within(holder);
      const page = screen.getByRole('main');
      // The version links first (a readable diff when they drift), then everything under the header.
      expect(canonical(within(page).getByRole('group', { name: '시행일' }))).toBe(canonical(served.getByRole('group')));
      expect(canonical(page)).toBe(canonical(served.getByRole('main')));
    },
  );

  test('a date that is not a version, or a deeper path, is not found', () => {
    [ `${doc.path}2025-01-01`, `${doc.path}2026-11-11/`, `${doc.path}latest`, `${previous.path}extra` ].forEach((path) => {
      const { unmount } = renderAt(path);
      expect(screen.getByRole('heading', { level: 1, name: '페이지를 찾을 수 없어요' })).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: '시행일' })).not.toBeInTheDocument();
      expect(document.title).toBe(PAGE_META.notFound.title);
      unmount();
    });
  });

  test("the version in force under its own date goes to the plain path", () => {
    renderAt(`${doc.path}${current.date}/`);
    expect(locationNow()).toBe(current.path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });

  test('links to the other document and back to the app page, under the site header and footer', () => {
    renderAt(doc.path);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: '여운 소개' })).toHaveAttribute('href', '/yeoun/');
    expect(within(header).queryByRole('navigation')).not.toBeInTheDocument();
    expect(within(header).getByRole('button', { name: /모드로 보기/ })).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: `${NAMES[key === 'terms' ? 'privacy' : 'terms']} 보기` }))
      .toHaveAttribute('href', other.path);
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: '이용약관' })).toHaveAttribute('href', '/yeoun/terms/');
    expect(within(footer).getByRole('link', { name: '개인정보처리방침' })).toHaveAttribute('href', '/yeoun/privacy/');
    expect(screen.getByRole('link', { name: '본문으로 건너뛰기' })).toHaveAttribute('href', '#main');
    expect(main).toHaveAttribute('id', 'main');

    fireEvent.click(within(main).getByRole('link', { name: `${NAMES[key === 'terms' ? 'privacy' : 'terms']} 보기` }));
    expect(locationNow()).toBe(other.path);
    expect(screen.getByRole('heading', { level: 1, name: legalContent(other.key, other.versions[0].date)?.title })).toBeInTheDocument();
  });

  test.each(doc.versions.map((version) => [ version.path, version ] as const))(
    'the document is semantic HTML, the same the served HTML holds: %s',
    (_path, version) => {
      renderAt(version.path);
      const main = screen.getByRole('main');
      const article = within(main).getByRole('article');
      expect(within(article).getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(within(article).getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(10);
      const lists = within(article).getAllByRole('list');
      // The terms number their clauses (제4조 제1항); the privacy policy uses bullets only.
      expect(lists.some((list) => list.tagName === 'OL')).toBe(key === 'terms');
      expect(lists.some((list) => list.tagName === 'UL')).toBe(true);
      expect(within(article).getAllByRole('listitem').length).toBeGreaterThan(5);
      expect(within(article).getAllByRole('link', { name: 'hasuidev@gmail.com' })[0]).toHaveAttribute('href', 'mailto:hasuidev@gmail.com');
      expect(article.textContent).not.toMatch(/\*\*|(^|\n)#/);
      // Exactly the blocks rendered at build time, which copy-routes also writes into the served HTML.
      expect(article.innerHTML).toContain(legalContent(key, version.date)?.blocks.join(''));
    },
  );
});

test("the privacy policy's processor table keeps its headers", () => {
  renderAt('/yeoun/privacy/');
  const table = screen.getByRole('table');
  [ '국가', '항목', '목적', '보유 기간' ].forEach((name) => expect(within(table).getByRole('columnheader', { name })).toBeInTheDocument());
  expect(within(table).getByRole('rowheader', { name: 'Railway Corp. (서버 호스팅)' })).toBeInTheDocument();
  expect(within(table).getAllByRole('row')).toHaveLength(5);
  // On phones the header row is hidden and each cell shows its column's name: the first column too.
  within(table).getAllByRole('rowheader').forEach((th) => expect(th).toHaveAttribute('data-label', '수탁·이전받는 자'));
});

test('the footer opens the documents in place, on every page, and nothing links to Notion any more', () => {
  expect(JSON.stringify(YEOUN)).not.toMatch(/notion/i);
  [ '/', '/yeoun', '/nope' ].forEach((path) => {
    const { unmount } = renderAt(path);
    // The hub and the 404 belong to the whole site (two apps), so their footers name the app before each document.
    const hub = path === '/' || path === '/nope';
    const name = (label: string) => (hub ? `여운 ${label}` : label);
    const footer = screen.getByRole('contentinfo');
    const terms = within(footer).getByRole('link', { name: name('이용약관') });
    expect(terms).toHaveAttribute('href', '/yeoun/terms/');
    expect(terms).not.toHaveAttribute('target');
    expect(within(footer).getByRole('link', { name: name('개인정보처리방침') })).toHaveAttribute('href', '/yeoun/privacy/');
    expect(within(footer).getByRole('link', { name: name('계정 삭제') })).toHaveAttribute('href', '/yeoun/account-deletion/');
    expect(within(footer).getByRole('link', { name: /문의하기/ })).toHaveAttribute('href', 'mailto:hasuidev@gmail.com');
    // In this order: the two documents, then deleting the account, (on the hub, 나날's privacy policy,) then the contact.
    expect(within(footer).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/yeoun/privacy/',
      '/yeoun/terms/',
      '/yeoun/account-deletion/',
      ...(hub ? [ '/nanal/privacy/' ] : []),
      'mailto:hasuidev@gmail.com',
    ]);
    expect(document.body.innerHTML).not.toMatch(/notion/i);
    unmount();
  });
  renderAt('/yeoun');
  fireEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: '개인정보처리방침' }));
  expect(locationNow()).toBe('/yeoun/privacy/');
  expect(screen.getByRole('heading', { level: 1, name: '여운(Yeoun) 개인정보처리방침' })).toBeInTheDocument();
});

test('the legal pages draw no app version number and no developer handle', () => {
  const version = /(^|[^\d.])\d{1,2}\.\d{1,2}\.\d{1,3}(?![\d.])|버전 ?\d|새 버전/;
  allLegalDocs(TODAY).flatMap(listedVersions).forEach(({ path }) => {
    const { unmount } = renderAt(path);
    expect(document.body.textContent).not.toMatch(version);
    expect(document.body.textContent).not.toMatch(/khasui|1인 개발자/);
    expect(document.title).not.toMatch(version);
    unmount();
  });
});

// The site shows no developer name, with one exception the privacy policy has to carry: the name of its
// officer (개인정보 보호책임자), kept as the app's text has it (content/legal/README.md).
const OFFICER_NAME = '김한석';
const countIn = (text: string | null) => (text ?? '').split(OFFICER_NAME).length - 1;

test.each(legalRoutes().map((route) => [ route.path, route ] as const))(
  "the developer's name shows once on the privacy policy and never on the terms, page and served HTML alike: %s",
  (_path, { key, path }) => {
    const expected = key === 'privacy' ? 1 : 0;
    renderAt(path);
    expect({ page: countIn(document.body.textContent), served: countIn(staticMarkup(path)) })
      .toEqual({ page: expected, served: expected });
    expect(document.title).not.toContain(OFFICER_NAME);
  },
);

// Section 11 in Yeoun's policy, 12 in 나날's (which adds one on the ad SDK's automatic collection).
const OFFICER_HEADINGS: Record<LegalAppKey, string> = { yeoun: '<h2>11. 개인정보 보호책임자</h2>', nanal: '<h2>12. 개인정보 보호책임자</h2>' };

test.each(allLegalDocs(TODAY).filter((doc) => doc.key === 'privacy').flatMap((doc) => listedVersions(doc).map((version) => [ doc.app, version.date ] as const)))(
  'in the %s privacy policy of %s the name is the officer, the list right under its heading',
  (app, date) => {
    const blocks = anyContent(app, 'privacy', date)?.blocks ?? [];
    const named = blocks.flatMap((block, i) => (block.includes(OFFICER_NAME) ? [ [ blocks[i - 1], block ] ] : []));
    expect(named).toEqual([
      [ OFFICER_HEADINGS[app], expect.stringMatching(new RegExp(`^<ul><li>성명: ${OFFICER_NAME}</li>`)) ],
    ]);
  },
);

test("the developer's name is on no other page, title or description", () => {
  [ '/', '/yeoun', '/nanal', '/yeoun/account-deletion/', '/nope' ].forEach((path) => {
    const { unmount } = renderAt(path);
    expect({ path, page: countIn(document.body.textContent) }).toEqual({ path, page: 0 });
    unmount();
  });
  expect(countIn(JSON.stringify(PAGE_META))).toBe(0);
});

// The Yeoun privacy policy's revision of 2026-12-25 (announced on 2026-12-18): at the front of legal.json `versions`
// since that day, so the version in force at the plain path, with the announcement gone and the version it replaced
// under its date. While it was announced (`upcoming`) the page headed the version in force with the announcement and,
// from 2026-12-25 00:00 in Korea, took the revision for the version in force on its own; the page reads legal.json
// itself, where nothing is announced now, so neither is drawn here: pages/LegalAnnounced.test.tsx draws both, with
// the file mocked into the announcement state. What the build serves for an announced revision is checked on fake
// data in lib/legalDocs.test.ts.
describe('the Yeoun privacy policy since its 2026-12-25 revision took effect', () => {
  const PATH = '/yeoun/privacy/';
  const REVISION = '/yeoun/privacy/2026-12-25/';
  const REPLACED = '/yeoun/privacy/2026-11-20/';
  const EARLIER = '/yeoun/privacy/2026-11-10/';
  const announcement = () => screen.queryByRole('complementary', { name: '개인정보처리방침 개정 안내' });

  test.each([
    [ 'the first second it is in force in Korea', EFFECTIVE_AT ],
    [ 'a later day', new Date('2027-03-01T12:00:00+09:00') ],
  ])('on %s the plain path shows the revision as the version in force, with no announcement', (_when, instant) => {
    setNow(instant);
    renderAt(PATH);
    expect(announcement()).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '개정본 보기' })).not.toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByRole('status')).toBeEmptyDOMElement();
    expect(main).toHaveTextContent('시행일: 2026년 12월 25일 (공고일: 2026년 12월 18일)');
    expect(main).toHaveTextContent('캘린더 권한 철회');
    expect(versionLinks()).toEqual([
      [ '2026년 12월 25일 시행 (현행)', PATH, 'page' ],
      [ '2026년 11월 20일 시행', REPLACED, null ],
      [ '2026년 11월 10일 시행', EARLIER, null ],
    ]);
    expect(document.title).toBe('여운 개인정보처리방침');
  });

  test('the version it replaced is an earlier version under its date, with its own title', () => {
    renderAt(REPLACED);
    expect(locationNow()).toBe(REPLACED);
    expect(announcement()).not.toBeInTheDocument();
    const notice = within(screen.getByRole('main')).getByRole('status');
    expect(notice).toHaveTextContent('이전 판입니다. 현행 개인정보처리방침은 2026년 12월 25일부터 시행하고 있어요. 현행 개인정보처리방침 보기');
    expect(within(notice).getByRole('link', { name: '현행 개인정보처리방침 보기' })).toHaveAttribute('href', PATH);
    expect(screen.getByRole('main')).toHaveTextContent('시행일: 2026년 11월 20일 (공고일: 2026년 11월 13일)');
    expect(screen.getByRole('main')).not.toHaveTextContent('캘린더 권한 철회');
    expect(versionLinks()).toEqual([
      [ '2026년 12월 25일 시행 (현행)', PATH, null ],
      [ '2026년 11월 20일 시행', REPLACED, 'page' ],
      [ '2026년 11월 10일 시행', EARLIER, null ],
    ]);
    expect(document.title).toBe(metaTitle(REPLACED));
    expect(document.title).toBe('여운 개인정보처리방침 (2026년 11월 20일 시행)');

    fireEvent.click(within(notice).getByRole('link', { name: '현행 개인정보처리방침 보기' }));
    expect(locationNow()).toBe(PATH);
    expect(screen.getByRole('main')).toHaveTextContent('시행일: 2026년 12월 25일 (공고일: 2026년 12월 18일)');
  });

  test('the revision under its own date goes to the plain path', () => {
    renderAt(REVISION);
    expect(locationNow()).toBe(PATH);
    expect(screen.getByRole('main')).toHaveTextContent('시행일: 2026년 12월 25일');
    expect(screen.queryByText('시행 예정 판입니다.')).not.toBeInTheDocument();
    expect(document.title).toBe('여운 개인정보처리방침');
  });

  test("the developer's name still shows once on each version", () => {
    [ PATH, REPLACED, EARLIER ].forEach((path) => {
      const { unmount } = renderAt(path);
      expect({ path, page: countIn(document.body.textContent) }).toEqual({ path, page: 1 });
      unmount();
    });
  });

  test('the terms are untouched by it: in force since 2026-11-20, with nothing announced', () => {
    renderAt('/yeoun/terms/');
    expect(announcement()).not.toBeInTheDocument();
    expect(versionLinks()).toEqual([
      [ '2026년 11월 20일 시행 (현행)', '/yeoun/terms/', 'page' ],
      [ '2026년 11월 10일 시행', '/yeoun/terms/2026-11-10/', null ],
    ]);
  });

  test('no legal page carries an announcement, a link to a revision or a version to come', () => {
    [ PATH, REPLACED, EARLIER, '/yeoun/terms/', '/yeoun/terms/2026-11-10/', '/nanal/privacy/' ].forEach((path) => {
      const { unmount } = renderAt(path);
      expect({ path, announced: Boolean(screen.queryByRole('complementary')) }).toEqual({ path, announced: false });
      expect(screen.queryByRole('link', { name: '개정본 보기' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /\(예정\)/ })).not.toBeInTheDocument();
      expect(screen.queryByText('시행 예정 판입니다.')).not.toBeInTheDocument();
      unmount();
    });
    document.documentElement.removeAttribute('data-app');
  });

  // The announcement's own style stays for the next revision to announce.
  test("an announcement is drawn in the site's colours, like the notice", () => {
    const css = readFileSync(path.join(__dirname, '..', 'styles', 'legal.css'), 'utf8');
    const rule = css.match(/\.legal-announce \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/border-left: 3px solid var\(--brand\);/);
    expect(rule).toMatch(/background: var\(--paper-deep\);/);
    expect(css).not.toMatch(/nanal/i);
  });
});

// 나날's privacy policy (src/content/legal/nanal/privacy): the same page as Yeoun's documents, for an app with one
// document and, so far, one version.
describe('나날 privacy policy', () => {
  const PATH = '/nanal/privacy/';
  const doc = anyDoc('nanal', 'privacy');
  const [ current ] = doc.versions;
  const content = anyContent('nanal', 'privacy', current.date);

  afterEach(() => {
    document.documentElement.removeAttribute('data-app');
  });

  test('the plain path shows the version in force, with or without the trailing slash, under its served title', () => {
    expect(doc.path).toBe(PATH);
    [ PATH, PATH.replace(/\/$/, '') ].forEach((path) => {
      const { unmount } = renderAt(path);
      expect(screen.getByRole('heading', { level: 1, name: '나날 개인정보처리방침' })).toBeInTheDocument();
      expect(versionLinks()).toEqual([ [ '2026년 12월 1일 시행 (현행)', PATH, 'page' ] ]);
      expect(screen.queryByText('이전 판입니다.')).not.toBeInTheDocument();
      expect(screen.getByRole('main')).toHaveTextContent('시행일: 2026년 12월 1일');
      expect(document.title).toBe(metaTitle(PATH));
      expect(document.title).toBe('나날 개인정보처리방침');
      unmount();
    });
  });

  test('the version in force under its own date goes to the plain path; any other date or deeper path is not found', () => {
    const { unmount } = renderAt(`${PATH}2026-12-01/`);
    expect(locationNow()).toBe(PATH);
    expect(screen.getByRole('heading', { level: 1, name: '나날 개인정보처리방침' })).toBeInTheDocument();
    unmount();
    [ `${PATH}2026-11-20`, `${PATH}latest`, `${PATH}2026-12-01/extra`, '/nanal/terms', '/nanal/account-deletion' ].forEach((path) => {
      const view = renderAt(path);
      expect(screen.getByRole('heading', { level: 1, name: '페이지를 찾을 수 없어요' })).toBeInTheDocument();
      view.unmount();
    });
  });

  test('the page draws the same main as the served HTML, so nothing moves when the script starts', () => {
    renderAt(PATH);
    const holder = document.createElement('div');
    holder.innerHTML = staticMarkup(PATH);
    const served = within(holder);
    const page = screen.getByRole('main');
    expect(canonical(within(page).getByRole('group', { name: '시행일' }))).toBe(canonical(served.getByRole('group')));
    expect(canonical(page)).toBe(canonical(served.getByRole('main')));
  });

  test('goes back to the 나날 page, links to no other document, and its footer lists 나날\'s policy and the contact only', () => {
    renderAt(PATH);
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: '나날 소개' })).toHaveAttribute('href', '/nanal/');
    expect(within(header).getByRole('button', { name: /모드로 보기/ })).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).queryByRole('link', { name: /보기$/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/yeoun'))).toEqual([]);
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getAllByRole('link').map((link) => [ link.textContent, link.getAttribute('href') ])).toEqual([
      [ '개인정보처리방침', PATH ],
      [ '문의하기 · hasuidev@gmail.com', 'mailto:hasuidev@gmail.com' ],
    ]);

    fireEvent.click(within(header).getByRole('link', { name: '나날 소개' }));
    expect(locationNow()).toBe('/nanal/');
  });

  // The legal pages keep the site's own look: 나날's palette (Ink & Pine) is its intro page's alone.
  test('is drawn in the site\'s palette, not 나날\'s', () => {
    document.documentElement.setAttribute('data-app', 'nanal');
    renderAt(PATH);
    expect(document.documentElement).not.toHaveAttribute('data-app');
  });

  test('the document is semantic HTML, the same the served HTML holds', () => {
    renderAt(PATH);
    const article = within(screen.getByRole('main')).getByRole('article');
    expect(within(article).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(article).getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      '1. 개요 — 기기 안에서만 처리하는 앱',
      '2. 처리하는 개인정보 항목 및 수집 방법',
      '3. 개인정보의 이용 목적',
      '4. 개인정보의 보유 및 이용 기간',
      '5. 개인정보의 제3자 제공 및 처리위탁',
      '6. 광고 SDK의 정보 수집과 국외 이전',
      '7. 개인정보의 파기',
      '8. 이용자의 권리와 행사 방법',
      '9. 안전성 확보 조치',
      '10. 자동 수집 장치의 설치\u2060·운영 및 거부',
      '11. 아동의 개인정보',
      '12. 개인정보 보호책임자',
      '13. 방침의 변경',
    ]);
    const lists = within(article).getAllByRole('list');
    expect(lists.some((list) => list.tagName === 'OL')).toBe(false);
    expect(within(article).getAllByRole('link', { name: 'hasuidev@gmail.com' })[0]).toHaveAttribute('href', 'mailto:hasuidev@gmail.com');
    expect(article.textContent).not.toMatch(/\*\*|(^|\n)#/);
    expect(article.innerHTML).toContain(content?.blocks.join(''));
  });

  test('the ad SDK table names Google LLC, its country, the items, the purpose and how long', () => {
    renderAt(PATH);
    const table = screen.getByRole('table');
    [ '국가', '항목', '목적', '보유 기간' ].forEach((name) => expect(within(table).getByRole('columnheader', { name })).toBeInTheDocument());
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    const row = within(table).getByRole('rowheader', { name: 'Google LLC (Google Mobile Ads, AdMob)' });
    expect(row).toHaveAttribute('data-label', '이전받는 자');
    expect(table).toHaveTextContent('미국');
    expect(table).toHaveTextContent('광고 ID');
  });
});
