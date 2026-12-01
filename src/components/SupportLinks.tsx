import { Link } from 'react-router-dom';

import { CONTACT_EMAIL, SITE } from '../data/apps';
import type { HubApp } from '../data/apps';

// The apps' documents (privacy policy, terms, account deletion: whichever each app has) and the contact as one
// compact row (the footer).
type SupportLinksProps = {
  apps: HubApp[];
  // Put the app's name before each document (the hub lists several apps, so '개인정보처리방침' alone is unclear).
  named?: boolean;
};

type SupportLink = {
  label: string;
  detail?: string;
  href: string;
};

// The documents are pages of this site (a path), opened in place; the contact is a mailto: link.
const isPage = (href: string) => href.startsWith('/');

// One app's documents, those it has: 나날 has its privacy policy alone, never another app's terms.
function documentsOf(app: HubApp, named: boolean): SupportLink[] {
  if (!app.legal) {
    return [];
  }
  const label = (name: string) => (named ? `${app.name} ${name}` : name);
  const { privacyPolicyUrl, termsUrl, accountDeletionUrl } = app.legal;
  return [
    { label: label(SITE.privacyPolicy), href: privacyPolicyUrl },
    ...(termsUrl ? [ { label: label(SITE.terms), href: termsUrl } ] : []),
    ...(accountDeletionUrl ? [ { label: label(SITE.accountDeletion), href: accountDeletionUrl } ] : []),
  ];
}

function SupportLinks({ apps, named = false }: SupportLinksProps) {
  const links: SupportLink[] = [
    ...apps.flatMap((app) => documentsOf(app, named)),
    { label: SITE.contact, detail: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` },
  ];

  return (
    <ul className="support-links">
      { links.map((link) => {
        const label = (
          <span className="support-links__label">
            { link.label }
            { link.detail && <span className="support-links__detail"> · { link.detail }</span> }
          </span>
        );
        return (
          <li key={ link.href }>
            { isPage(link.href) ? (
              <Link className="support-links__link" to={ link.href }>{ label }</Link>
            ) : (
              <a className="support-links__link" href={ link.href }>{ label }</a>
            ) }
          </li>
        );
      }) }
    </ul>
  );
}

export default SupportLinks;
