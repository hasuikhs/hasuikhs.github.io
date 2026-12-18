import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

import LEGAL from '../content/legal/legal.json';
import {
  ACCOUNT_DELETION_OUTPUT,
  CONTENT_DIR,
  OUTPUT,
  buildAccountDeletion,
  buildDocuments,
  checkNotYetInForce,
  fill as scriptFill,
  formatDate as scriptFormatDate,
  handOverRoutes,
  joinDots as scriptJoinDots,
  kstIsoToday as scriptKstIsoToday,
  legalRoutes,
  listedVersions as scriptListedVersions,
  renderDocument,
  renderGuide,
  renderNotice,
  serialize,
  staticMarkup,
  versionLabel,
  versionPath,
} from '../../scripts/legal-docs';
import {
  LEGAL_APP_KEYS,
  accountDeletion,
  accountDeletionContent as guideOf,
  allLegalDocs,
  fill,
  formatDate,
  legalContent,
  legalDoc,
  legalDocKeys,
  listedVersions,
} from './legal';
import type { LegalAppKey, LegalDocKey } from './legal';
import { kstIsoToday } from './kstDate';
import { joinDots } from './text';

// The day the revised Yeoun privacy policy was announced, and the day it takes effect (legal.json `upcoming`).
// The tests name the day they mean: which version is in force follows the date.
const ANNOUNCED = '2026-12-18';
const EFFECTIVE = '2026-12-25';

// legal.json as the build script reads it: each app with its documents and, for Yeoun, its account deletion guide.
type UpcomingSource = { date: string; announced: string; notice: string };
type DocSource = { name: string; path: string; versions: string[]; upcoming?: UpcomingSource };
type AppSource = { documents: Partial<Record<LegalDocKey, DocSource>>; accountDeletion?: { name: string; path: string; source: string } };
const APPS: Record<LegalAppKey, AppSource> = LEGAL.apps;
const source = (app: LegalAppKey, key: LegalDocKey) => APPS[app].documents[key] as DocSource;
const ACCOUNT_DELETION = accountDeletion('yeoun') as NonNullable<ReturnType<typeof accountDeletion>>;
const accountDeletionContent = guideOf('yeoun') as NonNullable<ReturnType<typeof guideOf>>;

// The served markup as a DOM.
const served = (sitePath: string) => {
  const holder = document.createElement('div');
  holder.innerHTML = staticMarkup(sitePath);
  return holder;
};

