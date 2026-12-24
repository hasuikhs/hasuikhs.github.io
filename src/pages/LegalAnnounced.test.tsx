import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

import App from '../App';
import DOCUMENTS from '../content/legal/documents.json';
import PAGE_META from '../data/pageMeta.json';
import { allLegalDocs, legalContent, legalDoc, listedVersions } from '../lib/legal';
import { handOverRoutes, legalRoutes, staticMarkup } from '../../scripts/legal-docs';

// A revision announced and not yet in force (legal.json `upcoming`; content/legal/README.md, 개정을 공고하는 법):
// what the page makes of it, before its effective date and from that day on without a new build. Between revisions
// no document of the site is in that state, and the page (lib/legal legalDoc, pages/Legal) reads legal.json,
// documents.json and pageMeta.json itself, taking no list from a test. So this file swaps the three for the
// announcement state: the Yeoun privacy policy in force since 2026-12-25 with a made-up revision of 2027-02-01,
// announced on 2027-01-20. The build script reads the same mocked list (scripts/legal-docs.js requires legal.json),
// so its routes and served markup are the announcement state too.
// The policy's versions are named here, not read from the real list, and no other document announces anything: a
// version once in force keeps its file and its dated page, so these tests read the same after the real list moves on
// (they are not among the expectations to change on an effective date, content/legal/README.md).
// (A mock factory may name nothing from outside it but what starts with `mock`: the types too.)
type MockListing = { documents: Record<string, { versions: string[]; upcoming?: unknown }> };

jest.mock('../content/legal/legal.json', () => {
  const actual = jest.requireActual('../content/legal/legal.json');
  const settled = (app: MockListing) => ({
    ...app,
    documents: Object.fromEntries(Object.entries(app.documents).map(([ key, { upcoming, ...doc } ]) => [ key, doc ])),
  });
  const apps: Record<string, MockListing> = Object.fromEntries(
    Object.entries(actual.apps as Record<string, MockListing>).map(([ key, app ]) => [ key, settled(app) ]),
  );
  return {
    ...actual,
    apps: {
      ...apps,
      yeoun: {
        ...apps.yeoun,
        documents: {
          ...apps.yeoun.documents,
          privacy: {
            ...apps.yeoun.documents.privacy,
            versions: [ '2026-12-25', '2026-11-20', '2026-11-10' ],
            upcoming: { date: '2027-02-01', announced: '2027-01-20', notice: '2027-02-01.notice.md' },
          },
        },
      },
    },
  };
});

// documents.json with the made-up revision and its notice, rendered as the build renders them (scripts/legal-docs.js
// renderDocument and renderNotice: the date line and the notice have to name both dates).
jest.mock('../content/legal/documents.json', () => {
  const actual = jest.requireActual('../content/legal/documents.json');
  const { formatDate, renderDocument, renderNotice } = jest.requireActual('../../scripts/legal-docs');
  const { upcoming } = jest.requireMock('../content/legal/legal.json').apps.yeoun.documents.privacy;
  const [ effective, announced ] = [ upcoming.date, upcoming.announced ].map(formatDate);
  const revision = [
    '# 여운(Yeoun) 개인정보처리방침',
    '',
    `시행일: ${effective} (공고일: ${announced})`,
    '',
    '## 1. 개요',
    '',
    '테스트가 지어낸 개정본의 본문입니다.',
    '',
  ].join('\n');
  const notice = [
    `**[개인정보처리방침 개정 안내]** 이 개인정보처리방침은 ${effective}부터 개정본으로 바뀝니다(${announced} 공고).`,
    '',
    '주요 변경 내용',
    '',
    '1. 첫째로 바뀐 점을 적었습니다.',
    '2. 둘째로 바뀐 점을 적었습니다.',
    '3. 셋째로 바뀐 점을 적었습니다.',
    '4. 넷째로 바뀐 점을 적었습니다.',
    '',
    '수집하는 개인정보 항목과 서버로 보내는 정보는 늘지 않습니다.',
    '',
    '시행일 이후에도 서비스를 계속 이용하면 개정 방침에 동의한 것으로 봅니다.',
    '',
  ].join('\n');
  return {
    ...actual,
    yeoun: {
      ...actual.yeoun,
      privacy: {
        ...actual.yeoun.privacy,
        [upcoming.date]: {
          ...renderDocument(revision, upcoming.date, upcoming.announced),
          notice: renderNotice(notice, upcoming),
        },
      },
    },
  };
});

