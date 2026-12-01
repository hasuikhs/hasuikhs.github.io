import SupportLinks from './SupportLinks';
import { SITE, YEOUN } from '../data/apps';
import type { HubApp } from '../data/apps';

type SiteFooterProps = {
  // Whose documents the footer links to: Yeoun's unless a page says otherwise (나날's page lists its own).
  app?: HubApp;
  // The hub lists every app's documents, in this order.
  apps?: HubApp[];
  // The hub names the app before each document, since it lists more than one app.
  named?: boolean;
};

function SiteFooter({ app = YEOUN, apps, named = false }: SiteFooterProps) {
  return (
    // The menu's '문의' (#support) scrolls here: terms and contact live only in the footer.
    <footer className="site-footer" id="support">
      <div className="container site-footer__inner">
        <SupportLinks apps={ apps ?? [ app ] } named={ named } />
        <p className="site-footer__legal">{ SITE.playTrademark }</p>
      </div>
    </footer>
  );
}

export default SiteFooter;
