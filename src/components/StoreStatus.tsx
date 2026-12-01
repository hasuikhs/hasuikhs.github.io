import { SITE } from '../data/apps';
import type { AppStore } from '../data/apps';
import PlayStoreButton from './PlayStoreButton';
import type { BADGE_HEIGHTS } from './PlayStoreButton';

type StoreStatusProps = {
  app: AppStore;
  height?: typeof BADGE_HEIGHTS[number];
  eager?: boolean;
  className?: string;
};

// The official Play badge once the app is released; until then a plain line saying so, never a link to a
// listing that does not exist yet. Flipping `released` in src/data/apps.ts turns every one of these.
function StoreStatus({ app, height = 48, eager = false, className }: StoreStatusProps) {
  if (app.released) {
    return <PlayStoreButton href={ app.playStoreUrl } height={ height } eager={ eager } className={ className } />;
  }
  return (
    <p className={ `store-status${className ? ` ${className}` : ''}` } data-testid="store-upcoming">
      <span className="store-status__dot" aria-hidden="true" />
      { SITE.storeUpcoming }
    </p>
  );
}

export default StoreStatus;
