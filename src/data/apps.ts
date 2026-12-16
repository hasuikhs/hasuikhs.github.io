// Single source for every string and link the pages render. The legal documents' names, paths and page labels
// live in src/content/legal/legal.json (per app), which the build scripts read too (scripts/legal-docs.js).
// Phone captures are served from `${screenshotDir}/${key}-{light,dark}-{540,810}.webp`, with a 540x1200
// `${key}-{light,dark}.jpg` fallback (see ShotPicture).
import LEGAL from '../content/legal/legal.json';

export type AppScreenshot = {
  key: string;
  alt: string;
  // Which end of the capture a feature tile's poster shows. The grid window holds only the top ~70-75% of the
  // screen, so a capture whose feature sits low (the N차 list under a ticket detail) shows its bottom instead.
  anchor?: 'top' | 'bottom';
};

// A sample ticket stub: badge or star line, a big number, a small line under it.
type StubBase = {
  badge?: string;
  star?: string;
  sub: string;
};

// The big line is fixed text.
export type FixedStub = StubBase & { value: string };

// The big line is the date `dayOffset` days after today in Korea, drawn as MM.DD when the stub
// renders (see lib/kstDate), so it is never frozen at build or module load.
export type DatedStub = StubBase & { dayOffset: number };

export type AppStub = FixedStub | DatedStub;

// In-page menu entry; `href` is the id of a section on the app page.
export type AppAnchor = {
  href: '#acts' | '#archive' | '#story-chapters' | '#privacy' | '#support';
  label: string;
};

// What the act's sample stub does when the act plays (see lib/stubScenes and stage.css):
// countdown: the badge runs D-N, ..., D-1 to the hero stub's badge ('오늘');
// rating: after the show the badge flips over to the star rating, which counts up in half stars.
export type AppActScene = { kind: 'countdown'; from: number } | { kind: 'rating' };

export type AppAct = {
  id: 'booked' | 'curtain' | 'archive';
  label: string;
  titleLines: [string, string];
  body: string;
  points: string[];
  screenshot: AppScreenshot;
  stub: AppStub;
  scene?: AppActScene;
};

// The app's icon for a feature, drawn before its title (components/FeatureIcon).
export type FeatureIconName =
  | 'scan'
  | 'search'
  | 'sameWork'
  | 'wishlist'
  | 'calendar'
  | 'stats'
  | 'reminders'
  | 'tags'
  | 'casting'
  | 'filters'
  | 'photos'
  | 'cost'
  | 'account'
  | 'draft'
  | 'lock'
  | 'twoPane';

export type AppTile = {
  icon: FeatureIconName;
  title: string;
  body: string;
  meta: string;
  screenshot: AppScreenshot;
};

export type AppTileGroup = {
  label: string;
  tiles: AppTile[];
};

// A plain list under the feature tiles: what the app also does, without a screenshot.
export type AppFeatureList = {
  label: string;
  items: { icon: FeatureIconName; title: string; detail: string }[];
};

// An app's documents. A path on this site ('/yeoun/privacy/') opens in place; anything else is an outside link.
// Every app has a privacy policy; terms and account deletion only where the app has them (나날 has no account).
export type AppLegalLinks = {
  privacyPolicyUrl: string;
  termsUrl?: string;
  // Deleting the account and its data, in the app or without it (the page Google Play's policy links to).
  accountDeletionUrl?: string;
};

// Where the app stands on Google Play. `released: false` draws an honest '출시 준비 중' line instead of the
// badge (components/StoreStatus); flipping it to true turns every such line into the official badge.
export type AppStore = {
  released: boolean;
  // The listing URL; only linked once the app is released (an unreleased listing would 404).
  playStoreUrl: string;
};

// What every app on the hub has.
export type HubApp = AppStore & {
  slug: string;
  name: string;
  tagline: string;
  catchphrase: string;
  summary: string;
  iconSrc: string;
  screenshotDir: string;
  // The hub ticket's stub label, drawn in the display face.
  hubStub: string;
  // Optional: an app without its own documents shows none (the footer keeps only the contact).
  legal?: AppLegalLinks;
};