// pageMeta.json with the two entries an announcement adds (README): the revision's dated page, and the dated path
// the version in force moves to on the effective date, already titled as an earlier version.
jest.mock('../data/pageMeta.json', () => {
  const actual = jest.requireActual('../data/pageMeta.json');
  const { formatDate } = jest.requireActual('../../scripts/legal-docs');
  const { versions, upcoming } = jest.requireMock('../content/legal/legal.json').apps.yeoun.documents.privacy;
  const [ inForce ] = versions;
  const dated = (date: string, title: string, description: string) => ({
    ...actual.yeounPrivacy,
    path: `/yeoun/privacy/${date}/`,
    file: `yeoun/privacy/${date}/index.html`,
    title,
    description,
    noindex: true,
  });
  return {
    ...actual,
    [`yeounPrivacy-${upcoming.date}`]: dated(
      upcoming.date,
      `여운 개인정보처리방침 (${formatDate(upcoming.date)} 시행 예정)`,
      `${formatDate(upcoming.date)}부터 시행하는 여운 개인정보처리방침 개정본이에요. ${formatDate(upcoming.announced)}에 공고했어요.`,
    ),
    [`yeounPrivacy-${inForce}`]: dated(
      inForce,
      `여운 개인정보처리방침 (${formatDate(inForce)} 시행)`,
      `${formatDate(inForce)}부터 시행한 여운 개인정보처리방침의 이전 판이에요.`,
    ),
  };
});

// The dates the mocked list gives the revision (the first test checks them against it).
const ANNOUNCED = '2027-01-20';
const EFFECTIVE = '2027-02-01';
const ANNOUNCED_AT = new Date('2027-01-20T12:00:00+09:00');
const EFFECTIVE_AT = new Date('2027-02-01T00:00:00+09:00');

const PATH = '/yeoun/privacy/';
const REVISION = '/yeoun/privacy/2027-02-01/';
// The version in force under its own date: the path it moves to once the revision takes effect.
const REPLACED = '/yeoun/privacy/2026-12-25/';
const EARLIER = [ '/yeoun/privacy/2026-11-20/', '/yeoun/privacy/2026-11-10/' ] as const;

// Which version is in force follows today's date in Korea (lib/legal legalDoc). Every test runs on the day the
// revision was announced unless it says otherwise (setNow), whatever the machine's own date and zone.
const setNow = (instant: Date) => {
  jest.useFakeTimers('modern');
  jest.setSystemTime(instant);
};

// The same helpers as pages/Legal.test.tsx.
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

const announcement = () => screen.queryByRole('complementary', { name: '개인정보처리방침 개정 안내' });

// A link opens the next page at the top (App ScrollToTop); jsdom has no scrolling.
beforeEach(() => {
  jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  setNow(ANNOUNCED_AT);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  document.documentElement.removeAttribute('data-app');
});

test('the mocked list: the Yeoun privacy policy alone announces a revision, the made-up one with its notice', () => {
  expect(allLegalDocs(ANNOUNCED).flatMap((doc) => (doc.upcoming ? [ [ doc.app, doc.key, doc.upcoming.date, doc.upcoming.announced ] ] : [])))
    .toEqual([ [ 'yeoun', 'privacy', EFFECTIVE, ANNOUNCED ] ]);
  const revised = legalContent('yeoun', 'privacy', EFFECTIVE);
  expect(revised?.title).toBe('여운(Yeoun) 개인정보처리방침');
  expect(revised?.blocks[0]).toBe('<p>시행일: 2027년 2월 1일 (공고일: 2027년 1월 20일)</p>');
  expect(revised?.notice).toHaveLength(5);
  // The versions named in the mock are the real ones, as rendered: in force and before, they carry no notice.
  [ '2026-12-25', '2026-11-20', '2026-11-10' ].forEach((date) => {
    const version = legalContent('yeoun', 'privacy', date);
    expect({ date, title: version?.title }).toEqual({ date, title: '여운(Yeoun) 개인정보처리방침' });
    expect(version).not.toHaveProperty('notice');
  });
  expect(metaTitle(REVISION)).toBe('여운 개인정보처리방침 (2027년 2월 1일 시행 예정)');
  expect(metaTitle(REPLACED)).toBe('여운 개인정보처리방침 (2026년 12월 25일 시행)');
});