describe('documents.json', () => {
  test('is the rendering of the .md files legal.json lists (run `yarn legal` after changing them)', () => {
    expect(readFileSync(OUTPUT, 'utf8')).toBe(serialize(buildDocuments()));
  });

  test('holds every listed version of every document, and the folders hold nothing else', () => {
    LEGAL_APP_KEYS.forEach((app) => {
      // An app's folder holds its documents' folders (and Yeoun's account deletion guide), nothing else.
      const guide = APPS[app].accountDeletion;
      expect(readdirSync(path.join(CONTENT_DIR, app)).sort())
        .toEqual([ ...legalDocKeys(app), ...(guide ? [ guide.source ] : []) ].sort());
      legalDocKeys(app).forEach((key) => {
        const { versions, upcoming } = source(app, key);
        const files = readdirSync(path.join(CONTENT_DIR, app, key)).sort();
        expect(files).toEqual([ ...scriptListedVersions(source(app, key)).map((date) => `${date}.md`), ...(upcoming ? [ upcoming.notice ] : []) ].sort());
        versions.forEach((date) => expect(legalContent(app, key, date)).toBeDefined());
        // Only the announced version carries a notice.
        versions.forEach((date) => expect(legalContent(app, key, date)?.notice).toBeUndefined());
        (upcoming ? [ upcoming.date ] : []).forEach((date) => expect(legalContent(app, key, date)?.notice?.length).toBeGreaterThan(0));
      });
    });
    // The content folder holds the apps' folders and the registry and its renderings, nothing else.
    expect(readdirSync(CONTENT_DIR).sort())
      .toEqual([ ...LEGAL_APP_KEYS, 'README.md', 'account-deletion.json', 'documents.json', 'legal.json' ].sort());
  });

  test('two apps: Yeoun with its terms and privacy policy, 나날 with its privacy policy alone', () => {
    expect(LEGAL_APP_KEYS).toEqual([ 'yeoun', 'nanal' ]);
    expect(legalDocKeys('yeoun')).toEqual([ 'terms', 'privacy' ]);
    expect(legalDocKeys('nanal')).toEqual([ 'privacy' ]);
    expect(() => legalDoc('nanal', 'terms')).toThrow(/nanal has no terms/);
    expect(legalContent('nanal', 'terms', '2026-12-01')).toBeUndefined();
  });

  test('two Yeoun documents, each in force since 2026-11-20 with the 2026-11-10 version before it', () => {
    legalDocKeys('yeoun').forEach((key) => expect(source('yeoun', key).versions).toEqual([ '2026-11-20', '2026-11-10' ]));
    expect(legalContent('yeoun', 'terms', '2026-11-20')?.title).toBe('여운(Yeoun) 이용약관');
    expect(legalContent('yeoun', 'privacy', '2026-11-20')?.title).toBe('여운(Yeoun) 개인정보처리방침');
  });

  test('the Yeoun privacy policy announces its 2026-12-25 revision (on 2026-12-18); the terms announce none', () => {
    expect(source('yeoun', 'privacy').upcoming).toEqual({ date: EFFECTIVE, announced: ANNOUNCED, notice: '2026-12-25.notice.md' });
    expect(source('yeoun', 'terms').upcoming).toBeUndefined();
    expect(source('nanal', 'privacy').upcoming).toBeUndefined();
    const revised = legalContent('yeoun', 'privacy', EFFECTIVE);
    expect(revised?.title).toBe('여운(Yeoun) 개인정보처리방침');
    expect(revised?.blocks[0]).toBe('<p>시행일: 2026년 12월 25일 (공고일: 2026년 12월 18일)</p>');
    // The revision itself: calendar access, in the list of what the app touches only when asked.
    expect(revised?.blocks.join('')).toContain('카메라\u2060·사진\u2060·캘린더 접근은 다음 경우에 한합니다.');
  });

  test('the notice is the announcement as written: lead, the four changes, and the closing sentences', () => {
    const notice = legalContent('yeoun', 'privacy', EFFECTIVE)?.notice ?? [];
    const holder = document.createElement('div');
    holder.innerHTML = notice.join('');
    const text = (holder.textContent ?? '').replace(/\u2060/g, '');
    expect(holder.querySelector('p strong')?.textContent).toBe('[개인정보처리방침 개정 안내]');
    expect(text).toContain('이 개인정보처리방침은 2026년 12월 25일부터 개정본으로 바뀝니다(2026년 12월 18일 공고).');
    expect(text).toContain('주요 변경 내용');
    expect(holder.querySelectorAll('ol > li')).toHaveLength(4);
    expect(text).toContain('수집하는 개인정보 항목과 서버로 보내는 정보는 늘지 않습니다.');
    expect(text).toContain('시행일 이후에도 서비스를 계속 이용하면 개정 방침에 동의한 것으로 봅니다.');
    expect(text).toContain('동의하지 않는 경우 이용을 중단하고 앱의 설정 → 회원 탈퇴에서 탈퇴할 수 있습니다.');
    // The site carries no developer name outside the officer item (content/legal/README.md).
    expect(text).not.toContain('김한석');
  });

  test('나날 privacy policy: one version, in force since 2026-12-01', () => {
    expect(source('nanal', 'privacy')).toEqual({ name: '개인정보처리방침', path: '/nanal/privacy/', versions: [ '2026-12-01' ] });
    expect(legalContent('nanal', 'privacy', '2026-12-01')?.title).toBe('나날 개인정보처리방침');
    expect(legalContent('nanal', 'privacy', '2026-12-01')?.blocks[0]).toBe('<p>시행일: 2026년 12월 1일</p>');
  });

  test('keeps a middle dot on the line of the word before it, as the rest of the site does', () => {
    const html = legalContent('yeoun', 'terms', '2026-11-20')?.blocks.join('') ?? '';
    expect(html).toContain('개발자\u2060·이용자');
    expect(html).not.toMatch(/[^\s\u2060]·/);
    const nanal = legalContent('nanal', 'privacy', '2026-12-01')?.blocks.join('') ?? '';
    expect(nanal).toContain('가계부\u2060·자산');
    expect(nanal).not.toMatch(/[^\s\u2060]·/);
  });
});