export type AppInfo = HubApp & {
  legal: AppLegalLinks;
  // Menu across the top of the app page, in page order.
  nav: AppAnchor[];
  eyebrow: string;
  heroLede: string;
  // Secondary hero button (scrolls to the acts; tablets and up). The scroll hint under the ticket is an icon
  // with no words (components/ScrollHint), at every width.
  heroMore: string;
  // Decoration only (hidden from screen readers): a ticket for a show tonight.
  heroStub: DatedStub;
  actsEyebrow: string;
  actsHeading: string;
  acts: AppAct[];
  archive: {
    eyebrow: string;
    titleLines: [string, string];
    lede: string;
    groups: AppTileGroup[];
    more: AppFeatureList;
  };
  noticeTitle: string;
  recommendedTitle: string;
  recommendedFor: string[];
  notesTitle: string;
  notes: string[];
  closing: {
    eyebrow: string;
    titleLines: [string, string];
    sub: string;
  };
  closingStub: FixedStub;
};

// Labels shared by every page: skip link, header, Play badge, footer, terms, account deletion and contact links.
export const SITE = {
  platform: 'Android',
  skipLink: '본문으로 건너뛰기',
  backToHub: '앱 소개',
  pageNavLabel: '페이지 안 이동',
  themeToDark: '다크 모드로 보기',
  themeToLight: '라이트 모드로 보기',
  backToTop: '맨 위로',
  playBadgeAlt: 'Google Play에서 다운로드',
  playTrademark: 'Google Play 및 Google Play 로고는 Google LLC의 상표입니다.',
  // The documents' names are the same for every app ('개인정보처리방침'); Yeoun has all three.
  privacyPolicy: LEGAL.apps.yeoun.documents.privacy.name,
  terms: LEGAL.apps.yeoun.documents.terms.name,
  accountDeletion: LEGAL.apps.yeoun.accountDeletion.name,
  contact: '문의하기',
  // An app not on Google Play yet (HubApp.released false): this line stands where the badge will go.
  storeUpcoming: 'Google Play 출시 준비 중',
};

export const CONTACT_EMAIL = 'hasuidev@gmail.com';

// Hub stub label of Yeoun, also drawn in the display face.
export const HUB_STUB_LABEL = '공연 기록';

