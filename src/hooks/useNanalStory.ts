import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';

import { onMediaChange } from '../lib/mediaQuery';

/*
 * 나날's scroll story (pages/Nanal, styles/nanal.css), after the MotionSites 'Moss Island' fly-in: one pinned
 * stage over a long runway. The hero headline blurs away while the camera pushes into the phone until its
 * screen fills the view; under a pine veil the vision statement resolves out of blur; the phone then lands
 * beside the feature chapters and its screen turns from the ledger to the calendar, analysis, assets,
 * savings and entry captures. One rAF loop writes CSS custom properties; CSS owns every transform.
 *
 * Everything else gets the stacked page (the same markup in the flow): reduced motion, a short window
 * (a phone on its side) and environments without matchMedia (tests).
 */
export const STORY_QUERY = '(prefers-reduced-motion: no-preference) and (min-height: 560px)';
const DESKTOP_QUERY = '(min-width: 1024px)';
const HOVER_QUERY = '(hover: hover) and (pointer: fine)';

export type StoryMode = 'stage' | 'stacked';

// Story timeline, as a fraction of the runway.
export const CHAPTER_START = 0.4;
export const CHAPTER_LEN = 0.13;
// Where the screen turns inside a two-capture chapter.
const TURN_AT = 0.065;
// Where '주요 기능' and the hero link land in chapter one: its rows, the turned screen and its label have settled.
export const CHAPTER_SETTLED = 0.095;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Which capture the stage phone shows at story progress `p`: each later capture fades in over the one before.
// Returns one opacity per capture in `turns` (the progress at which each capture after the first comes in).
export const screenOpacities = (p: number, turns: number[]) =>
  [ 1, ...turns.map((t) => seg(p, t - 0.012, t + 0.012)) ];

// The progress points at which the phone turns to its next capture, for chapters holding 1-2 captures each.
export const screenTurns = (screensPerChapter: number[]) => {
  const turns: number[] = [];
  screensPerChapter.forEach((count, i) => {
    const start = CHAPTER_START + i * CHAPTER_LEN;
    if (i > 0) {
      turns.push(start - 0.004);
    }
    if (count > 1) {
      turns.push(start + TURN_AT);
    }
  });
  return turns;
};

const readMode = (): StoryMode =>
  typeof window.matchMedia === 'function' && window.matchMedia(STORY_QUERY).matches ? 'stage' : 'stacked';

// Anything a keyboard or a screen reader's focus can land on.
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable=""], [contenteditable="true"]';
const holdsFocusIn = (el: HTMLElement | null) => !!el?.querySelector(FOCUSABLE);
const matches = (query: string) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;

type Geometry = {
  w: number;
  h: number;
  desktop: boolean;
  // Phone box (untransformed) and its resting centre, in stage coordinates.
  pw: number;
  ph: number;
  restX: number;
  restY: number;
  copyBottom: number;
  // Landed phone: its height and centre (wide screens; phones work theirs out per frame).
  landedH: number;
  landedX: number;
};

// Wide screens: the landed phone sits right of the copy column with room for the card (and the labels) beside
// it. It keeps its 0.76h height and 0.6w centre where they fit, and otherwise shrinks and moves into the gap
// between the copy and the card, so a tall narrow window (a 1024px-wide tablet upright) neither covers the
// copy nor pushes the card past the right edge.
export const landedLayout = ({ w, h, pw, ph, gutter, copyRight, cardW, markW }: {
  w: number;
  h: number;
  pw: number;
  ph: number;
  gutter: number;
  copyRight: number;
  cardW: number;
  markW: number;
}) => {
  const ratio = pw / ph;
  const left = copyRight + 32;
  // What the phone needs to its right: the card and its gap, or the labels (they scale with the phone).
  const reserve = (width: number) => Math.max(cardW + 44, markW * (width / pw));
  let width = h * 0.76 * ratio;
  for (let i = 0; i < 3; i += 1) {
    const room = w - gutter - reserve(width) - left;
    width = Math.max(180, Math.min(h * 0.76 * ratio, room));
  }
  const right = w - gutter - reserve(width);
  const x = clamp(w * 0.6, left + width / 2, Math.max(left + width / 2, right - width / 2));
  return { landedH: width / ratio, landedX: x, cardLeft: x + width / 2 + 44 };
};

