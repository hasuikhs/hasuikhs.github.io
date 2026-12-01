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
  fill as scriptFill,
  formatDate as scriptFormatDate,
  joinDots as scriptJoinDots,
  legalRoutes,
  renderDocument,
  renderGuide,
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
} from './legal';
import type { LegalAppKey, LegalDocKey } from './legal';
import { joinDots } from './text';

// legal.json as the build script reads it: each app with its documents and, for Yeoun, its account deletion guide.
type DocSource = { name: string; path: string; versions: string[] };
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
        const files = readdirSync(path.join(CONTENT_DIR, app, key)).sort();
        expect(files).toEqual(source(app, key).versions.map((date) => `${date}.md`).sort());
        source(app, key).versions.forEach((date) => expect(legalContent(app, key, date)).toBeDefined());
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

  test.each(allLegalDocs().map((doc) => [ `${doc.app} ${doc.key}`, doc ] as const))('on the versions of %s: labels and paths', (_name, doc) => {
    const from = source(doc.app, doc.key);
    expect(doc.versions.map((version) => version.label)).toEqual(from.versions.map((date) => versionLabel(LEGAL.labels, from, date)));
    expect(doc.versions.map((version) => version.path)).toEqual(from.versions.map((date) => versionPath(from, date)));
    expect(legalRoutes().filter((route) => route.app === doc.app && route.key === doc.key).map((route) => route.path))
      .toEqual(doc.versions.map((version) => version.path));
  });

  test.each([ 'terms', 'privacy' ] as const)('on the versions of Yeoun %s', (key) => {
    const doc = legalDoc('yeoun', key);
    expect(doc.versions.map((version) => version.label)).toEqual([ '2026년 11월 20일 시행 (현행)', '2026년 11월 10일 시행' ]);
    expect(doc.versions.map((version) => version.path)).toEqual([ doc.path, `${doc.path}2026-11-10/` ]);
  });

  test('on the one version of the 나날 privacy policy, in force at its plain path', () => {
    const doc = legalDoc('nanal', 'privacy');
    expect(doc.versions).toEqual([ { date: '2026-12-01', label: '2026년 12월 1일 시행 (현행)', path: '/nanal/privacy/', current: true } ]);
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