describe('나날 privacy policy content', () => {
  // The 2026-12-01 version as a DOM, and its text with the middle-dot joiner taken out.
  const policy = () => {
    const holder = document.createElement('div');
    holder.innerHTML = legalContent('nanal', 'privacy', '2026-12-01')?.blocks.join('') ?? '';
    return holder;
  };
  const plain = (node: Element | null | undefined) => (node?.textContent ?? '').replace(/⁠/g, '').trim();

  test('names the dispute mediation committee, the prosecution and the police, each with its site and number', () => {
    const text = plain(policy());
    expect(text).toContain('개인정보분쟁조정위원회: kopico.go.kr, 1833-6972');
    expect(text).toContain('대검찰청: spo.go.kr, 국번 없이 1301');
    expect(text).toContain('경찰청: ecrm.police.go.kr, 국번 없이 182');
  });

  test('lists the savings terms the app keeps: simple or monthly compound interest and the chosen income bracket', () => {
    const text = plain(policy());
    expect(text).toContain('이자 계산 방식(단리·월복리)');
    expect(text).toContain('소득 구간(총급여 구간)');
    expect(text).toContain('계좌 이름과 종류(현금·입출금·예금·적금·카드·투자·부동산·기타)');
  });

  test('says the encrypted backup file may still hold a deleted record, and that its temporary copy is cleared', () => {
    const text = plain(policy());
    expect(text).toContain('그 뒤에 만든 암호화 백업 파일에도 포함될 수 있습니다');
    expect(text).toContain('(엑셀 파일과 암호화 백업 파일)');
  });

  test('gives the ad SDK the same purpose in the purposes list (§3) and the transfer table (§6)', () => {
    const doc = policy();
    const heading = (prefix: string) =>
      Array.from(doc.querySelectorAll('h2')).find((h2) => plain(h2).startsWith(prefix));
    const purposes = heading('3.')?.nextElementSibling;
    expect(purposes?.tagName).toBe('UL');
    const adPurpose = Array.from(purposes?.querySelectorAll('li') ?? []).map(plain).find((item) => item.includes('Google Mobile Ads SDK'));
    expect(adPurpose).toBe('광고 요청·표시와 광고 측정(노출·클릭 집계): Google Mobile Ads SDK');

    // Each body cell carries its column heading as data-label (the row's first cell is its <th>).
    const cell = doc.querySelector('table tbody tr [data-label="목적"]');
    expect(cell).not.toBeNull();
    expect(`${plain(cell)}: Google Mobile Ads SDK`).toBe(adPurpose);
  });

  test('Yeoun\'s privacy policies are untouched by it: neither version names the mediation committee', () => {
    source('yeoun', 'privacy').versions.forEach((date) =>
      expect(legalContent('yeoun', 'privacy', date)?.blocks.join('')).not.toMatch(/kopico|1833-6972/));
  });
});