function useNanalStory(screensPerChapter: number[]) {
  const [ mode, setMode ] = useState<StoryMode>(readMode);
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const chaptersKey = screensPerChapter.join(',');

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia(STORY_QUERY);
    const onChange = () => setMode(mq.matches ? 'stage' : 'stacked');
    onChange();
    return onMediaChange(mq, onChange);
  }, []);

  // The stage loop. Runs only while the stage is on; leaves nothing behind when it stops.
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (mode !== 'stage' || !section || !stage) {
      return undefined;
    }
    const q = <T extends Element>(sel: string) => Array.from(stage.querySelectorAll<T>(sel));
    const rig = stage.querySelector<HTMLElement>('[data-nn="rig"]');
    const headline = stage.querySelector<HTMLElement>('[data-nn="headline"]');
    const screens = q<HTMLElement>('[data-nn="screen"]');
    const visionWords = q<HTMLElement>('[data-nn="vision-word"]');
    const chapters = q<HTMLElement>('[data-nn="chapter"]');
    const floaters = q<HTMLElement>('[data-nn="floater"]');
    const card = stage.querySelector<HTMLElement>('[data-nn="card"]');
    const vision = stage.querySelector<HTMLElement>('[data-nn="vision"]');
    const turns = screenTurns(chaptersKey.split(',').map(Number));
    const visionFocus = holdsFocusIn(vision);
    const chapterFocus = chapters.map(holdsFocusIn);
    const cardFocus = holdsFocusIn(card);
    // The last chapter's start: the capture card plays inside it.
    const cardStart = CHAPTER_START + (chapters.length - 1) * CHAPTER_LEN;
    const set = (el: HTMLElement | null, key: string, value: number | string) =>
      el?.style.setProperty(key, typeof value === 'number' ? value.toFixed(4) : value);
    // Boolean attributes the loop drives (data-active, inert), written only when one turns, not every frame.
    const flags = new Map<HTMLElement, Map<string, boolean>>();
    const flag = (el: HTMLElement | null, attr: string, on: boolean) => {
      if (!el) {
        return;
      }
      const own = flags.get(el) ?? new Map<string, boolean>();
      flags.set(el, own);
      if (own.get(attr) === on) {
        return;
      }
      own.set(attr, on);
      if (on) {
        el.setAttribute(attr, '');
      } else {
        el.removeAttribute(attr);
      }
    };
    // A layer out of sight leaves the tab order (inert) only when it holds something focusable: the
    // vision, chapter and card copy hold none today, and inert on read-only copy would drop it from the
    // accessibility tree too, so a screen reader (which neither scrolls the page nor reaches inert nodes)
    // could not read the feature story at all. Read-only copy stays readable while it is visually hidden.
    const hide = (el: HTMLElement | null, hidden: boolean, focusable: boolean) => {
      if (focusable) {
        flag(el, 'inert', hidden);
      }
    };

    let geo: Geometry | null = null;
    const hero = stage.querySelector<HTMLElement>('[data-nn="hero"]');
    const caption = stage.querySelector<HTMLElement>('[data-nn="caption"]');
    const measure = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const desktop = matches(DESKTOP_QUERY);
      if (headline && rig) {
        if (desktop) {
          // The resting phone starts a clear gap below the headline's last line, so the screen never sits
          // on the letters (2026-12-01: the reference's tuck-under read as clutter). The caption sits
          // bottom-left (CSS).
          const lines = headline.querySelectorAll<HTMLElement>('.mask-line');
          const last = lines[lines.length - 1] ?? headline;
          const fs = parseFloat(window.getComputedStyle(headline).fontSize) || 80;
          // The mask line's offsetParent is the hero layer (the headline itself is not positioned).
          const top = (hero?.offsetTop ?? 0) + last.offsetTop + last.offsetHeight + fs * 0.3;
          stage.style.setProperty('--rest-top', `${Math.round(top)}px`);
          stage.style.removeProperty('--cap-top');
          stage.style.removeProperty('--float-top');
        } else {
          // Phones: headline, then the caption, then the phone rising from the bottom edge.
          const capTop = (hero?.offsetTop ?? 0) + (hero?.offsetHeight ?? 0) + 16;
          const capBottom = capTop + (caption?.offsetHeight ?? 0);
          const restTop = capBottom + 32;
          stage.style.setProperty('--cap-top', `${Math.round(capTop)}px`);
          stage.style.setProperty('--rest-top', `${Math.round(restTop)}px`);
          // The two pills drift over the phone's top, never over the headline or the caption: from the
          // phone's top edge, lifted only as far as the bottom of the window needs (both stacked take ~100px),
          // and never above the caption's bottom.
          const floatTop = Math.max(capBottom + 12, Math.min(restTop + 18, h - 112));
          stage.style.setProperty('--float-top', `${Math.round(floatTop)}px`);
        }
      }
      const pw = rig?.offsetWidth ?? 300;
      const ph = rig?.offsetHeight ?? 660;
      const restX = (rig?.offsetLeft ?? w / 2 - pw / 2) + pw / 2;
      const restY = (rig?.offsetTop ?? h - ph) + ph / 2;
      // Phones: the landed phone stays below the tallest chapter's copy.
      const copyBottom = chapters.reduce((max, el) => Math.max(max, el.offsetTop + el.offsetHeight), 0);
      let landedH = Math.min(h * 0.5, 460);
      let landedX = w / 2;
      if (desktop) {
        const first = chapters[0];
        const marks = q<HTMLElement>('[data-nn="mark"]');
        const layout = landedLayout({
          w,
          h,
          pw,
          ph,
          gutter: first?.offsetLeft ?? 40,
          copyRight: first ? first.offsetLeft + first.offsetWidth : w * 0.4,
          cardW: card?.offsetWidth ?? 260,
          markW: marks.reduce((max, el) => Math.max(max, el.offsetWidth), 0),
        });
        ({ landedH, landedX } = layout);
        stage.style.setProperty('--card-left', `${Math.round(layout.cardLeft)}px`);
        stage.style.removeProperty('--card-top');
        stage.style.removeProperty('--card-bottom');
        stage.removeAttribute('data-card-over');
      } else {
        // Phones: the card comes in on its own beat, under the last chapter's copy where it fits.
        const lastChapter = chapters[chapters.length - 1];
        const lastBottom = lastChapter ? lastChapter.offsetTop + lastChapter.offsetHeight : 0;
        const cardH = card?.offsetHeight ?? 200;
        const top = Math.min(lastBottom + 20, h - cardH - 16);
        stage.style.setProperty('--card-top', `${Math.round(Math.max(top, 0))}px`);
        // A window too short for both: the card takes the points' place (they were read on the phone beat).
        if (top < lastBottom + 8) {
          stage.setAttribute('data-card-over', '');
        } else {
          stage.removeAttribute('data-card-over');
        }
        stage.style.setProperty('--card-bottom', 'auto');
        stage.style.removeProperty('--card-left');
      }
      geo = { w, h, desktop, pw, ph, restX, restY, copyBottom, landedH, landedX };
    };

    const hover = matches(HOVER_QUERY);
    let sp = -1;
    let sx = 0;
    let sy = 0;
    let mx = 0;
    let my = 0;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      raf = 0;
      if (!geo) {
        measure();
      }
      const g = geo as Geometry;
      const rect = section.getBoundingClientRect();
      const run = Math.max(1, section.offsetHeight - window.innerHeight);
      const p = clamp(-rect.top / run);
      const dt = Math.min(64, now - last);
      last = now;
      sp = sp < 0 ? p : sp + (p - sp) * (1 - Math.pow(0.86, dt / 16.7));
      if (Math.abs(p - sp) < 0.0002) {
        sp = p;
      }
      sx += (mx - sx) * 0.06;
      sy += (my - sy) * 0.06;
      const px = hover ? sx : 0;
      const py = hover ? sy : 0;

      // Hero: the headline blurs and lifts away, the caption and hint fade first.
      const hero = seg(sp, 0.02, 0.1);
      const cap = seg(sp, 0.01, 0.05);
      set(stage, '--h', hero);
      set(stage, '--cap', cap);
      // Faded is gone: past halfway the caption, hint and readout let clicks through (the hero link would catch
      // taps on the chapter copy above it), and once out of sight they leave the tab order too.
      const heroState = cap >= 1 && hero * 1.6 >= 1 ? 'gone' : cap > 0.5 ? 'fading' : '';
      if (heroState) {
        stage.setAttribute('data-hero', heroState);
      } else {
        stage.removeAttribute('data-hero');
      }
      set(stage, '--sx', px);
      set(stage, '--sy', py);

      // Phone: push in until the screen fills the view (A), then, hidden by the veil, land beside the chapters (B).
      const veilIn = seg(sp, 0.13, 0.215);
      const veilOut = seg(sp, 0.31, 0.39);
      set(stage, '--veil', veilIn * (1 - veilOut));
      let dx: number;
      let dy: number;
      let s: number;
      let blur: number;
      let opacity = 1;
      if (sp < 0.28) {
        const k = easeInOut(seg(sp, 0.03, 0.235));
        const fill = Math.max(g.w / g.pw, g.h / g.ph) * 1.3;
        dx = lerp(0, g.w / 2 - g.restX, k);
        dy = lerp(0, g.h / 2 - g.restY, k);
        s = lerp(1, fill, Math.pow(k, 1.6));
        blur = 10 * seg(sp, 0.12, 0.23);
      } else {
        const m = easeOut(seg(sp, 0.33, 0.41));
        const { landedH } = g;
        const scale = landedH / g.ph;
        const cy = g.desktop ? g.h * 0.54 : Math.max(g.h - landedH * 0.42, g.copyBottom + 24 + landedH / 2);
        // Phones: the phone sinks away before the card comes in, so the card never covers its capture.
        const sink = g.desktop ? 0 : easeInOut(seg(sp, cardStart + 0.09, cardStart + 0.12));
        dx = g.landedX - g.restX;
        dy = cy - g.restY + (1 - m) * 60 + sink * landedH * 0.5;
        s = scale * (0.94 + 0.06 * m);
        blur = (1 - m) * 6 + sink * 4;
        opacity = m * (1 - sink);
      }
      set(stage, '--pdx', `${(dx - px * 14).toFixed(1)}px`);
      set(stage, '--pdy', `${(dy - py * 10).toFixed(1)}px`);
      set(stage, '--ps', s);
      set(stage, '--pb', `${blur.toFixed(2)}px`);
      set(stage, '--po', opacity);

      screenOpacities(sp, turns).forEach((o, i) => set(screens[i] ?? null, '--o', o));

      // Two pills fly past the camera on the push-in.
      const fp = seg(sp, 0.02, 0.2);
      set(stage, '--fp', fp);
      set(stage, '--fe', fp * fp);
      floaters.forEach((el) => {
        el.style.visibility = fp >= 1 ? 'hidden' : '';
      });

      // Layers out of sight leave the tab order (inert, see hide): the vision statement outside its beat,
      // every chapter but the one playing, and the card before it comes in.

      // Vision: each word resolves out of blur, then the block lifts away.
      const vIn = seg(sp, 0.17, 0.26);
      const vOut = seg(sp, 0.3, 0.36);
      set(stage, '--vin', vIn);
      set(stage, '--vout', vOut);
      visionWords.forEach((el, i) => set(el, '--k', clamp(vIn * 1.6 - i * 0.08)));
      hide(vision, !(vIn > 0 && vOut < 1), visionFocus);

      // Chapters: in over a short window, out before the next one comes.
      chapters.forEach((el, i) => {
        const c = CHAPTER_START + i * CHAPTER_LEN;
        const inK = seg(sp, c, c + 0.035);
        const outK = i === chapters.length - 1 ? 0 : seg(sp, c + 0.105, c + 0.125);
        set(el, '--in', inK);
        set(el, '--out', outK);
        const active = inK > 0.5 && outK < 0.5;
        flag(el, 'data-active', active);
        hide(el, !active, chapterFocus[i]);
        el.querySelectorAll<HTMLElement>('[data-nn="point"]').forEach((row, j) => {
          set(row, '--k', easeOut(seg(sp, c + 0.03 + j * 0.012, c + 0.06 + j * 0.012)) * (1 - outK));
        });
        // A two-capture chapter: the first capture's labels leave as the screen turns, the second's come after.
        const turn = c + TURN_AT;
        const marks = Array.from(stage.querySelectorAll<HTMLElement>(`[data-nn="mark"][data-chapter="${i}"]`));
        const turning = marks.some((mark) => mark.dataset.screen === '1');
        [ '0', '1' ].forEach((screen) => {
          marks.filter((mark) => mark.dataset.screen === screen).forEach((mark, j) => {
            const start = (screen === '0' ? c + 0.025 : turn + 0.008) + j * 0.012;
            const leave = screen === '0' && turning ? 1 - seg(sp, turn - 0.014, turn - 0.002) : 1;
            set(mark, '--k', seg(sp, start, start + 0.022) * leave * (1 - outK));
          });
        });
      });

      if (card) {
        // Wide screens: beside the phone as the last chapter plays. Phones: its own beat, after the phone sinks.
        const at = g.desktop ? cardStart + 0.03 : cardStart + 0.11;
        const cardK = easeInOut(seg(sp, at, at + 0.05));
        set(card, '--k', cardK);
        set(stage, '--ck', cardK);
        set(card, '--draw', seg(sp, at + 0.01, at + 0.07));
        hide(card, cardK <= 0.5, cardFocus);
      }

      set(stage, '--prog', sp);

      const settling = Math.abs(p - sp) > 0.0002 || Math.abs(mx - sx) > 0.001 || Math.abs(my - sy) > 0.001;
      if (settling) {
        raf = requestAnimationFrame(frame);
      }
    };

    const kick = () => {
      if (!raf) {
        raf = requestAnimationFrame(frame);
      }
    };
    const onResize = () => {
      geo = null;
      kick();
    };
    const onPointer = (event: PointerEvent) => {
      mx = event.clientX / window.innerWidth - 0.5;
      my = event.clientY / window.innerHeight - 0.5;
      kick();
    };

    stage.setAttribute('data-live', '');
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', onResize);
    if (hover) {
      window.addEventListener('pointermove', onPointer, { passive: true });
    }
    // The headline's box moves once the fonts are in; measure again then (unless the loop has stopped).
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) {
        onResize();
      }
    }, () => undefined);
    kick();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      stage.removeAttribute('data-live');
      stage.removeAttribute('data-hero');
      stage.removeAttribute('data-card-over');
      stage.removeAttribute('style');
      q<HTMLElement>('[style]').forEach((el) => {
        [ '--o', '--k', '--in', '--out', '--draw' ].forEach((key) => el.style.removeProperty(key));
        el.style.visibility = '';
        el.removeAttribute('data-active');
      });
      flags.forEach((own, el) => own.forEach((_on, attr) => el.removeAttribute(attr)));
    };
  }, [ mode, chaptersKey ]);

  // '주요 기능' and the hero link go to chapter one on the stage (the story's top is the hero itself). On the
  // stacked page their '#story-chapters' href already points at the chapters' heading.
  const onStoryClick = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    const section = sectionRef.current;
    if (mode !== 'stage' || !section) {
      return;
    }
    event.preventDefault();
    const run = section.offsetHeight - window.innerHeight;
    const top = section.getBoundingClientRect().top + window.scrollY + run * (CHAPTER_START + CHAPTER_SETTLED);
    const reduce = matches('(prefers-reduced-motion: reduce)');
    window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  }, [ mode ]);

  return { mode, sectionRef, stageRef, onStoryClick };
}

export default useNanalStory;