export const YEOUN: AppInfo = {
  slug: 'yeoun',
  name: '여운',
  tagline: '나만의 공연 기록 다이어리',
  catchphrase: '막이 내린 뒤에도, 그 순간은 남는다',
  summary:
    '막이 내린 뒤에도 오래 남는 순간이 있어요. 여운은 그 순간을 티켓 한 장씩 모아 두는 공연 기록 다이어리예요.',
  iconSrc: '/apps/yeoun-icon.png',
  screenshotDir: '/apps/yeoun/screens',
  released: true,
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.hskim.yeoun',
  hubStub: HUB_STUB_LABEL,
  // The documents are pages of this site now (src/pages/Legal, src/content/legal), no longer on Notion.
  legal: {
    privacyPolicyUrl: LEGAL.apps.yeoun.documents.privacy.path,
    termsUrl: LEGAL.apps.yeoun.documents.terms.path,
    accountDeletionUrl: LEGAL.apps.yeoun.accountDeletion.path,
  },
  nav: [
    { href: '#acts', label: '주요 기능' },
    { href: '#archive', label: '더 많은 기능' },
    { href: '#support', label: '문의' },
  ],
  eyebrow: '여운 · 공연 기록 다이어리',
  heroLede:
    '관람한 공연의 좌석과 캐스팅, 별점과 감상평을 티켓 한 장에 모아 두세요. 보러 갈 공연은 시작 전에 알려 드려요.',
  heroMore: '주요 기능 보기',
  heroStub: { badge: '오늘', dayOffset: 0, sub: '19:30' },
  actsEyebrow: '주요 기능',
  actsHeading: '공연 하나, 세 장면',
  acts: [
    {
      id: 'booked',
      label: '1막 · 예매한 날',
      titleLines: [ '보러 갈 공연은', '하루씩 다가와요' ],
      body: "관람 예정으로 남긴 공연은 내 티켓 '다가오는 공연'에 모여요. 옆으로 넘기며 D-N과 시작 시각을 확인하세요.",
      points: [
        '공연 시작 전에 공연 알림',
        '시작 시각을 비워 두면 공연 당일 오전 9시에 알림',
        '찜한 공연은 종료 7일 전 낮 12시에 알림',
      ],
      screenshot: {
        key: 'home',
        alt: '여운 내 티켓 화면 — 관람하셨나요?, 다가오는 공연 카드 줄, 지난 기록 포스터',
      },
      // The same show as the hero ticket (tonight), seen on the day it was booked: the date stays, the badge counts down.
      stub: { badge: 'D-3', dayOffset: 0, sub: '19:30' },
      scene: { kind: 'countdown', from: 3 },
    },
    {
      id: 'curtain',
      label: '2막 · 막이 내린 밤',
      titleLines: [ '막이 내린 밤엔', '별점과 감상평을' ],
      body: "시작 시각이 지난 관람 예정은 '관람하셨나요?'로 다시 보여요. 관람 완료로 바꾸고 0.5점 단위 별점과 감상평, 감상 태그를 남기세요.",
      points: [
        '공연이 끝나면 관람 기록 리마인드, 로그인하면 시작 시각 없이도',
        "비어 있는 '인상 깊은 장면'은 티켓 상세에서 바로 쓰기",
        '좌석·캐스팅·티켓 가격도 한 장에',
      ],
      screenshot: {
        key: 'detail',
        alt: '관람 완료 티켓 상세 — 포스터, 카테고리·3차 관람 배지와 수정·삭제 버튼, 별점, 인상 깊은 장면, 요일이 붙은 공연 일시, 좌석과 티켓 가격, 몇 번째로 본 배우인지 붙은 캐스팅, 공연 상세 버튼',
      },
      stub: { star: '5.0', dayOffset: 0, sub: '19:30' },
      scene: { kind: 'rating' },
    },
    {
      id: 'archive',
      label: '3막 · 다시 꺼내 보는 날',
      titleLines: [ '지난 기록은', '포스터로 쌓여요' ],
      body: "관람 완료는 '지난 기록'에 달마다 3열 포스터로 모여 한눈에 보여요. 같은 작품을 또 보면 N차 관람으로 이어져요.",
      points: [
        '같은 작품의 회차끼리 좌석·캐스팅·별점·남긴 장면을 비교',
        '통계에서 여러 번 본 공연과 관람 패턴까지',
        '내 티켓 검색은 감상평·감상 태그·좌석까지 찾아요',
      ],
      screenshot: {
        key: 'archive',
        alt: '내 티켓 관람 완료 — 달마다 포스터 3열',
      },
      // The same ticket again, now filed under '관람 완료' (the tab the archive screenshot shows selected).
      stub: { star: '5.0', dayOffset: 0, sub: '관람 완료' },
    },
  ],
  archive: {
    eyebrow: '더 많은 기능',
    titleLines: [ '공연을 오래 기억하는', '여섯 가지 방법' ],
    lede: '티켓 스캔부터 관람 통계까지, 기록을 돕는 기능 여섯 가지예요.',
    groups: [
      {
        label: '남기고 찾기',
        tiles: [
          {
            icon: 'scan',
            title: '티켓 사진으로 빠르게 기록',
            body: '티켓을 찍거나 예매 내역 화면을 캡처하면 공연명·일시·장소·좌석·티켓 가격을 읽어 빈 칸을 채워요.',
            meta: '인식은 기기 안에서만 해요',
            screenshot: {
              key: 'scan',
              alt: '티켓 추가 화면 — 티켓 스캔으로 채우기와 앨범에서 고르기, 채워진 공연명·카테고리·공연 일시',
            },
          },
          {
            icon: 'search',
            title: '공연 검색',
            body: '공연명·장소·캐스팅으로 찾아 포스터 2열로 훑어봐요. 공연중·공연예정·공연종료가 포스터 위에 보이고, 찾는 공연이 없으면 직접 기록해요.',
            meta: '검색 탭',
            screenshot: {
              key: 'search',
              alt: '검색 탭 — 포스터 2열 결과와 공연 상태, 찜 하트, 내 기록 칩',
            },
          },
          {
            icon: 'sameWork',
            title: 'N차 관람',
            body: '같은 작품을 다시 보면 회차마다 좌석·캐스팅·별점과 그날 남긴 장면을 한 목록에서 견줘 봐요.',
            meta: '티켓 상세 · 이 작품 관람 기록',
            screenshot: {
              key: 'nth',
              alt: '이 작품 관람 기록 — 1차·2차·3차의 요일이 붙은 일시, 좌석, 캐스팅, 별점과 남긴 장면',
              anchor: 'bottom',
            },
          },
        ],
      },
      {
        label: '챙기고 돌아보기',
        tiles: [
          {
            icon: 'wishlist',
            title: '찜한 공연',
            body: "하트로 찜한 공연은 검색 결과처럼 포스터로 모여요. 7일 안에 막을 내리면 포스터에 '종료 D-N'이 붙고, 종료 7일 전 낮 12시에 찜한 공연 종료 알림이 와요.",
            meta: '내 티켓 · 찜',
            screenshot: {
              key: 'wish',
              alt: '찜 목록 — 포스터 2열, 종료 D-5·공연중·공연예정 배지와 하트, 관람 완료·관람 예정 칩, 관람 예정에 추가 버튼',
            },
          },
          {
            icon: 'calendar',
            title: '캘린더',
            body: '월간·주간·전체로 일정을 보고, 날짜 칸에서 그날 공연의 포스터를 확인해요.',
            meta: '캘린더 탭',
            screenshot: {
              key: 'calendar',
              alt: '캘린더 월간 보기 — 날짜 칸에 그날 공연의 포스터',
            },
          },
          {
            icon: 'stats',
            title: '관람 통계',
            body: '관람 횟수와 관람 비용, 자주 본 배우, 요일·시작 시각·별점 분포를 돌아보고, 막대를 누르면 그 관람 기록이 바로 보여요.',
            meta: '통계 탭',
            screenshot: {
              key: 'stats',
              alt: '관람 통계 — 평소 관람 간격, 요일·시작 시각·별점 분포 막대, 카테고리별 관람 횟수와 평균 티켓가',
            },
          },
        ],
      },
    ],
    // Checked against the app code (2026-12-17): conditions such as login or 관람 완료 stay in the sentence.
    more: {
      label: '그 밖에도',
      items: [
        {
          icon: 'reminders',
          title: '공연 알림과 관람 기록 리마인드',
          detail: '공연 알림은 시작 15분·30분·1시간·2시간 전 중에 고르고, 장소를 적어 두면 알림에 공연장도 함께 보여요. 관람 기록 리마인드를 누르면 별점과 감상평을 남기는 화면이 바로 열려요.',
        },
        {
          icon: 'tags',
          title: '감상 태그와 인상 깊은 장면',
          detail: "감정·전율·즐거움·무대·관람 다섯 묶음의 태그 중 3개까지 고르고, 없는 말은 직접 추가해요. 가장 오래 남은 넘버나 장면은 '인상 깊은 장면'에 따로 남기고, 비어 있으면 티켓 상세에서 바로 써요.",
        },
        {
          icon: 'casting',
          title: '캐스팅 제안',
          detail: '캐스팅 칸 아래에 같은 작품의 내 기록에 적은 배우와 자주 적은 배우가 칩으로 떠요. 공연 정보와 연결된 기록이면 그 공연의 캐스팅도 함께 떠요.',
        },
        {
          icon: 'filters',
          title: '검색 필터와 선호 지역',
          detail: '검색 탭에서 카테고리, 내한 공연, 공연중·이번 주·이번 달 일정으로 좁혀 봐요. 공연중·공연예정·공연종료 순서 안에서 선호 지역(기본 서울) 공연이 먼저 나와요.',
        },
        {
          icon: 'photos',
          title: '사진 여러 장',
          detail: '기록마다 사진을 3장까지(Premium은 5장) 붙이고, 첫 장이 대표 사진이 돼요. 대표 사진은 작은 사진을 길게 눌러 바꾸고, 티켓 상세에서 사진을 누르면 크게 보며 두 손가락으로 확대해요.',
        },
        {
          icon: 'cost',
          title: '관람 비용 돌아보기',
          detail: "관람 완료 기록에 티켓 가격을 적으면 통계에서 총 지출·평균 티켓가와 가격대별 분포를 보여 줘요. '할인가로 구매했어요'를 체크한 관람은 따로 세요.",
        },
        {
          icon: 'account',
          title: '로그인과 기록 옮기기',
          detail: '로그인 없이 남긴 기록은 이 기기에만 저장돼요. Google 계정으로 로그인하면 그 기록을 계정으로 옮길 수 있고, 다른 기기에서도 이어 봐요.',
        },
        {
          icon: 'draft',
          title: '작성 중이던 기록 이어 쓰기',
          detail: '저장하기 전에 앱이 닫혀도 쓰던 기록은 이 기기에 남아, 다시 열면 이어 쓸지 물어요. 로그인한 상태에서 인터넷에 연결되어 있지 않아 저장하지 못한 입력도 남겨 둬요.',
        },
        {
          icon: 'lock',
          title: '앱 잠금',
          detail: '로그인하면 설정에서 4자리 비밀번호로 앱 잠금을 켤 수 있어요. 앱을 새로 열거나 30초 넘게 나갔다 돌아오면 잠기고, 생체 인증이나 비밀번호로 풀어요.',
        },
        {
          icon: 'twoPane',
          title: '넓은 화면에서는 두 칸으로',
          detail: '화면이 넓은 태블릿이나 펼친 폴드형 기기에서는 내 티켓·검색·캘린더를 목록과 상세 두 칸으로 봐요.',
        },
      ],
    },
  },
  noticeTitle: '설치하기 전에',
  recommendedTitle: '이런 분께 추천해요',
  recommendedFor: [
    '공연 티켓을 모으고 기록하는 뮤지컬·연극 팬',
    '관람 후 감상평을 남기고 싶은데 마땅한 앱이 없던 분',
    '예매한 공연을 잊지 않고 챙기고 싶은 분',
    '같은 작품을 여러 번 보고 N차 관람을 정리하고 싶은 분',
  ],
  notesTitle: '이용 안내',
  notes: [
    '로그인 없이도 바로 시작할 수 있어요.',
    '로그인하면 기록이 계정에 보관돼 기기를 바꿔도 이어져요.',
    '로그인하면 4자리 비밀번호로 앱 잠금을 걸 수 있어요.',
    'Premium을 구독하면 광고 없이, 티켓당 사진을 최대 5장까지 남길 수 있어요.',
    '공연 알림·관람 기록 리마인드·찜한 공연 종료 알림은 설정에서 따로 켜고 꺼요.',
    'Android 전용 앱이에요.',
  ],
  closing: {
    eyebrow: '여운 시작하기',
    titleLines: [ '객석의 불이 켜져도', '끝나지 않는 이야기' ],
    sub: '오늘의 감동이 아직 마음에 선명할 때, 여운에 담아 두세요.',
  },
  closingStub: { value: '여운', sub: SITE.platform },
};