describe('build checks', () => {
  // buildDocuments over a scratch content folder holding `files` (under one app's folder, `x/`), with legal.json
  // listing `versions` for that app.
  const build = (files: Record<string, string>, versions: Record<string, string[]>) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'legal-'));
    const legal = {
      apps: {
        x: { documents: Object.fromEntries(Object.entries(versions).map(([ key, list ]) => [ key, { versions: list } ])) },
      },
    };
    try {
      Object.entries(files).forEach(([ file, text ]) => {
        mkdirSync(path.dirname(path.join(dir, 'x', file)), { recursive: true });
        writeFileSync(path.join(dir, 'x', file), text);
      });
      return buildDocuments(dir, legal);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const doc = (date: string) => `# 제목\n\n시행일: ${scriptFormatDate(date)} (공고일: 2026년 1월 1일)\n\n## 제1조\n\n본문\n`;

  test('a file the list does not name, or a listed file that is missing, stops the build', () => {
    expect(() => build({ 'a/2026-01-02.md': doc('2026-01-02'), 'a/2026-01-01.md': doc('2026-01-01') }, { a: [ '2026-01-02' ] }))
      .toThrow(/x\/a\/ holds 2026-01-01.md, 2026-01-02.md but legal.json lists 2026-01-02.md/);
    expect(() => build({ 'a/2026-01-02.md': doc('2026-01-02') }, { a: [ '2026-01-02', '2026-01-01' ] })).toThrow(/legal.json lists/);
  });

  test('versions run newest first, as real dates', () => {
    const files = { 'a/2026-01-02.md': doc('2026-01-02'), 'a/2026-01-01.md': doc('2026-01-01') };
    expect(() => build(files, { a: [ '2026-01-01', '2026-01-02' ] })).toThrow(/newest first/);
    expect(() => build({ 'a/2026-02-30.md': doc('2026-01-01') }, { a: [ '2026-02-30' ] })).toThrow(/not a YYYY-MM-DD date/);
    expect(build(files, { a: [ '2026-01-02', '2026-01-01' ] })).toMatchObject({ x: { a: { '2026-01-02': { title: '제목' } } } });
  });

  test('a file whose own date line names another date stops the build', () => {
    expect(() => build({ 'a/2026-01-02.md': doc('2026-01-01') }, { a: [ '2026-01-02' ] })).toThrow(/x\/a\/2026-01-02.md: .*시행일: 2026년 1월 2일/);
    expect(() => renderDocument('제목 없이 본문만\n', '2026-01-01')).toThrow(/starts with its # title/);
  });

  // buildDocuments with an announced version: document `a` in force since 2026-01-02, `upcoming` as given.
  const buildUpcoming = (upcoming: Record<string, string>, files: Record<string, string> = {}) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'legal-'));
    const legal = { apps: { x: { documents: { a: { versions: [ '2026-01-02' ], upcoming: upcoming as UpcomingSource } } } } };
    const notice = '**[개정 안내]** 2026년 2월 1일부터 바뀝니다(2026년 1월 20일 공고).\n\n1. 바뀐 점\n';
    const revised = '# 제목\n\n시행일: 2026년 2월 1일 (공고일: 2026년 1월 20일)\n\n## 제1조\n\n본문\n';
    const all = { '2026-01-02.md': doc('2026-01-02'), '2026-02-01.md': revised, '2026-02-01.notice.md': notice, ...files };
    try {
      mkdirSync(path.join(dir, 'x', 'a'), { recursive: true });
      Object.entries(all).forEach(([ file, text ]) => {
        if (text) {
          writeFileSync(path.join(dir, 'x', 'a', file), text);
        }
      });
      return buildDocuments(dir, legal);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const UPCOMING = { date: '2026-02-01', announced: '2026-01-20', notice: '2026-02-01.notice.md' };

  test('an announced version is rendered with its notice, after the version in force', () => {
    const built = buildUpcoming(UPCOMING);
    expect(Object.keys(built.x.a)).toEqual([ '2026-02-01', '2026-01-02' ]);
    expect(built.x.a['2026-02-01']).toMatchObject({ title: '제목', notice: [ expect.stringContaining('<strong>[개정 안내]</strong>'), '<ol><li>바뀐 점</li></ol>' ] });
    expect(built.x.a['2026-01-02']).not.toHaveProperty('notice');
  });

  test('an announced version comes after the one in force, announced before it takes effect, with its notice file', () => {
    expect(() => buildUpcoming({ ...UPCOMING, date: '2026-01-02' })).toThrow(/comes after the version in force/);
    expect(() => buildUpcoming({ ...UPCOMING, announced: '2026-02-01' })).toThrow(/announced before it takes effect/);
    expect(() => buildUpcoming({ ...UPCOMING, announced: '2026-13-01' })).toThrow(/not a YYYY-MM-DD date/);
    expect(() => buildUpcoming({ ...UPCOMING, notice: '2026-02-01.md' })).toThrow(/names its notice/);
    expect(() => buildUpcoming({ ...UPCOMING, notice: '../notice.md' })).toThrow(/names its notice/);
    expect(() => buildUpcoming(UPCOMING, { '2026-02-01.notice.md': '' })).toThrow(/x\/a\/ holds .* but legal.json lists .*2026-02-01.notice.md/);
    expect(() => buildUpcoming(UPCOMING, { '2026-02-01.md': '' })).toThrow(/legal.json lists/);
  });

  test('the announced version names its announcement date, and its notice names both dates and has no heading', () => {
    const revised = '# 제목\n\n시행일: 2026년 2월 1일 (공고일: 2026년 1월 19일)\n\n본문\n';
    expect(() => buildUpcoming(UPCOMING, { '2026-02-01.md': revised }))
      .toThrow(/x\/a\/2026-02-01.md: .*\(공고일: 2026년 1월 20일\)/);
    expect(() => buildUpcoming(UPCOMING, { '2026-02-01.notice.md': '2026년 2월 1일부터 바뀝니다.\n' }))
      .toThrow(/x\/a\/2026-02-01.notice.md: legal: the notice names 2026년 1월 20일/);
    expect(() => renderNotice('# 안내\n\n2026년 2월 1일, 2026년 1월 20일\n', UPCOMING)).toThrow(/no heading/);
    expect(() => renderNotice('', UPCOMING)).toThrow(/no heading/);
    expect(renderDocument('# 제목\n\n시행일: 2026년 2월 1일 (공고일: 2026년 1월 20일)\n', '2026-02-01', '2026-01-20'))
      .toEqual({ title: '제목', blocks: [ '<p>시행일: 2026년 2월 1일 (공고일: 2026년 1월 20일)</p>' ] });
  });

  test('from its effective date in Korea, `yarn legal` stops until the announced version is moved into versions', () => {
    const legal = { apps: { x: { documents: { a: { versions: [ '2026-01-02' ], upcoming: UPCOMING } } } } };
    expect(() => checkNotYetInForce(legal, '2026-01-31')).not.toThrow();
    expect(() => checkNotYetInForce(legal, '2026-02-01')).toThrow(/x\/a 2026-02-01 is in force since that day .*put "2026-02-01" at the front of its versions/);
    expect(() => checkNotYetInForce(legal, '2026-03-01')).toThrow(/in force/);
    // This repo's own list, on the day of the announcement and the day before the revision takes effect.
    expect(() => checkNotYetInForce(LEGAL, ANNOUNCED)).not.toThrow();
    expect(() => checkNotYetInForce(LEGAL, '2026-12-24')).not.toThrow();
    expect(() => checkNotYetInForce(LEGAL, EFFECTIVE)).toThrow(/yeoun\/privacy 2026-12-25/);
  });

  test('markdown the renderer does not draw stops the build, naming the file and line', () => {
    const quoted = `${doc('2026-01-02')}\n> 인용\n`;
    expect(() => build({ 'a/2026-01-02.md': quoted }, { a: [ '2026-01-02' ] }))
      .toThrow(/x\/a\/2026-01-02.md: markdown: line 9: unsupported blockquote/);
  });
});

