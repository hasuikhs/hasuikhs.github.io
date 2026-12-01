import { createElement as h } from 'react';
import { act, render, screen } from '@testing-library/react';

import useNanalStory, { CHAPTER_LEN, CHAPTER_START, STORY_QUERY, landedLayout } from './useNanalStory';

// The landed phone on wide screens: right of the copy column, with the capture card beside it and inside the
// window (styles/nanal.css: the copy column is min(500px, 36vw) wide; the card clamp(220px, 19vw, 290px)).
const phone = (w: number) => {
  const pw = Math.min(320, Math.max(250, w * 0.21));
  return { pw, ph: pw * (1200 / 540) + 18 };
};
const layoutAt = (w: number, h: number) => {
  const gutter = w >= 1280 ? 48 : 32;
  const copyRight = gutter + Math.min(500, w * 0.36);
  const cardW = Math.min(290, Math.max(220, w * 0.19));
  const { pw, ph } = phone(w);
  const out = landedLayout({ w, h, pw, ph, gutter, copyRight, cardW, markW: 150 });
  const width = out.landedH * (pw / ph);
  return { ...out, width, gutter, copyRight, cardW, phoneLeft: out.landedX - width / 2 };
};

test('a common wide window keeps the 0.76h phone at 0.6w', () => {
  const out = layoutAt(1440, 900);
  expect(out.landedH).toBeCloseTo(900 * 0.76);
  expect(out.landedX).toBeCloseTo(1440 * 0.6);
});

test.each([
  [ 1024, 1366 ],
  [ 1024, 768 ],
  [ 1100, 900 ],
  [ 1280, 720 ],
  [ 1440, 900 ],
  [ 1920, 1080 ],
])('at %ix%i the phone clears the copy and the card stays inside the window', (w, h) => {
  const out = layoutAt(w, h);
  expect(out.phoneLeft).toBeGreaterThanOrEqual(out.copyRight + 32 - 0.5);
  expect(out.cardLeft + out.cardW).toBeLessThanOrEqual(w - out.gutter + 0.5);
  expect(out.landedH).toBeLessThanOrEqual(h * 0.76 + 0.5);
});

// The stage loop takes what is out of sight out of the tab order (inert) when it holds something focusable:
// the vision block off its beat, every chapter but the one playing, the card before it comes in. Read-only
// copy is never made inert, so a screen reader can still read the whole story without scrolling.
describe('stage loop: hidden focusable layers are inert', () => {
  let frames: FrameRequestCallback[] = [];
  let clock = 0;
  let progress = 0;
  const realMatchMedia = window.matchMedia;

  beforeEach(() => {
    frames = [];
    clock = performance.now();
    window.matchMedia = ((query: string) => ({
      matches: query === STORY_QUERY,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    // jsdom lays nothing out: the section has no height, so the runway is 1px and progress is -top.
    jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ top: -progress, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }),
    );
  });

  afterEach(() => {
    window.matchMedia = realMatchMedia;
    jest.restoreAllMocks();
  });

  // Runs frames until the loop settles (each one 64ms later, the loop's largest step).
  const settle = () => act(() => {
    for (let i = 0; i < 200 && frames.length > 0; i += 1) {
      const next = frames.shift() as FrameRequestCallback;
      clock += 64;
      next(clock);
    }
  });

  // links: every layer holds a link (focusable); otherwise each is read-only copy, like the page's today.
  function Stage({ links = true }: { links?: boolean }) {
    const story = useNanalStory([ 1, 1 ]);
    const body = (text: string) => (links ? h('a', { href: `#${text}` }, text) : text);
    return h('section', { ref: story.sectionRef, 'data-testid': 'story', 'data-mode': story.mode },
      h('div', { ref: story.stageRef },
        h('div', { 'data-nn': 'vision', 'data-testid': 'vision' }, body('vision')),
        h('article', { 'data-nn': 'chapter', 'data-testid': 'chapter-0' }, body('one')),
        h('article', { 'data-nn': 'chapter', 'data-testid': 'chapter-1' }, body('two')),
        h('aside', { 'data-nn': 'card', 'data-testid': 'card' }, body('card'))));
  }

  test('at the top only the hero is live; scrolling hands it on chapter by chapter', () => {
    progress = 0;
    const { unmount } = render(h(Stage));
    expect(screen.getByTestId('story')).toHaveAttribute('data-mode', 'stage');
    settle();
    [ 'vision', 'chapter-0', 'chapter-1', 'card' ].forEach((id) => expect(screen.getByTestId(id)).toHaveAttribute('inert'));

    // The vision beat.
    progress = 0.25;
    window.dispatchEvent(new Event('scroll'));
    settle();
    expect(screen.getByTestId('vision')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('chapter-0')).toHaveAttribute('inert');

    // Chapter one playing.
    progress = CHAPTER_START + 0.06;
    window.dispatchEvent(new Event('scroll'));
    settle();
    expect(screen.getByTestId('vision')).toHaveAttribute('inert');
    expect(screen.getByTestId('chapter-0')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('chapter-0')).toHaveAttribute('data-active');
    expect(screen.getByTestId('chapter-1')).toHaveAttribute('inert');
    expect(screen.getByTestId('card')).toHaveAttribute('inert');

    // The last chapter, with the card in (on a phone, its own beat after the phone sinks).
    progress = CHAPTER_START + CHAPTER_LEN + 0.2;
    window.dispatchEvent(new Event('scroll'));
    settle();
    expect(screen.getByTestId('chapter-0')).toHaveAttribute('inert');
    expect(screen.getByTestId('chapter-1')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('card')).not.toHaveAttribute('inert');

    // Stopping the loop leaves nothing behind.
    const chapter = screen.getByTestId('chapter-0');
    unmount();
    expect(chapter).not.toHaveAttribute('inert');
  });

  test('read-only copy is never inert, so a screen reader reaches every chapter from the top', () => {
    const layers = [ 'vision', 'chapter-0', 'chapter-1', 'card' ];
    progress = 0;
    render(h(Stage, { links: false }));
    expect(screen.getByTestId('story')).toHaveAttribute('data-mode', 'stage');
    [ 0, 0.25, CHAPTER_START + 0.06, CHAPTER_START + CHAPTER_LEN + 0.2 ].forEach((at) => {
      progress = at;
      window.dispatchEvent(new Event('scroll'));
      settle();
      layers.forEach((id) => expect(screen.getByTestId(id)).not.toHaveAttribute('inert'));
    });
    // The playing chapter is still marked for the styles.
    expect(screen.getByTestId('chapter-1')).toHaveAttribute('data-active');
    expect(screen.getByTestId('chapter-0')).not.toHaveAttribute('data-active');
  });

  test('an unchanged layer is not written again on the next frame', () => {
    progress = CHAPTER_START + 0.06;
    render(h(Stage));
    settle();
    const chapter = screen.getByTestId('chapter-1');
    const write = jest.spyOn(chapter, 'setAttribute');
    const clear = jest.spyOn(chapter, 'removeAttribute');
    window.dispatchEvent(new Event('scroll'));
    settle();
    expect(write).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });
});
