import React, { Suspense, lazy, useLayoutEffect } from 'react';
import './App.css';
import './styles/ticket.css';
import './styles/stage.css';
import './styles/sections.css';
import './styles/legal.css';
import './styles/nanal-paper.css';
import { Routes, Route, matchPath, useLocation, useNavigationType } from 'react-router-dom';

import AccountDeletion from './pages/AccountDeletion';
import Home from './pages/Home';
import Legal from './pages/Legal';
import Yeoun from './pages/Yeoun';
import NotFound from './pages/NotFound';
import PAGE_META from './data/pageMeta.json';
import useDocumentTitle from './hooks/useDocumentTitle';
import { LEGAL_APP_KEYS, accountDeletion, allLegalDocs } from './lib/legal';
import { setPageIcons, setPageThemeColors } from './lib/theme';
import type { PageIcons } from './lib/theme';

// 나날's page comes in its own chunk, its styles (styles/nanal.css) with it: Yeoun's pages and the hub never
// download them.
const Nanal = lazy(() => import('./pages/Nanal'));

// '/yeoun/terms/' -> '/yeoun/terms': a route path, which matches with or without the trailing slash.
const routePath = (path: string) => path.replace(/\/$/, '');

// A link to another page opens it at the top (React Router keeps the scroll position otherwise: '자세히
// 보기' on the hub opened the app page part way down). Back and forward leave it to the browser's restore.
function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType !== 'POP') {
      window.scrollTo(0, 0);
    }
  }, [ pathname, navigationType ]);
  return null;
}

// The icons the served HTML of a path has (pageMeta.json `icon`, `appleTouchIcon`: 나날's pages), or null for
// the site's. A path with no served page of its own (the not-found page, under /nanal too) has the site's.
const pageIconsAt = (pathname: string): PageIcons | null => {
  const sitePath = pathname.toLowerCase().replace(/\/?$/, '/');
  const page = Object.values(PAGE_META).find((entry) => 'path' in entry && entry.path === sitePath);
  return page && 'icon' in page ? { icon: page.icon, appleTouchIcon: page.appleTouchIcon } : null;
};

// Per-page marks on the document, kept in step with the route on every navigation.
// 나날's palette belongs to its page alone (pages/Nanal sets and clears it). Anywhere else, nothing of it stays
// on <html>: not from the shell's first-paint script, not from a page that left without clearing it.
// The tab icon follows the page: 나날's on 나날's pages, the site's everywhere else, as each path is served.
export const NANAL_PATH = '/nanal';
function PageGuard() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    setPageIcons(pageIconsAt(pathname));
    if (matchPath(NANAL_PATH, pathname)) {
      return;
    }
    if (document.documentElement.hasAttribute('data-app')) {
      document.documentElement.removeAttribute('data-app');
      setPageThemeColors(null);
    }
  }, [ pathname ]);
  return null;
}

// While that chunk loads: the page's paper already (styles/nanal-paper.css, from <html data-app>) and its
// title, nothing else, so neither the site's colours nor a half-drawn page flash before it. Its palette mark
// comes off when it unmounts; the page itself sets it again in the same commit.
function NanalLoading() {
  useDocumentTitle(PAGE_META.nanal.title);
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-app', 'nanal');
    return () => html.removeAttribute('data-app');
  }, []);
  return <div className="nanal-loading" aria-busy="true" style={ { minHeight: '100vh' } } />;
}

function App() {
  return (
    <div className="app">
      <ScrollToTop />
      <PageGuard />
      <Routes>
        <Route path="/" element={ <Home /> }/>
        <Route path="/yeoun" element={ <Yeoun /> } />
        { /* Each app's documents (src/content/legal/legal.json): the version in force at the plain path
             (/yeoun/terms, /nanal/privacy), earlier ones by date. */ }
        { allLegalDocs().flatMap((doc) => [
          <Route key={ doc.path } path={ routePath(doc.path) } element={ <Legal app={ doc.app } doc={ doc.key } /> } />,
          <Route key={ `${doc.path}:version` } path={ `${routePath(doc.path)}/:version` } element={ <Legal app={ doc.app } doc={ doc.key } /> } />,
        ]) }
        { /* Deleting the account, in the app or by mail without it (legal.json accountDeletion; Yeoun only). */ }
        { LEGAL_APP_KEYS.flatMap((app) => {
          const guide = accountDeletion(app);
          return guide ? [ <Route key={ guide.path } path={ routePath(guide.path) } element={ <AccountDeletion app={ app } /> } /> ] : [];
        }) }
        <Route path={ NANAL_PATH } element={ <Suspense fallback={ <NanalLoading /> }><Nanal /></Suspense> } />
        <Route path="*" element={ <NotFound /> } />
      </Routes>
      <div className="page-grain" aria-hidden="true" />
    </div>
  );
}

export default App;