describe('the page and the build scripts agree', () => {
  test('on dates, templates and the middle-dot joiner', () => {
    [ '2026-11-20', '2026-01-05', '2027-12-31' ].forEach((date) => expect(formatDate(date)).toBe(scriptFormatDate(date)));
    expect(formatDate('2026-01-05')).toBe('2026년 1월 5일');
    expect(fill(LEGAL.labels.toCurrent, { name: '이용약관' })).toBe(scriptFill(LEGAL.labels.toCurrent, { name: '이용약관' }));
    [ '포스터·좌석·캐스팅', 'a · b', '·앞' ].forEach((text) => expect(scriptJoinDots(text)).toBe(joinDots(text)));
  });

  // The build draws the announcement state: the page agrees with it on any day before the effective date.
  test.each(allLegalDocs(ANNOUNCED).map((doc) => [ `${doc.app} ${doc.key}`, doc ] as const))('on the versions of %s: labels and paths', (_name, doc) => {
    const from = source(doc.app, doc.key);
    const listed = listedVersions(doc);
    expect(listed.map((version) => version.label)).toEqual(scriptListedVersions(from).map((date) => versionLabel(LEGAL.labels, from, date)));
    expect(listed.map((version) => version.path)).toEqual(scriptListedVersions(from).map((date) => versionPath(from, date)));
    expect(legalRoutes().filter((route) => route.app === doc.app && route.key === doc.key).map((route) => [ route.path, route.current, route.upcoming ]))
      .toEqual(listed.map((version) => [ version.path, version.current, version.upcoming ]));
  });

  test('on today in Korea', () => {
    // 2026-12-24 23:59:59 and 2026-12-25 00:00 in Korea; the test zone is Los Angeles, still the 24th morning.
    [ '2026-12-24T14:59:59Z', '2026-12-24T15:00:00Z', '2026-12-31T15:00:00Z', '2027-02-28T15:30:00Z' ].forEach((instant) => {
      const now = new Date(instant);
      expect(kstIsoToday(now)).toBe(scriptKstIsoToday(now));
    });
    expect(kstIsoToday(new Date('2026-12-24T14:59:59Z'))).toBe('2026-12-24');
    expect(kstIsoToday(new Date('2026-12-24T15:00:00Z'))).toBe('2026-12-25');
    expect(kstIsoToday(new Date('2027-01-04T15:00:00Z'))).toBe('2027-01-05');
  });

  test.each([ 'terms', 'privacy' ] as const)('on the versions of Yeoun %s', (key) => {
    const doc = legalDoc('yeoun', key);
    expect(doc.versions.map((version) => version.label)).toEqual([ '2026년 11월 20일 시행 (현행)', '2026년 11월 10일 시행' ]);
    expect(doc.versions.map((version) => version.path)).toEqual([ doc.path, `${doc.path}2026-11-10/` ]);
  });

  test('on the one version of the 나날 privacy policy, in force at its plain path', () => {
    const doc = legalDoc('nanal', 'privacy');
    expect(doc.versions).toEqual([ { date: '2026-12-01', label: '2026년 12월 1일 시행 (현행)', path: '/nanal/privacy/', current: true, upcoming: false } ]);
    expect(doc.upcoming).toBeUndefined();
  });
});