// ---------- 나날 ----------

// A feature chapter of the 나날 scroll story: its copy beside the phone, and the captures the phone shows.
export type NanalChapter = {
  id: 'ledger' | 'stats' | 'assets' | 'capture';
  index: string;
  label: string;
  titleLines: [string, string];
  body: string;
  points: string[];
  // One or two captures: on the scroll stage the phone turns from the first to the second halfway through.
  screens: AppScreenshot[];
  // Labels that pop up beside the phone while the chapter plays (decoration; the points say the same).
  // `y` is the height on the capture (0-100) of what the label points at; `screen` which capture it belongs to.
  marks: { label: string; y: number; screen: 0 | 1 }[];
};

export type NanalInfo = HubApp & {
  // Its privacy policy only: no account, so no terms or account deletion page.
  legal: AppLegalLinks;
  nav: AppAnchor[];
  eyebrow: string;
  heroLede: string;
  heroMore: string;
  heroScreen: AppScreenshot;
  // The readout beside the hero phone, in a corner-bracket frame.
  hud: { chip: string; lines: string[] };
  // Two pills that float by the hero phone and fly past on scroll (decoration).
  floaters: { text: string; amount?: string }[];
  scrollHint: string;
  vision: { chip: string; titleLines: [string, string]; body: string };
  storyHeading: string;
  chapters: NanalChapter[];
  // The glass card beside the last chapter: what a payment notification leaves behind.
  captureCard: { title: string; items: string[]; note: string };
  privacy: {
    eyebrow: string;
    titleLines: [string, string];
    lede: string;
    cards: { label: string; title: string; body: string }[];
    facts: { value: string; label: string }[];
  };
  more: { label: string; items: { title: string; detail: string }[] };
  noticeTitle: string;
  recommendedTitle: string;
  recommendedFor: string[];
  notesTitle: string;
  notes: string[];
  closing: { eyebrow: string; titleLines: [string, string]; sub: string };
};

