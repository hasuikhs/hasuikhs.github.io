import { Link, Navigate, useParams } from 'react-router-dom';

import BackToTop from '../components/BackToTop';
import SiteFooter from '../components/SiteFooter';
import SiteHeader from '../components/SiteHeader';
import { SITE, appOf } from '../data/apps';
import useDocumentTitle from '../hooks/useDocumentTitle';
import {
  LEGAL_LABELS,
  fill,
  formatDate,
  legalApp,
  legalContent,
  legalDoc,
  legalDocKeys,
  listedVersions,
  pageTitleOf,
} from '../lib/legal';
import type { LegalAppKey, LegalDoc, LegalDocKey, LegalVersion } from '../lib/legal';
import NotFound from './NotFound';

type LegalNoticeProps = {
  strong: string;
  detail: string;
  doc: LegalDoc;
};

// The line heading an earlier version or the one to come, with a link to the version in force.
function LegalNotice({ strong, detail, doc }: LegalNoticeProps) {
  return (
    <p className="legal-notice">
      <strong>{ strong }</strong>{ ' ' }
      <span>{ detail }</span>{ ' ' }
      <Link to={ doc.path }>{ fill(LEGAL_LABELS.toCurrent, { name: doc.name }) }</Link>
    </p>
  );
}

// A revision announced and not yet in force: its notice as written (content/legal/<app>/<doc>/<date>.notice.md,
// rendered at build time) above the version in force, and a link to it. The page drops it on the effective date
// (lib/legal legalDoc). Outside the status region, so switching versions does not read it out again.
function LegalAnnouncement({ doc }: { doc: LegalDoc }) {
  const { upcoming } = doc;
  const notice = upcoming && legalContent(doc.app, doc.key, upcoming.date)?.notice;
  if (!upcoming || !notice) {
    return null;
  }
  return (
    <aside className="legal-announce" aria-label={ fill(LEGAL_LABELS.announcement, { name: doc.name }) }>
      <div className="legal-announce__body" dangerouslySetInnerHTML={ { __html: notice.join('') } } />
      <p className="legal-announce__more">
        <Link to={ upcoming.path }>{ fill(LEGAL_LABELS.toUpcoming, { name: doc.name }) }</Link>
      </p>
    </aside>
  );
}

type LegalPageProps = {
  doc: LegalDoc;
  version: LegalVersion;
  title: string;
  html: string;
};

// One version of a document. The version links switch by route; this component (and so the link with focus
// on it) stays mounted across the switch, and the notice slot (a status region, there on every version) reads
// out that an earlier one is showing.
// The page keeps the site's own look on every app (나날's palette belongs to its intro page alone, App PageGuard).
function LegalPage({ doc, version, title, html }: LegalPageProps) {
  const app = legalApp(doc.app);
  // The served HTML of each route has its own title (pageMeta.json); the page sets the same one.
  useDocumentTitle(pageTitleOf(version.path) ?? `${app.name} ${doc.name}`);
  const [ current ] = doc.versions;
  // The app's other documents only (나날 has its privacy policy alone, so it links to none).
  const others = legalDocKeys(doc.app).filter((key) => key !== doc.key).map((key) => legalDoc(doc.app, key));

  return (
    <>
      <a className="skip-link" href="#main">{ SITE.skipLink }</a>
      <SiteHeader
        back={ { to: app.path, label: app.backLabel } }
        entrance={ false }
        className="site-header--text"
      />
      <main id="main" className="container legal">
        { version.current && <LegalAnnouncement doc={ doc } /> }
        <div className="legal__notice" role="status">
          { version.upcoming && (
            <LegalNotice
              doc={ doc }
              strong={ LEGAL_LABELS.upcomingNotice }
              detail={ fill(LEGAL_LABELS.upcomingDetail, { date: formatDate(version.date), current: formatDate(current.date), name: doc.name }) }
            />
          ) }
          { !version.current && !version.upcoming && (
            <LegalNotice
              doc={ doc }
              strong={ LEGAL_LABELS.previous }
              detail={ fill(LEGAL_LABELS.previousDetail, { name: doc.name, date: formatDate(current.date) }) }
            />
          ) }
        </div>
        <article className="legal-doc">
          <h1 className="legal-doc__title">{ title }</h1>
          { /* The same markup as the served HTML (scripts/legal-docs.js staticMarkup), so nothing moves when the
               script takes over. Links, not a select: arrow keys never switch the version. */ }
          <div className="legal-doc__tools">
            <div className="legal-doc__versions" role="group" aria-labelledby="legal-versions-label">
              <span className="legal-doc__label" id="legal-versions-label">{ LEGAL_LABELS.version }</span>
              <span className="legal-doc__version-links">
                { listedVersions(doc).map((option) => (
                  <Link
                    key={ option.date }
                    to={ option.path }
                    aria-current={ option.path === version.path ? 'page' : undefined }
                  >
                    { option.label }
                  </Link>
                )) }
              </span>
            </div>
            { others.map((other) => (
              <Link key={ other.key } className="legal-doc__other" to={ other.path }>
                { fill(LEGAL_LABELS.toOther, { name: other.name }) }
              </Link>
            )) }
          </div>
          { /* Rendered from the markdown at build time (scripts/legal-docs.js), every text escaped there. */ }
          <div className="legal-doc__body" dangerouslySetInnerHTML={ { __html: html } } />
        </article>
      </main>
      { /* The footer lists this app's documents, not another app's. */ }
      <SiteFooter app={ appOf(app.key) } />
      <BackToTop />
    </>
  );
}

type LegalProps = {
  app: LegalAppKey;
  doc: LegalDocKey;
};

// /yeoun/terms/ is the version in force, /yeoun/terms/2026-11-10/ an earlier one, /yeoun/privacy/2026-12-25/ one
// announced and not yet in force. The version in force under its own date goes to the plain path; a date that is
// not a version is not found. Which version is in force follows today's date in Korea (lib/legal legalDoc), so an
// announced version takes over the plain path on its effective date without a new build.
function Legal({ app: appKey, doc: key }: LegalProps) {
  const { version: date } = useParams();
  const doc = legalDoc(appKey, key);
  const [ current ] = doc.versions;
  if (date === current.date) {
    return <Navigate to={ current.path } replace />;
  }
  const version = date === undefined ? current : listedVersions(doc).find((candidate) => candidate.date === date);
  const content = version && legalContent(appKey, key, version.date);
  if (!version || !content) {
    return <NotFound />;
  }
  return <LegalPage doc={ doc } version={ version } title={ content.title } html={ content.blocks.join('') } />;
}

export default Legal;