// Which Yeoun privacy policy is in force follows today's date in Korea: the revision announced on 2026-12-18 is the
// one to come until 2026-12-24 and the one in force from 2026-12-25, before legal.json is changed.
describe('the announced revision of the Yeoun privacy policy', () => {
  const rows = (today: string) => {
    const doc = legalDoc('yeoun', 'privacy', today);
    return listedVersions(doc).map(({ date, label, path: at, current, upcoming }) => ({ date, label, path: at, current, upcoming }));
  };

  test.each([ ANNOUNCED, '2026-12-24' ])('on %s it is the version to come, under its date; 2026-11-20 is in force', (today) => {
    const doc = legalDoc('yeoun', 'privacy', today);
    expect(doc.upcoming).toEqual({
      date: EFFECTIVE,
      label: '2026년 12월 25일 시행 (예정)',
      path: '/yeoun/privacy/2026-12-25/',
      current: false,
      upcoming: true,
      announced: ANNOUNCED,
    });
    expect(doc.versions.map((version) => version.date)).toEqual([ '2026-11-20', '2026-11-10' ]);
    expect(rows(today)).toEqual([
      { date: EFFECTIVE, label: '2026년 12월 25일 시행 (예정)', path: '/yeoun/privacy/2026-12-25/', current: false, upcoming: true },
      { date: '2026-11-20', label: '2026년 11월 20일 시행 (현행)', path: '/yeoun/privacy/', current: true, upcoming: false },
      { date: '2026-11-10', label: '2026년 11월 10일 시행', path: '/yeoun/privacy/2026-11-10/', current: false, upcoming: false },
    ]);
  });

  test.each([ EFFECTIVE, '2027-03-01' ])('from %s it is in force at the plain path, 2026-11-20 under its date, and nothing is announced', (today) => {
    const doc = legalDoc('yeoun', 'privacy', today);
    expect(doc.upcoming).toBeUndefined();
    expect(rows(today)).toEqual([
      { date: EFFECTIVE, label: '2026년 12월 25일 시행 (현행)', path: '/yeoun/privacy/', current: true, upcoming: false },
      { date: '2026-11-20', label: '2026년 11월 20일 시행', path: '/yeoun/privacy/2026-11-20/', current: false, upcoming: false },
      { date: '2026-11-10', label: '2026년 11월 10일 시행', path: '/yeoun/privacy/2026-11-10/', current: false, upcoming: false },
    ]);
  });

  test('the terms and 나날\'s policy do not change with the date', () => {
    [ ANNOUNCED, EFFECTIVE, '2027-03-01' ].forEach((today) => {
      expect(legalDoc('yeoun', 'terms', today)).toEqual(legalDoc('yeoun', 'terms', ANNOUNCED));
      expect(legalDoc('nanal', 'privacy', today)).toEqual(legalDoc('nanal', 'privacy', ANNOUNCED));
    });
  });

  test('the routes the build serves: the revision under its date now, and the dated path 2026-11-20 moves to', () => {
    expect(legalRoutes().filter((route) => route.app === 'yeoun' && route.key === 'privacy')).toEqual([
      { app: 'yeoun', key: 'privacy', date: EFFECTIVE, current: false, upcoming: true, path: '/yeoun/privacy/2026-12-25/' },
      { app: 'yeoun', key: 'privacy', date: '2026-11-20', current: true, upcoming: false, path: '/yeoun/privacy/' },
      { app: 'yeoun', key: 'privacy', date: '2026-11-10', current: false, upcoming: false, path: '/yeoun/privacy/2026-11-10/' },
    ]);
    expect(handOverRoutes()).toEqual([ { app: 'yeoun', key: 'privacy', date: '2026-11-20', path: '/yeoun/privacy/2026-11-20/' } ]);
    // Every path the page draws on either side of the effective date is a served route.
    const served = [ ...legalRoutes(), ...handOverRoutes() ].map((route) => route.path);
    [ ANNOUNCED, EFFECTIVE ].forEach((today) => listedVersions(legalDoc('yeoun', 'privacy', today))
      .forEach((version) => expect(served).toContain(version.path)));
  });
});