// Facts only from the app's own help text (src/features/help/help-content.ts), app.json and docs/plan.md
// (checked 2026-12-01). 나날 records what happened at the bank; it is not linked to any bank.
export const NANAL: NanalInfo = {
  slug: 'nanal',
  name: '나날',
  tagline: '가계부·자산 관리',
  catchphrase: '숫자는 정확하게, 기록은 나만 알게',
  summary:
    '하루의 지출부터 적금 회차, 순자산의 흐름까지. 나날은 모든 기록을 이 기기에만 저장하는 Android 가계부·자산 관리 앱이에요.',
  iconSrc: '/apps/nanal-icon.png',
  screenshotDir: '/apps/nanal/screens',
  // Not on Google Play yet: the pages say '출시 준비 중' until this flips (the URL is not linked before).
  released: false,
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.hskim.nanal',
  hubStub: '가계부·자산',
  // The policy is a page of this site (src/content/legal/nanal/privacy), like Yeoun's documents.
  legal: {
    privacyPolicyUrl: LEGAL.apps.nanal.documents.privacy.path,
  },
  nav: [
    { href: '#story-chapters', label: '주요 기능' },
    { href: '#privacy', label: '개인정보' },
    { href: '#support', label: '문의' },
  ],
  eyebrow: '나날 · 가계부·자산 관리',
  heroLede:
    '지출과 수입, 예금·적금과 순자산까지 한 앱에 차곡차곡 남겨요. 가입할 계정도, 기록을 받아 가는 서버도 없어요.',
  heroMore: '기능 둘러보기',
  heroScreen: {
    key: 'ledger',
    alt: '나날 가계부 탭 — 11월 지출과 예산 바, 확인할 알림 10건, 수입·지출·계, 30일에 묶인 내역',
  },
  hud: {
    chip: '이 기기에만',
    lines: [ '계정 없음', '서버 저장 없음', '백업은 암호화 파일로' ],
  },
  floaters: [
    { text: '예금·적금 만기 D-day' },
    { text: '결제 알림 자동 기록' },
  ],
  scrollHint: '스크롤해서 둘러보기',
  vision: {
    chip: '나날이 하는 일',
    titleLines: [ '하루하루 남긴 숫자가', '내 자산의 흐름이 되도록' ],
    body: '오늘 적은 한 줄이 예산 바와 분석, 계좌 잔액과 순자산까지 이어져요.',
  },
  storyHeading: '주요 기능',
  chapters: [
    {
      id: 'ledger',
      index: '01',
      label: '가계부·캘린더',
      titleLines: [ '하루씩 쌓이는 가계부,', '한 달은 캘린더로' ],
      body: '맨 위의 이번 달 지출과 예산 바 아래로 날짜별 내역이 이어져요. 캘린더 탭에서는 달력 칸마다 그날의 수입과 지출이 짧게 보여요.',
      points: [
        '예산 바의 눈금으로 오늘까지 써도 되는 지점을 확인해요',
        '캘린더에서 고른 날의 기록을 보고, + 버튼으로 그 날짜에 바로 적어요',
        '모든 기간의 기록을 내용·카테고리·결제 수단·금액으로 찾아요',
      ],
      screens: [
        { key: 'ledger', alt: '나날 가계부 탭 — 11월 지출과 예산 바, 확인할 알림 10건, 수입·지출·계, 30일에 묶인 내역' },
        { key: 'calendar', alt: '나날 캘린더 탭 — 11월 달력 칸마다 그날의 수입과 지출, 아래에 고른 날의 기록' },
      ],
      marks: [
        { label: '예산 바', y: 23, screen: 0 },
        { label: '날짜별 내역', y: 53, screen: 0 },
        { label: '그날의 수입·지출', y: 36, screen: 1 },
      ],
    },
    {
      id: 'stats',
      index: '02',
      label: '분석',
      titleLines: [ '어디에 썼는지,', '도넛 하나로 보여요' ],
      body: '주·월·년을 고르면 그 기간의 카테고리별 지출을 도넛과 목록으로 보여 줘요. 합계 아래에는 지난 기간 같은 때와 비교한 한 줄이 나와요.',
      points: [
        '카테고리를 누르면 하위 분류와 거래까지 자세히 봐요',
        '흐름 막대로 요일별·날짜별·월별 돈의 흐름을 봐요',
        '평균·최다 지출과 요일 패턴은 항목 편집에서 켜요',
      ],
      screens: [
        { key: 'stats', alt: '나날 분석 탭 — 11월 지출 합계와 전달 비교, 가장 큰 비중 주거·통신 38%의 카테고리 도넛과 목록' },
      ],
      marks: [
        { label: '지난 기간과 비교', y: 25, screen: 0 },
        { label: '카테고리 도넛', y: 38, screen: 0 },
        { label: '하위 분류로', y: 58, screen: 0 },
      ],
    },
    {
      id: 'assets',
      index: '03',
      label: '자산·적금',
      titleLines: [ '순자산의 흐름과', '적금 회차까지 한곳에' ],
      body: '자산 탭 맨 위에서 자산에서 부채를 뺀 순자산이 어떻게 변해 왔는지 보여 줘요. 예금·적금은 가입일·기간·이율을 넣으면 만기일과 받을 금액을 계산해요.',
      points: [
        '순자산은 라인과 캔들 차트로, 계좌는 종류별 묶음으로 봐요',
        '정부 기여금이 붙는 정책 적금은 기여금까지 따로 남겨요',
        '적금은 회차별 납입 이력과 만기 D-day를 한눈에 봐요',
      ],
      screens: [
        { key: 'assets', alt: '나날 자산 탭 — 최근 6개월 순자산 선 그래프와 추세 점선, 종류별 자산 도넛' },
        { key: 'savings', alt: '나날 청년 적금 상세 — 24회 중 18회까지 낸 금액 그래프, 만기 D-day, 회차별 납입 이력' },
      ],
      marks: [
        { label: '선·캔들 차트', y: 14, screen: 0 },
        { label: '추세 예상 점선', y: 31, screen: 0 },
        { label: '회차별 납입', y: 31, screen: 1 },
        { label: '만기 D-day', y: 57, screen: 1 },
        { label: '납입 이력', y: 80, screen: 1 },
      ],
    },
    {
      id: 'capture',
      index: '04',
      label: '빠른 기록·결제 알림',
      titleLines: [ '기록은 빠르게,', '결제 알림은 미리 준비해요' ],
      body: '+ 버튼을 누르면 빠른 기록이 열려요. 카드·페이 승인이나 은행 입출금 알림이 오면 기록을 대신 준비해 두고, 확인한 건만 가계부에 넣어요.',
      points: [
        '지출·수입·이체를 고르고 금액과 내용만 적으면 끝이에요',
        '같은 내용의 최근 기록으로 카테고리를 미리 골라 둬요',
        '알림 원문은 처리하면 바로 지우고, 기기 밖으로 보내지 않아요',
      ],
      screens: [
        { key: 'entry', alt: '나날 빠른 기록 시트 — 확인할 알림 먼저 확인, 날짜와 시간, 지출·수입·이체, 금액, 자주 쓰는 카테고리' },
      ],
      marks: [
        { label: '확인할 알림 먼저', y: 26, screen: 0 },
        { label: '지출·수입·이체', y: 48, screen: 0 },
      ],
    },
  ],
  captureCard: {
    title: '카드·페이 결제 알림에서 남기는 것',
    items: [ '금액', '결제한 곳', '시각', '카드 끝 4자리' ],
    note: '은행 입출금 알림은 금액·시각·계좌 끝 4자리와 보낸 분·받는 분 이름을 남겨요.',
  },
  privacy: {
    eyebrow: '개인정보',
    titleLines: [ '나날은 기록을', '기기 밖으로 보내지 않아요' ],
    lede: '나날의 모든 기록은 이 기기에만 저장돼요. 계정이나 서버가 없고, 가계부 기록은 기기 밖으로 보내지 않아요.',
    cards: [
      {
        label: '보관',
        title: '이 기기에만 저장',
        body: '가입할 계정이 없어 바로 시작해요. 기기를 바꾸거나 앱을 지우기 전에는 암호화 백업을 만들어 따로 보관해 주세요.',
      },
      {
        label: '백업',
        title: '내가 보관하는 암호화 백업',
        body: '모든 기록을 비밀번호로 잠근 파일로 만들어 Drive, 내 파일, 메신저처럼 원하는 곳에 직접 보관해요. 비밀번호를 잊으면 누구도, 나날도 열 수 없어요.',
      },
      {
        label: '광고',
        title: '광고와 기록은 따로',
        body: '나날에는 광고가 보여요. 광고를 위해 광고 식별자 같은 기기 정보는 Google에 전달될 수 있지만, 금액·카테고리·가맹점·계좌 같은 기록은 광고에 쓰지 않아요.',
      },
    ],
    facts: [
      { value: '0개', label: '만들어야 할 계정' },
      { value: '6자리', label: '앱 잠금 비밀번호, 지문·얼굴로도 열어요' },
      { value: '•••', label: '금액 숨기기로 모든 금액을 가려요' },
      { value: '끝 4자리', label: '결제 알림에서 남기는 카드 번호' },
    ],
  },
  more: {
    label: '그 밖에도',
    items: [
      {
        title: '백업·엑셀',
        detail: '암호화 백업과 복원, 엑셀로 내보내기·가져오기를 해요. 가져오기는 미리 본 뒤 합쳐 넣고, 마지막 가져오기만 통째로 되돌릴 수 있어요.',
      },
      {
        title: '앱 잠금·금액 숨기기',
        detail: '6자리 비밀번호와 지문·얼굴로 앱을 잠가요. 금액 숨기기를 켜면 모든 금액을 ••• 모양으로 가려요.',
      },
      {
        title: '다크 모드·색약 모드·글자 크기',
        detail: '라이트·다크 테마를 고르고, 색약 모드는 수입·지출 색을 파랑·황토색으로 바꿔요. 글자는 보통·크게·아주 크게 중에 골라요.',
      },
      {
        title: '외화 계좌',
        detail: '현금·입출금 계좌를 달러·엔·유로 같은 통화로 만들고, 직접 넣은 환율로 원화 평가액과 평균 환율 대비 손익을 함께 봐요.',
      },
      {
        title: '정책 적금 기여금',
        detail: '정부 기여금이 붙는 정책 적금은 상품을 고르면 가입 조건이 채워지고, 받은 기여금은 수입으로 따로 남겨요.',
      },
      {
        title: '항목 편집',
        detail: '가계부·분석·자산 탭에 보여 줄 항목을 고르고 순서를 바꿔요. 항목을 바꿔도 기록은 그대로예요.',
      },
    ],
  },
  noticeTitle: '시작하기 전에',
  recommendedTitle: '이런 분께 추천해요',
  recommendedFor: [
    '가계부와 예금·적금, 순자산을 한 앱에서 보고 싶은 분',
    '돈 기록을 어디에도 올리지 않고 내 기기에만 두고 싶은 분',
    '예금·적금의 회차와 만기를 한곳에서 챙기는 분',
    '카드 결제를 일일이 옮겨 적기 번거로웠던 분',
  ],
  notesTitle: '이용 안내',
  notes: [
    'Android 전용 앱이에요.',
    '가입이나 로그인 없이 바로 시작해요.',
    '모든 기록은 이 기기에만 저장돼요. 기기를 바꾸기 전에는 암호화 백업을 만들어 보관해 주세요.',
    '나날은 은행과 연결되지 않아요. 은행에서 일어난 일을 직접 기록해요. 환율도 직접 넣어요.',
    '결제 알림 자동 기록은 설명을 읽고 동의한 뒤 알림 접근을 허용하면 시작돼요.',
    '광고가 보여요. 광고 식별자 같은 기기 정보는 Google에 전달될 수 있고, 가계부 기록은 광고에 쓰지 않아요.',
  ],
  closing: {
    eyebrow: '나날 시작하기',
    titleLines: [ '오늘 적은 한 줄이', '내일의 흐름이 돼요' ],
    sub: '숫자는 정확하게, 기록은 내 기기에. 나날과 함께 하루씩 남겨 보세요.',
  },
};

export const APPS: HubApp[] = [ YEOUN, NANAL ];

// The hub entry of an app by its slug (a legal page's footer lists that app's documents); Yeoun if none matches.
export const appOf = (slug: string): HubApp => APPS.find((app) => app.slug === slug) ?? YEOUN;

export const HUB = {
  title: '앱 소개',
  sub: '앱마다 기능과 안내, 문의처를 한곳에 모았어요.',
  more: '자세히 보기',
};

export const NOT_FOUND = {
  title: '페이지를 찾을 수 없어요',
  body: '주소가 바뀌었거나 없는 페이지예요.',
  homeLink: '처음으로',
};

// Every string drawn in the display face. The face is fetched as a `text=` subset,
// so a character missing here would silently fall back to the body sans.
export const DISPLAY_STRINGS: string[] = [
  YEOUN.catchphrase,
  YEOUN.actsHeading,
  ...YEOUN.acts.flatMap((act) => act.titleLines),
  ...YEOUN.archive.titleLines,
  ...YEOUN.closing.titleLines,
  YEOUN.closingStub.value,
  ...APPS.flatMap((app) => [ app.name, app.hubStub ]),
  HUB.title,
  NOT_FOUND.title,
];