// Which version is in force follows today's date in Korea: the revision is the one to come until 2027-01-31 and
// the one in force from 2027-02-01, with legal.json unchanged.
describe('the document as of a day (lib/legal legalDoc)', () => {
  const rows = (today: string) => listedVersions(legalDoc('yeoun', 'privacy', today))
    .map(({ date, label, path, current, upcoming }) => ({ date, label, path, current, upcoming }));

  test.each([ ANNOUNCED, '2027-01-31' ])('on %s the revision is the version to come, under its date; 2026-12-25 is in force', (today) => {
    const doc = legalDoc('yeoun', 'privacy', today);
    expect(doc.upcoming).toEqual({
      date: EFFECTIVE,
      label: '2027년 2월 1일 시행 (예정)',
      path: REVISION,
      current: false,
      upcoming: true,
      announced: ANNOUNCED,
    });
    expect(doc.versions.map((version) => version.date)).toEqual([ '2026-12-25', '2026-11-20', '2026-11-10' ]);
    expect(rows(today)).toEqual([
      { date: EFFECTIVE, label: '2027년 2월 1일 시행 (예정)', path: REVISION, current: false, upcoming: true },
      { date: '2026-12-25', label: '2026년 12월 25일 시행 (현행)', path: PATH, current: true, upcoming: false },
      { date: '2026-11-20', label: '2026년 11월 20일 시행', path: EARLIER[0], current: false, upcoming: false },
      { date: '2026-11-10', label: '2026년 11월 10일 시행', path: EARLIER[1], current: false, upcoming: false },
    ]);
  });

  test.each([ EFFECTIVE, '2027-03-01' ])('from %s it is in force at the plain path, 2026-12-25 under its date, and nothing is announced', (today) => {
    const doc = legalDoc('yeoun', 'privacy', today);
    expect(doc.upcoming).toBeUndefined();
    expect(rows(today)).toEqual([
      { date: EFFECTIVE, label: '2027년 2월 1일 시행 (현행)', path: PATH, current: true, upcoming: false },
      { date: '2026-12-25', label: '2026년 12월 25일 시행', path: REPLACED, current: false, upcoming: false },
      { date: '2026-11-20', label: '2026년 11월 20일 시행', path: EARLIER[0], current: false, upcoming: false },
      { date: '2026-11-10', label: '2026년 11월 10일 시행', path: EARLIER[1], current: false, upcoming: false },
    ]);
  });

  test('the terms and 나날\'s policy do not change with the date', () => {
    [ '2027-01-31', EFFECTIVE, '2027-03-01' ].forEach((today) => {
      expect(legalDoc('yeoun', 'terms', today)).toEqual(legalDoc('yeoun', 'terms', ANNOUNCED));
      expect(legalDoc('nanal', 'privacy', today)).toEqual(legalDoc('nanal', 'privacy', ANNOUNCED));
    });
    expect(legalDoc('yeoun', 'terms', ANNOUNCED).upcoming).toBeUndefined();
    expect(legalDoc('nanal', 'privacy', ANNOUNCED).upcoming).toBeUndefined();
  });

  test('the routes the build serves: the revision under its date now, and the dated path 2026-12-25 moves to', () => {
    const routes = legalRoutes().filter((route) => route.app === 'yeoun' && route.key === 'privacy');
    expect(routes).toEqual([
      { app: 'yeoun', key: 'privacy', date: EFFECTIVE, current: false, upcoming: true, path: REVISION },
      { app: 'yeoun', key: 'privacy', date: '2026-12-25', current: true, upcoming: false, path: PATH },
      { app: 'yeoun', key: 'privacy', date: '2026-11-20', current: false, upcoming: false, path: EARLIER[0] },
      { app: 'yeoun', key: 'privacy', date: '2026-11-10', current: false, upcoming: false, path: EARLIER[1] },
    ]);
    expect(handOverRoutes()).toEqual([ { app: 'yeoun', key: 'privacy', date: '2026-12-25', path: REPLACED } ]);
    // The build draws the announcement state: the page agrees with it on any day before the effective date.
    [ ANNOUNCED, '2027-01-31' ].forEach((today) => expect(rows(today).map((row) => [ row.path, row.current, row.upcoming ]))
      .toEqual(routes.map((route) => [ route.path, route.current, route.upcoming ])));
    // Every path the page draws on either side of the effective date is a served route.
    const served = [ ...legalRoutes(), ...handOverRoutes() ].map((route) => route.path);
    [ ANNOUNCED, EFFECTIVE ].forEach((today) => rows(today).forEach((row) => expect(served).toContain(row.path)));
  });
});

