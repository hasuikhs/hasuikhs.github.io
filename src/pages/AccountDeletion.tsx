import { Link } from 'react-router-dom';

import BackToTop from '../components/BackToTop';
import SiteFooter from '../components/SiteFooter';
import SiteHeader from '../components/SiteHeader';
import { SITE, appOf } from '../data/apps';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { LEGAL_LABELS, accountDeletion, accountDeletionContent, fill, legalApp, legalDoc, pageTitleOf } from '../lib/legal';
import type { LegalAppKey } from '../lib/legal';
import NotFound from './NotFound';

type AccountDeletionProps = {
  app: LegalAppKey;
};

// How to delete an app's account and its data, in the app or by mail without it: the page Google Play's account
// deletion policy links to (only Yeoun has accounts). The text is src/content/legal/<app>/account-deletion.md,
// rendered at build time; the served HTML holds the same markup (scripts/legal-docs.js accountDeletionMarkup), so
// it reads without JavaScript.
function AccountDeletion({ app: appKey }: AccountDeletionProps) {
  const guide = accountDeletion(appKey);
  const content = accountDeletionContent(appKey);
  if (!guide || !content) {
    return <NotFound />;
  }
  return <AccountDeletionPage app={ appKey } path={ guide.path } title={ content.title } html={ content.blocks.join('') } />;
}

type AccountDeletionPageProps = {
  app: LegalAppKey;
  path: string;
  title: string;
  html: string;
};

function AccountDeletionPage({ app: appKey, path, title, html }: AccountDeletionPageProps) {
  const app = legalApp(appKey);
  useDocumentTitle(pageTitleOf(path) ?? title);
  const privacy = legalDoc(appKey, 'privacy');

  return (
    <>
      <a className="skip-link" href="#main">{ SITE.skipLink }</a>
      <SiteHeader
        back={ { to: app.path, label: app.backLabel } }
        entrance={ false }
        className="site-header--text"
      />
      <main id="main" className="container legal">
        <article className="legal-doc legal-doc--guide">
          <h1 className="legal-doc__title">{ title }</h1>
          { /* The policy this page restates, where the documents link to each other. */ }
          <div className="legal-doc__tools">
            <Link className="legal-doc__other" to={ privacy.path }>
              { fill(LEGAL_LABELS.toOther, { name: privacy.name }) }
            </Link>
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

export default AccountDeletion;
