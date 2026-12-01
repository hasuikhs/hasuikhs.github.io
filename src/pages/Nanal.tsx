import { Fragment, useLayoutEffect } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';

import BackToTop from '../components/BackToTop';
import { ArrowDownIcon } from '../components/Icons';
import MaskLines from '../components/MaskLines';
import ShotPicture from '../components/ShotPicture';
import SiteFooter from '../components/SiteFooter';
import SiteHeader from '../components/SiteHeader';
import StoreStatus from '../components/StoreStatus';
import { CONTACT_EMAIL, NANAL, SITE } from '../data/apps';
import type { AppScreenshot } from '../data/apps';
import PAGE_META from '../data/pageMeta.json';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useEntrance from '../hooks/useEntrance';
import useNanalStory from '../hooks/useNanalStory';
import useReveal from '../hooks/useReveal';
import { LEGAL_LABELS, fill } from '../lib/legal';
import { setPageThemeColors } from '../lib/theme';
import { joinDots } from '../lib/text';
// The page's own styles come with its chunk (App lazy-loads this page), so Yeoun's pages never fetch them.
import '../styles/nanal.css';

type Vars = Record<`--${string}`, string | number>;
const vars = (v: Vars) => v as CSSProperties;

// Browser bar colours of this page: its paper in each theme (styles/nanal.css; public/index.html sets them
// before the first paint too).
export const NANAL_BAR = { light: '#f4f5f6', dark: '#0c121c' } as const;

// The page's palette (Ink & Pine) lives on <html data-app="nanal"> while the page is shown, so the page,
// the shared header and footer and the canvas behind them all take it; leaving the page restores the site's.
function useNanalPalette() {
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-app', 'nanal');
    setPageThemeColors(NANAL_BAR);
    return () => {
      html.removeAttribute('data-app');
      setPageThemeColors(null);
    };
  }, []);
}

// '숫자는 정확하게, 기록은 나만 알게' -> two headline lines, the comma staying on line one.
const toLines = (text: string): string[] => text.replace(/,\s+/, ',\n').split('\n');
const words = (text: string) => joinDots(text).split(' ');

// Drawn widths: the stage phone up to ~330px (landed on a wide screen), 210-230px on phones.
const RIG_SIZES = '(max-width: 767px) 230px, 340px';
const FLOW_SIZES = '(max-width: 767px) 240px, 300px';