// The page while the revision is announced: the announcement above the version in force, the revision under its
// date, and, from 2027-02-01 in Korea, the revision as the version in force without a new build.
describe('the page (pages/Legal)', () => {
  test.each([
    [ 'the day it was announced', ANNOUNCED_AT ],
    [ 'the last second before it takes effect in Korea', new Date('2027-01-31T23:59:59+09:00') ],
  ])('on %s the version in force opens with the announcement, the revision linked', (_when, instant) => {
    setNow(instant);
    renderAt(PATH);
    const aside = announcement() as HTMLElement;
    expect(aside).toBeInTheDocument();
    expect(within(aside).getByText('[개인정보처리방침 개정 안내]').tagName).toBe('STRONG');
    expect(aside).toHaveTextContent('이 개인정보처리방침은 2027년 2월 1일부터 개정본으로 바뀝니다(2027년 1월 20일 공고).');
    expect(aside).toHaveTextContent('주요 변경 내용');
    expect(within(aside).getAllByRole('listitem')).toHaveLength(4);
    expect(aside).toHaveTextContent('수집하는 개인정보 항목과 서버로 보내는 정보는 늘지 않습니다.');
    expect(aside).toHaveTextContent('시행일 이후에도 서비스를 계속 이용하면 개정 방침에 동의한 것으로 봅니다.');
    expect(within(aside).getAllByRole('link').map((link) => [ link.textContent, link.getAttribute('href') ]))
      .toEqual([ [ '개정본 보기', REVISION ] ]);
    // First in the page, outside the status slot (switching versions does not read it out again).
    const main = screen.getByRole('main');
    const status = within(main).getByRole('status');
    expect(aside.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(status).not.toContainElement(aside);
    expect(status).toBeEmptyDOMElement();
    expect(main).toHaveTextContent('시행일: 2026년 12월 25일 (공고일: 2026년 12월 18일)');
    expect(main).not.toHaveTextContent('테스트가 지어낸 개정본의 본문입니다.');
    expect(versionLinks()).toEqual([
      [ '2027년 2월 1일 시행 (예정)', REVISION, null ],
      [ '2026년 12월 25일 시행 (현행)', PATH, 'page' ],
      [ '2026년 11월 20일 시행', EARLIER[0], null ],
      [ '2026년 11월 10일 시행', EARLIER[1], null ],
    ]);
    expect(document.title).toBe('여운 개인정보처리방침');
  });

  test("'개정본 보기' opens the revision, which says from when it applies and links back to the version in force", () => {
    renderAt(PATH);
    fireEvent.click(within(announcement() as HTMLElement).getByRole('link', { name: '개정본 보기' }));
    expect(locationNow()).toBe(REVISION);
    expect(announcement()).not.toBeInTheDocument();
    const main = screen.getByRole('main');
    const notice = within(main).getByRole('status');
    expect(notice).toHaveTextContent(
      '시행 예정 판입니다. 2027년 2월 1일부터 시행하는 개정본이에요. 그 전까지는 2026년 12월 25일부터 시행하고 있는 현행 개인정보처리방침이 적용돼요. 현행 개인정보처리방침 보기',
    );
    expect(within(notice).getByText('시행 예정 판입니다.').tagName).toBe('STRONG');
    expect(main).toHaveTextContent('시행일: 2027년 2월 1일 (공고일: 2027년 1월 20일)');
    expect(main).toHaveTextContent('테스트가 지어낸 개정본의 본문입니다.');
    expect(versionLinks()).toEqual([
      [ '2027년 2월 1일 시행 (예정)', REVISION, 'page' ],
      [ '2026년 12월 25일 시행 (현행)', PATH, null ],
      [ '2026년 11월 20일 시행', EARLIER[0], null ],
      [ '2026년 11월 10일 시행', EARLIER[1], null ],
    ]);
    expect(document.title).toBe(metaTitle(REVISION));
    expect(document.title).toBe('여운 개인정보처리방침 (2027년 2월 1일 시행 예정)');

    fireEvent.click(within(notice).getByRole('link', { name: '현행 개인정보처리방침 보기' }));
    expect(locationNow()).toBe(PATH);
    expect(announcement()).toBeInTheDocument();
  });

  // The served HTML of the mocked state: the script reads the mocked list, and is handed the mocked documents (left
  // to itself it reads documents.json from the disk, where the made-up revision is not).
  test.each([ PATH, REVISION, ...EARLIER ])('the page draws the same main as the served HTML: %s', (path) => {
    renderAt(path);
    const holder = document.createElement('div');
    holder.innerHTML = staticMarkup(path, DOCUMENTS);
    expect(within(holder).getByRole('heading', { level: 1 })).toHaveTextContent('여운(Yeoun) 개인정보처리방침');
    expect(canonical(screen.getByRole('main'))).toBe(canonical(within(holder).getByRole('main')));
  });

  test('until then the version in force under its own date goes to the plain path, and the build holds no document there', () => {
    renderAt(REPLACED);
    expect(locationNow()).toBe(PATH);
    expect(announcement()).toBeInTheDocument();
    expect(staticMarkup(REPLACED, DOCUMENTS)).toBe('');
  });

  test('an earlier version still says so, with the revision listed first and no announcement', () => {
    renderAt(EARLIER[0]);
    expect(announcement()).not.toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      '이전 판입니다. 현행 개인정보처리방침은 2026년 12월 25일부터 시행하고 있어요. 현행 개인정보처리방침 보기',
    );
    expect(versionLinks()).toEqual([
      [ '2027년 2월 1일 시행 (예정)', REVISION, null ],
      [ '2026년 12월 25일 시행 (현행)', PATH, null ],
      [ '2026년 11월 20일 시행', EARLIER[0], 'page' ],
      [ '2026년 11월 10일 시행', EARLIER[1], null ],
    ]);
  });

  test('only the privacy policy in force carries it: not an earlier version, the terms, or 나날\'s policy', () => {
    [ ...EARLIER, '/yeoun/terms/', '/yeoun/terms/2026-11-10/', '/nanal/privacy/' ].forEach((path) => {
      const { unmount } = renderAt(path);
      expect({ path, announced: Boolean(announcement()) }).toEqual({ path, announced: false });
      expect(screen.queryByRole('link', { name: '개정본 보기' })).not.toBeInTheDocument();
      unmount();
    });
  });

  // The page takes the revision for the version in force from its effective date in Korea; legal.json and the
  // served HTML still hold the announcement until the version is moved (content/legal/README.md).
  describe('from 2027-02-01 00:00 in Korea, before anyone redeploys', () => {
    beforeEach(() => setNow(EFFECTIVE_AT));

    test('the plain path shows the revision as the version in force, with no announcement', () => {
      renderAt(PATH);
      expect(announcement()).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: '개정본 보기' })).not.toBeInTheDocument();
      const main = screen.getByRole('main');
      expect(within(main).getByRole('status')).toBeEmptyDOMElement();
      expect(main).toHaveTextContent('시행일: 2027년 2월 1일 (공고일: 2027년 1월 20일)');
      expect(main).toHaveTextContent('테스트가 지어낸 개정본의 본문입니다.');
      expect(versionLinks()).toEqual([
        [ '2027년 2월 1일 시행 (현행)', PATH, 'page' ],
        [ '2026년 12월 25일 시행', REPLACED, null ],
        [ '2026년 11월 20일 시행', EARLIER[0], null ],
        [ '2026년 11월 10일 시행', EARLIER[1], null ],
      ]);
      expect(document.title).toBe('여운 개인정보처리방침');
    });

    test('the version it replaced is an earlier version under its date, with its own title', () => {
      renderAt(REPLACED);
      expect(locationNow()).toBe(REPLACED);
      expect(announcement()).not.toBeInTheDocument();
      const notice = within(screen.getByRole('main')).getByRole('status');
      expect(notice).toHaveTextContent('이전 판입니다. 현행 개인정보처리방침은 2027년 2월 1일부터 시행하고 있어요. 현행 개인정보처리방침 보기');
      expect(within(notice).getByRole('link', { name: '현행 개인정보처리방침 보기' })).toHaveAttribute('href', PATH);
      expect(screen.getByRole('main')).toHaveTextContent('시행일: 2026년 12월 25일 (공고일: 2026년 12월 18일)');
      expect(versionLinks()).toEqual([
        [ '2027년 2월 1일 시행 (현행)', PATH, null ],
        [ '2026년 12월 25일 시행', REPLACED, 'page' ],
        [ '2026년 11월 20일 시행', EARLIER[0], null ],
        [ '2026년 11월 10일 시행', EARLIER[1], null ],
      ]);
      expect(document.title).toBe(metaTitle(REPLACED));
      expect(document.title).toBe('여운 개인정보처리방침 (2026년 12월 25일 시행)');
    });

    test('the revision under its own date goes to the plain path', () => {
      renderAt(REVISION);
      expect(locationNow()).toBe(PATH);
      expect(screen.getByRole('main')).toHaveTextContent('시행일: 2027년 2월 1일');
      expect(screen.queryByText('시행 예정 판입니다.')).not.toBeInTheDocument();
      expect(document.title).toBe('여운 개인정보처리방침');
    });

    test('the terms and 나날\'s policy carry no announcement and no version to come, as before', () => {
      [ '/yeoun/terms/', '/nanal/privacy/' ].forEach((path) => {
        const { unmount } = renderAt(path);
        expect({ path, announced: Boolean(screen.queryByRole('complementary')) }).toEqual({ path, announced: false });
        expect(screen.queryByRole('link', { name: /\(예정\)/ })).not.toBeInTheDocument();
        unmount();
      });
    });
  });
});
