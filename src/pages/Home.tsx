import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';

import MaskLines from '../components/MaskLines';
import SiteFooter from '../components/SiteFooter';
import StoreStatus from '../components/StoreStatus';
import ThemeToggle from '../components/ThemeToggle';
import Ticket from '../components/Ticket';
import { APPS, HUB, SITE } from '../data/apps';
import type { HubApp } from '../data/apps';
import PAGE_META from '../data/pageMeta.json';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useEntrance from '../hooks/useEntrance';
import useMediaQuery from '../hooks/useMediaQuery';
import '../styles/hub.css';

const delay = (d: string) => ({ '--d': d } as CSSProperties);

// The card shape per app slug. Yeoun keeps its theatre ticket; 나날 is a ledger page in its own Ink & Pine
// (src/styles/hub.css), never a copy of the ticket's perforation, stub or punch holes.
const LEDGER_SLUGS = new Set([ 'nanal' ]);

type CardProps = {
  app: HubApp;
  isPhone: boolean;
};

// Name, tagline, summary and the two actions: the same words on every card, whatever its shape.
function CardBody({ app, icon }: { app: HubApp; icon?: ReactNode }) {
  return (
    <>
      { icon }
      <h2 className="hub-card__name display">{ app.name }</h2>
      <p className="hub-card__tagline">{ app.tagline }</p>
      <p className="hub-card__summary">{ app.summary }</p>
      <div className="hub-card__actions">
        { /* The visible words stay '자세히 보기'; the name tells the apps' links apart. */ }
        <Link className="btn" to={ `/${app.slug}` } aria-label={ `${app.name} ${HUB.more}` }>{ HUB.more }</Link>
        <StoreStatus app={ app } height={ 40 } eager />
      </div>
    </>
  );
}

const hubIcon = (app: HubApp) => <img className="hub-icon" src={ app.iconSrc } alt="" width={ 96 } height={ 96 } />;

// Yeoun: poster | body | perforation | stub.
function TicketCard({ app, isPhone }: CardProps) {
  const icon = hubIcon(app);
  return (
    <Ticket
      orientation={ isPhone ? 'v' : 'h' }
      className="ticket--hub"
      poster={ isPhone ? undefined : <div className="hub-poster">{ icon }</div> }
      body={ <CardBody app={ app } icon={ isPhone ? icon : undefined } /> }
      stub={ isPhone ? (
        <p className="micro">{ app.hubStub } · { SITE.platform }</p>
      ) : (
        <p className="hub-stub">
          <span className="hub-stub__label display">{ app.hubStub }</span>
          <span className="micro">{ SITE.platform }</span>
        </p>
      ) }
    />
  );
}

// 나날: a ledger page as wide and tall as the ticket, but two columns only (cover | body) with nothing on the
// right, so it never reads as a ticket's stub. The category is the cover's label under a ledger's double rule;
// on a phone (no cover) it heads the page instead.
function LedgerCard({ app, isPhone }: CardProps) {
  const icon = hubIcon(app);
  const head = (
    <p className="hub-ledger__head">
      <span className="hub-ledger__label display">{ app.hubStub }</span>
      <span className="micro">{ SITE.platform }</span>
    </p>
  );
  return (
    <div className={ `hub-ledger${isPhone ? ' hub-ledger--v' : ''}` } data-testid="hub-ledger">
      { !isPhone && <div className="hub-ledger__cover" data-testid="hub-ledger-cover">{ icon }{ head }</div> }
      <div className="hub-ledger__body">
        { isPhone && head }
        <CardBody app={ app } icon={ isPhone ? icon : undefined } />
      </div>
    </div>
  );
}

// The hub: one card per app. An app not on Google Play yet says so where its badge will go (StoreStatus).
function Home() {
  useDocumentTitle(PAGE_META.hub.title);
  const isPhone = useMediaQuery('(max-width: 767px)');
  useEntrance('home');

  return (
    <>
      <div className="container page-tools appear appear--soft">
        <ThemeToggle />
      </div>
      <main className="container hub">
        <h1 className="hub__title display">
          <MaskLines lines={ [ HUB.title ] } delays={ [ '.1s' ] } />
        </h1>
        <p className="hub__sub appear appear--soft" style={ delay('.25s') }>{ HUB.sub }</p>
        <ul className="app-list appear appear--rise" style={ delay('.35s') }>
          { APPS.map((app) => (
            <li key={ app.slug } data-app={ app.slug }>
              { LEDGER_SLUGS.has(app.slug)
                ? <LedgerCard app={ app } isPhone={ isPhone } />
                : <TicketCard app={ app } isPhone={ isPhone } /> }
            </li>
          )) }
        </ul>
      </main>
      <SiteFooter apps={ APPS } named />
    </>
  );
}

export default Home;