function Phone({ screens, sizes, eager = false, staged = false, decorative = false }: {
  screens: AppScreenshot[];
  sizes: string;
  eager?: boolean;
  staged?: boolean;
  // A capture read out elsewhere on the page (the stacked hero repeats chapter one's): drawn, not announced.
  decorative?: boolean;
}) {
  return (
    <div className="nn-phone">
      <div className="nn-phone__glass">
        { screens.map((shot) => (
          <div key={ shot.key } className="nn-phone__screen" data-nn={ staged ? 'screen' : undefined }>
            <ShotPicture
              base={ `${NANAL.screenshotDir}/${shot.key}` }
              alt={ decorative ? '' : shot.alt }
              width={ 540 }
              height={ 1200 }
              sizes={ sizes }
              eager={ eager }
            />
          </div>
        )) }
      </div>
    </div>
  );
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const FINE_HOVER = '(hover: hover) and (pointer: fine)';
const allowTilt = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(FINE_HOVER).matches && !window.matchMedia(REDUCED_MOTION).matches;

// The privacy cards lean toward the pointer (desktop only), like the reference's solution cards. Only once
// revealed: `data-tilt` then hands the card its own quick transform transition (styles/nanal.css) in place of
// the reveal's slow, staggered one (App.css '.js [data-reveal]', and the first screen's inline delay).
const tilt = (event: ReactPointerEvent<HTMLLIElement>) => {
  const card = event.currentTarget;
  if (!allowTilt() || !card.classList.contains('is-in')) {
    return;
  }
  if (!card.hasAttribute('data-tilt')) {
    card.setAttribute('data-tilt', '');
    card.style.removeProperty('transition-delay');
  }
  const box = card.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5;
  const y = (event.clientY - box.top) / box.height - 0.5;
  card.style.transform = `perspective(1000px) rotateY(${(x * 6).toFixed(2)}deg) rotateX(${(-y * 6).toFixed(2)}deg)`;
};
const untilt = (event: ReactPointerEvent<HTMLLIElement>) => {
  event.currentTarget.style.transform = '';
};

// Minimal line drawings for the privacy cards: the phone that keeps the records, the locked backup file,
// and ads kept apart from the ledger.
const CARD_ART = [
  (
    <svg key="keep" viewBox="0 0 120 120" aria-hidden="true">
      <rect x="38" y="14" width="44" height="92" rx="10" />
      <path d="M52 22h16" />
      <circle cx="60" cy="60" r="11" />
      <path d="M60 55v6l4 3" />
    </svg>
  ),
  (
    <svg key="backup" viewBox="0 0 120 120" aria-hidden="true">
      <path d="M34 16h36l18 18v70H34z" />
      <path d="M70 16v18h18" />
      <rect x="47" y="62" width="26" height="22" rx="4" />
      <path d="M52 62v-6a8 8 0 0 1 16 0v6" />
    </svg>
  ),
  (
    <svg key="apart" viewBox="0 0 120 120" aria-hidden="true">
      <rect x="14" y="30" width="38" height="60" rx="8" />
      <path d="M22 46h22M22 58h22M22 70h14" />
      <path d="M60 18v84" strokeDasharray="3 5" />
      <rect x="68" y="42" width="38" height="36" rx="8" />
      <path d="M80 60h14" />
    </svg>
  ),
];

function Nanal() {
  useDocumentTitle(PAGE_META.nanal.title);
  useNanalPalette();
  const story = useNanalStory(NANAL.chapters.map((chapter) => chapter.screens.length));
  const stage = story.mode === 'stage';
  useEntrance(`nanal-${story.mode}`);
  useReveal(`nanal-${story.mode}`);

  // On the stage, the chapters play by scroll position; only the stacked page reveals them as they come in.
  const flowReveal = (style?: Vars) => (stage ? {} : { 'data-reveal': '', style: style && vars(style) });
  const flowRevealLines = stage ? {} : { 'data-reveal-lines': '' };

  const { chapters, vision, privacy, more, closing, hud } = NANAL;
  const rigScreens = chapters.flatMap((chapter) => chapter.screens);
  const lastChapter = chapters.length - 1;

  return (
    <div className="nanal">
      <a className="skip-link" href="#main">{ SITE.skipLink }</a>
      <SiteHeader anchors={ NANAL.nav } onStoryClick={ story.onStoryClick } />
      <main id="main">
        <section className="nn-story" id="story" data-mode={ story.mode } data-testid="nanal-story" ref={ story.sectionRef } aria-label={ NANAL.name }>
          <div className="nn-stage" ref={ story.stageRef }>
            <div className="nn-backdrop" aria-hidden="true">
              <svg className="nn-backdrop__line" viewBox="0 0 1440 400" preserveAspectRatio="none">
                <path d="M0 380 C 200 372 360 350 520 340 S 760 300 900 270 S 1180 150 1440 40" pathLength="1" />
              </svg>
            </div>

            <div className="nn-hero" data-nn="hero">
              <p className="nn-chip appear appear--soft" style={ vars({ '--d': '.15s' }) }>{ NANAL.eyebrow }</p>
              <h1 className="nn-h1" data-nn="headline">
                <MaskLines lines={ toLines(NANAL.catchphrase) } delays={ [ '.25s', '.37s' ] } />
              </h1>
            </div>

            { /* The rig carries the scroll transform; its entrance runs on the inner box so the two never fight. */ }
            <div className="nn-rig" data-nn="rig">
              <div className="nn-rig__in appear appear--rise" style={ vars({ '--d': '.45s' }) }>
                { /* Stacked, the hero shows chapter one's capture again: its alt is read there, not twice. */ }
                <Phone screens={ stage ? rigScreens : [ NANAL.heroScreen ] } sizes={ RIG_SIZES } eager staged={ stage } decorative={ !stage } />
                { stage && (
                  <div className="nn-rig__marks" aria-hidden="true">
                    { chapters.flatMap((chapter, i) => chapter.marks.map((mark) => (
                      <span
                        key={ `${chapter.id}-${mark.label}` }
                        className="nn-mark"
                        data-nn="mark"
                        data-chapter={ i }
                        data-screen={ mark.screen }
                        style={ vars({ '--y': `${mark.y}%` }) }
                      >
                        <span className="nn-mark__label">{ mark.label }</span>
                      </span>
                    ))) }
                  </div>
                ) }
              </div>
            </div>

            { NANAL.floaters.map((floater, i) => (
              <div key={ floater.text } className={ `nn-floater nn-floater--${i + 1}` } data-nn="floater" aria-hidden="true">
                <div className="nn-floater__bob">
                  <span>{ floater.text }</span>
                  { floater.amount && <b className="nn-floater__amount">{ floater.amount }</b> }
                </div>
              </div>
            )) }

            <div className="nn-hud appear appear--fade" style={ vars({ '--d': '.9s' }) } aria-hidden="true">
              <span className="nn-hud__chip">{ hud.chip }</span>
              <ul className="nn-hud__lines">
                { hud.lines.map((line) => <li key={ line }>{ line }</li>) }
              </ul>
            </div>

            <div className="nn-caption" data-nn="caption">
              <p className="nn-caption__lede appear appear--soft" style={ vars({ '--d': '.55s' }) }>{ joinDots(NANAL.heroLede) }</p>
              <div className="nn-caption__actions appear appear--btn" style={ vars({ '--d': '.68s' }) }>
                <StoreStatus app={ NANAL } height={ 48 } eager />
                <a className="nn-link" href="#story-chapters" onClick={ story.onStoryClick }>
                  { NANAL.heroMore }
                  <ArrowDownIcon />
                </a>
              </div>
            </div>

            <div className="nn-hint appear appear--fade" style={ vars({ '--d': '1.1s' }) } aria-hidden="true">
              <span className="nn-hint__ring"><ArrowDownIcon /></span>
              { NANAL.scrollHint }
            </div>

            <div className="nn-veil" aria-hidden="true" />

            <div className="nn-vision" data-nn="vision">
              <p className="nn-chip nn-chip--on-pine" { ...flowReveal() }>{ vision.chip }</p>
              <h2 className="nn-vision__title" { ...flowReveal({ '--y': '40px' }) }>
                { vision.titleLines.map((line, li) => (
                  <span key={ line } className="nn-vision__line">
                    { li > 0 && ' ' }
                    { /* A real space after each word (not a margin), so the title reads as words, not one run. */ }
                    { words(line).map((word, wi, all) => (
                      <Fragment key={ `${word}-${wi}` }>
                        <span className="nn-vision__word" data-nn="vision-word">{ word }</span>
                        { wi < all.length - 1 && ' ' }
                      </Fragment>
                    )) }
                  </span>
                )) }
              </h2>
              <p className="nn-vision__body" { ...flowReveal({ '--rd': '120ms' }) }>{ joinDots(vision.body) }</p>
            </div>

            <div className="nn-chapters" id="story-chapters">
              <h2 className={ stage ? 'sr-only' : 'nn-chapters__title' } { ...flowReveal() }>{ NANAL.storyHeading }</h2>
              { chapters.map((chapter, i) => (
                <article key={ chapter.id } className={ `nn-chapter nn-chapter--${chapter.id}` } data-nn="chapter" aria-labelledby={ `nn-${chapter.id}` }>
                  <div className="nn-chapter__copy">
                    <p className="nn-chapter__label" { ...flowReveal() }>
                      <span className="nn-chapter__index" aria-hidden="true">{ chapter.index }<span> / 0{ chapters.length }</span></span>
                      { chapter.label }
                    </p>
                    <h3 id={ `nn-${chapter.id}` } className="nn-chapter__title" { ...flowRevealLines }>
                      <MaskLines lines={ chapter.titleLines } />
                    </h3>
                    <p className="nn-chapter__body" { ...flowReveal() }>
                      { words(chapter.body).map((word, wi, all) => (
                        <span key={ `${word}-${wi}` } className="nn-word" style={ vars({ '--wi': (wi / all.length).toFixed(3) }) }>
                          { word }{ wi < all.length - 1 ? ' ' : '' }
                        </span>
                      )) }
                    </p>
                    <ol className="nn-points" { ...flowReveal({ '--rd': '100ms' }) }>
                      { chapter.points.map((point, j) => (
                        <li key={ point } className="nn-points__row" data-nn="point">
                          <span className="nn-points__i" aria-hidden="true">{ String(j + 1).padStart(2, '0') }</span>
                          <span>{ joinDots(point) }</span>
                        </li>
                      )) }
                    </ol>
                  </div>
                  { !stage && (
                    <div className={ `nn-chapter__phones nn-chapter__phones--${chapter.screens.length}` } { ...flowReveal({ '--y': '60px', '--dur': '.9s' }) }>
                      { chapter.screens.map((shot) => <Phone key={ shot.key } screens={ [ shot ] } sizes={ FLOW_SIZES } />) }
                    </div>
                  ) }
                  { i === lastChapter && !stage && <CaptureCard /> }
                </article>
              )) }
            </div>
            { stage && <CaptureCard /> }

            <div className="nn-prog" aria-hidden="true"><span /></div>
          </div>
        </section>

        <section className="nn-privacy" id="privacy" aria-labelledby="nn-privacy-title">
          <div className="container">
            <div className="nn-privacy__head">
              <div>
                <p className="nn-chip" data-reveal="">{ privacy.eyebrow }</p>
                <h2 className="nn-h2" id="nn-privacy-title" data-reveal-lines="">
                  <MaskLines lines={ privacy.titleLines } />
                </h2>
              </div>
              <p className="nn-lede" data-reveal="" style={ vars({ '--rd': '120ms' }) }>{ joinDots(privacy.lede) }</p>
            </div>
            <ul className="nn-pcards">
              { privacy.cards.map((card, i) => (
                <li
                  key={ card.title }
                  className="nn-pcard"
                  data-reveal=""
                  style={ vars({ '--rd': `${i * 120}ms`, '--y': '30px' }) }
                  onPointerMove={ tilt }
                  onPointerLeave={ untilt }
                >
                  <div className="nn-pcard__art">{ CARD_ART[i] }</div>
                  <p className="nn-pcard__label">[ { card.label } ]</p>
                  <h3 className="nn-pcard__title">{ card.title }</h3>
                  <p className="nn-pcard__body">{ joinDots(card.body) }</p>
                </li>
              )) }
            </ul>
            <dl className="nn-facts">
              { privacy.facts.map((fact, i) => (
                <div key={ fact.label } className="nn-facts__cell" data-reveal="" style={ vars({ '--rd': `${i * 120}ms`, '--y': '24px' }) }>
                  <dt className="nn-facts__value">{ fact.value }</dt>
                  <dd className="nn-facts__label">{ joinDots(fact.label) }</dd>
                </div>
              )) }
            </dl>
            { /* The whole policy, on this site (src/content/legal/nanal/privacy); the footer links it too. */ }
            <p className="nn-privacy__policy" data-reveal="">
              <Link className="nn-link" to={ NANAL.legal.privacyPolicyUrl }>
                { fill(LEGAL_LABELS.toOther, { name: SITE.privacyPolicy }) }
              </Link>
            </p>
          </div>
        </section>

        <section className="nn-more" id="more" aria-labelledby="nn-more-title">
          <div className="container">
            <h2 className="nn-more__title" id="nn-more-title" data-reveal="">{ more.label }</h2>
            <ul className="nn-more__list">
              { more.items.map((item, i) => (
                <li key={ item.title } className="nn-more__item" data-reveal="" style={ vars({ '--rd': `${(i % 3) * 80}ms`, '--y': '16px' }) }>
                  <span className="nn-more__i" aria-hidden="true">{ String(i + 1).padStart(2, '0') }</span>
                  <h3 className="nn-more__name">{ item.title }</h3>
                  <p className="nn-more__detail">{ joinDots(item.detail) }</p>
                </li>
              )) }
            </ul>
          </div>
        </section>

        <section className="nn-notice" id="notice" aria-labelledby="nn-notice-title">
          <div className="container">
            <div className="nn-notice__card">
              <h2 className="nn-notice__title" id="nn-notice-title">{ NANAL.noticeTitle }</h2>
              <div className="nn-notice__cols">
                <div data-reveal="">
                  <h3 className="nn-notice__col-title">{ NANAL.recommendedTitle }</h3>
                  <ol className="nn-notice__list">
                    { NANAL.recommendedFor.map((item) => <li key={ item }>{ joinDots(item) }</li>) }
                  </ol>
                </div>
                <div data-reveal="" style={ vars({ '--rd': '150ms' }) }>
                  <h3 className="nn-notice__col-title">{ NANAL.notesTitle }</h3>
                  <ol className="nn-notice__list">
                    { NANAL.notes.map((note) => <li key={ note }>{ joinDots(note) }</li>) }
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="nn-closing" id="closing" aria-labelledby="nn-closing-title">
          <div className="container nn-closing__inner">
            <img className="nn-closing__icon" src={ NANAL.iconSrc } alt="" width={ 88 } height={ 88 } loading="lazy" data-reveal="" />
            <p className="nn-chip" data-reveal="">{ closing.eyebrow }</p>
            <h2 className="nn-h2" id="nn-closing-title" data-reveal-lines="">
              <MaskLines lines={ closing.titleLines } />
            </h2>
            <p className="nn-lede nn-closing__sub" data-reveal="" style={ vars({ '--rd': '100ms' }) }>{ joinDots(closing.sub) }</p>
            <div className="nn-closing__actions" data-reveal="" style={ vars({ '--rd': '200ms' }) }>
              <StoreStatus app={ NANAL } height={ 48 } />
              <a className="nn-link" href={ `mailto:${CONTACT_EMAIL}` }>
                { SITE.contact }
                <span className="nn-link__detail"> · { CONTACT_EMAIL }</span>
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter app={ NANAL } />
      <BackToTop />
    </div>
  );
}

function CaptureCard() {
  const { captureCard } = NANAL;
  return (
    <aside className="nn-card" data-nn="card" aria-labelledby="nn-card-title">
      <h3 className="nn-card__title" id="nn-card-title">{ joinDots(captureCard.title) }</h3>
      <ul className="nn-card__items">
        { captureCard.items.map((item, i) => (
          <li key={ item } style={ vars({ '--i': i }) }>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" pathLength="1" /></svg>
            { item }
          </li>
        )) }
      </ul>
      <p className="nn-card__note">{ joinDots(captureCard.note) }</p>
    </aside>
  );
}

export default Nanal;