describe('served markup', () => {
  test.each(legalRoutes().map((route) => [ route.path, route ] as const))('%s holds the header, the title and the whole document', (_path, route) => {
    const root = served(route.path);
    const content = legalContent(route.app as LegalAppKey, route.key as LegalDocKey, route.date);
    // Back to the app the document belongs to.
    const back = route.app === 'nanal' ? [ '/nanal/', '나날 소개' ] : [ '/yeoun/', '여운 소개' ];
    expect(root.querySelector('.site-header__back')?.getAttribute('href')).toBe(back[0]);
    expect(root.querySelector('.site-header__back')?.textContent).toBe(back[1]);
    expect(root.querySelector('main#main.legal')).not.toBeNull();
    expect(root.querySelector('h1')?.textContent).toBe(content?.title);
    expect(root.querySelector('.legal-doc__body')?.innerHTML).toBe(content?.blocks.join(''));
    expect(root.querySelector('.legal__notice')?.getAttribute('role')).toBe('status');
    expect(Boolean(root.querySelector('.legal-notice'))).toBe(!route.current);
    // The announcement heads only the version in force of a document with a revision to come.
    expect(Boolean(root.querySelector('.legal-announce'))).toBe(route.current && Boolean(source(route.app as LegalAppKey, route.key as LegalDocKey).upcoming));
  });

  test('the privacy policy in force carries the announcement above its notice slot, linking to the revision', () => {
    const root = served('/yeoun/privacy/');
    const aside = root.querySelector('main > aside.legal-announce');
    expect(aside?.getAttribute('aria-label')).toBe('개인정보처리방침 개정 안내');
    expect(aside?.nextElementSibling?.className).toBe('legal__notice');
    expect(aside?.querySelector('.legal-announce__body')?.innerHTML).toBe(legalContent('yeoun', 'privacy', EFFECTIVE)?.notice?.join(''));
    expect(Array.from(aside?.querySelectorAll('.legal-announce__more a') ?? []).map((a) => [ a.textContent, a.getAttribute('href') ]))
      .toEqual([ [ '개정본 보기', '/yeoun/privacy/2026-12-25/' ] ]);
    expect(root.querySelector('.legal-notice')).toBeNull();
    // Not on the terms, an earlier version, or the revision itself.
    [ '/yeoun/terms/', '/yeoun/privacy/2026-11-10/', '/yeoun/privacy/2026-12-25/', '/nanal/privacy/' ]
      .forEach((route) => expect({ route, announced: Boolean(served(route).querySelector('.legal-announce')) }).toEqual({ route, announced: false }));
  });

  test('the revision says it is the version to come, from when, and links to the version in force', () => {
    const root = served('/yeoun/privacy/2026-12-25/');
    expect(root.querySelector('.legal-notice')?.textContent).toBe(
      '시행 예정 판입니다. 2026년 12월 25일부터 시행하는 개정본이에요. 그 전까지는 2026년 11월 20일부터 시행하고 있는 현행 개인정보처리방침이 적용돼요. 현행 개인정보처리방침 보기',
    );
    expect(root.querySelector('.legal-notice a')?.getAttribute('href')).toBe('/yeoun/privacy/');
    expect(Array.from(root.querySelectorAll('.legal-doc__versions a')).map((a) => [ a.textContent, a.getAttribute('href'), a.getAttribute('aria-current') ])).toEqual([
      [ '2026년 12월 25일 시행 (예정)', '/yeoun/privacy/2026-12-25/', 'page' ],
      [ '2026년 11월 20일 시행 (현행)', '/yeoun/privacy/', null ],
      [ '2026년 11월 10일 시행', '/yeoun/privacy/2026-11-10/', null ],
    ]);
    expect(root.querySelector('.legal-doc__body p')?.textContent).toBe('시행일: 2026년 12월 25일 (공고일: 2026년 12월 18일)');
    // The dated path of the version in force holds no document in the build: the page draws it from the 25th.
    expect(staticMarkup('/yeoun/privacy/2026-11-20/')).toBe('');
  });

  test('lists the versions as links, the one shown marked as the current page', () => {
    const root = served('/yeoun/terms/2026-11-10/');
    const links = Array.from(root.querySelectorAll('.legal-doc__versions a'));
    expect(links.map((link) => [ link.textContent, link.getAttribute('href'), link.getAttribute('aria-current') ])).toEqual([
      [ '2026년 11월 20일 시행 (현행)', '/yeoun/terms/', null ],
      [ '2026년 11월 10일 시행', '/yeoun/terms/2026-11-10/', 'page' ],
    ]);
    expect(root.querySelector('.legal-doc__label')?.textContent).toBe('시행일');
    // A group named by that label (role and id the same as the page's, src/pages/Legal.test.tsx).
    const group = root.querySelector('.legal-doc__versions');
    expect(group?.getAttribute('role')).toBe('group');
    expect(group?.getAttribute('aria-labelledby')).toBe(root.querySelector('.legal-doc__label')?.id);
    expect(root.querySelector('select')).toBeNull();
    expect(root.querySelector('.legal-notice')?.textContent)
      .toBe('이전 판입니다. 현행 이용약관은 2026년 11월 20일부터 시행하고 있어요. 현행 이용약관 보기');
    expect(root.querySelector('.legal-notice a')?.getAttribute('href')).toBe('/yeoun/terms/');
    expect(root.querySelector('.legal-doc__other')?.getAttribute('href')).toBe('/yeoun/privacy/');
  });

  test('the version in force has no notice and links to the other document', () => {
    const root = served('/yeoun/privacy/');
    expect(root.querySelector('.legal-notice')).toBeNull();
    expect(root.querySelector('h1')?.textContent).toBe('여운(Yeoun) 개인정보처리방침');
    expect(root.querySelector('.legal-doc__other')?.textContent).toBe('이용약관 보기');
    expect(root.querySelector('.legal-doc__other')?.getAttribute('href')).toBe('/yeoun/terms/');
  });

  test('the 나날 privacy policy: its one version marked as the page shown, no notice, and no other document to link to', () => {
    const root = served('/nanal/privacy/');
    expect(root.querySelector('h1')?.textContent).toBe('나날 개인정보처리방침');
    expect(root.querySelector('.legal-notice')).toBeNull();
    const links = Array.from(root.querySelectorAll('.legal-doc__versions a'));
    expect(links.map((link) => [ link.textContent, link.getAttribute('href'), link.getAttribute('aria-current') ])).toEqual([
      [ '2026년 12월 1일 시행 (현행)', '/nanal/privacy/', 'page' ],
    ]);
    // 나날 has no terms; it never links to Yeoun's.
    expect(root.querySelector('.legal-doc__other')).toBeNull();
    expect(root.querySelector('a[href^="/yeoun"]')).toBeNull();
  });

  test('is empty for any other page', () => {
    [ '/', '/yeoun/', '/yeoun/terms/2026-11-20/', '/yeoun/terms', '/nope/' ].forEach((route) => expect(staticMarkup(route)).toBe(''));
    // The 나날 policy in force under its own date is not a page of its own (the app sends it to the plain path).
    [ '/nanal/', '/nanal/privacy', '/nanal/privacy/2026-12-01/', '/nanal/terms/', '/nanal/account-deletion/' ]
      .forEach((route) => expect(staticMarkup(route)).toBe(''));
  });
});

// The account deletion guide (account-deletion.md): the site's own page, not a dated document from the app repo.
describe('account deletion guide', () => {
  test('account-deletion.json is the rendering of account-deletion.md (run `yarn legal` after changing it)', () => {
    expect(readFileSync(ACCOUNT_DELETION_OUTPUT, 'utf8')).toBe(serialize(buildAccountDeletion()));
    expect(APPS.yeoun.accountDeletion).toEqual({ name: '계정 삭제', path: '/yeoun/account-deletion/', source: 'account-deletion.md' });
    expect(ACCOUNT_DELETION).toEqual(APPS.yeoun.accountDeletion);
    expect(accountDeletionContent.title).toBe('여운 계정 삭제');
    // Only Yeoun has accounts: 나날 has no guide.
    expect(Object.keys(buildAccountDeletion())).toEqual([ 'yeoun' ]);
    expect(accountDeletion('nanal')).toBeUndefined();
    expect(guideOf('nanal')).toBeUndefined();
    // Not a version of a document: legal.json lists it outside `documents`, and no route takes it for one.
    expect(legalDocKeys('yeoun')).not.toContain('accountDeletion');
    expect(legalRoutes().map((route) => route.path)).not.toContain(ACCOUNT_DELETION.path);
  });

  test('starts with its one # title, has no date line to check, and stops on markdown the renderer does not draw', () => {
    expect(renderGuide('# 제목\n\n본문 hasuidev@gmail.com\n')).toEqual({
      title: '제목',
      blocks: [ '<p>본문 <a href="mailto:hasuidev@gmail.com">hasuidev@gmail.com</a></p>' ],
    });
    expect(() => renderGuide('본문만\n')).toThrow(/starts with its # title/);
    expect(() => renderGuide('# 하나\n\n# 둘\n')).toThrow(/one # title/);
    expect(() => renderGuide('# 제목\n\n> 인용\n')).toThrow(/unsupported blockquote/);
  });

  test('keeps a middle dot on the line of the word before it', () => {
    const html = accountDeletionContent.blocks.join('');
    expect(html).toContain('이메일 주소\u2060·이름');
    expect(html).not.toMatch(/[^\s\u2060]·/);
  });

  test('is served with the header, the title, a link to the privacy policy and the whole guide', () => {
    const root = served(ACCOUNT_DELETION.path);
    expect(root.querySelector('.site-header__back')?.getAttribute('href')).toBe('/yeoun/');
    expect(root.querySelector('.site-header__back')?.textContent).toBe('여운 소개');
    expect(root.querySelector('main#main.legal')).not.toBeNull();
    expect(root.querySelector('h1')?.textContent).toBe('여운 계정 삭제');
    expect(root.querySelector('.legal-doc__body')?.innerHTML).toBe(accountDeletionContent.blocks.join(''));
    expect(root.querySelector('.legal-doc__other')?.textContent).toBe('개인정보처리방침 보기');
    expect(root.querySelector('.legal-doc__other')?.getAttribute('href')).toBe('/yeoun/privacy/');
    expect(root.querySelector('.legal-doc__versions')).toBeNull();
    expect(root.querySelector('.legal__notice')).toBeNull();
    expect(staticMarkup('/yeoun/account-deletion')).toBe('');
  });
});
