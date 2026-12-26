import { useEffect, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { STORE_REVIEW_URL } from '../../lib/config';
import { claimAsk, shouldAsk } from '../../lib/rating';
import { useStored } from '../../lib/storage';
import { Btn, Icon } from './ui';

/** Let the cleanup settle first; the undo toast stays usable above the card */
const DELAY = 1000;

/**
 * Shown once per device, in a corner: no overlay, no focus change, no badge. It waits until the user is
 * not in the middle of something (`busy`) and goes away when they leave the page.
 */
export function RatingCard({ busy }: { busy: boolean }) {
  const rating = useStored('rating');
  const [show, setShow] = useState(false);
  const ready = !!STORE_REVIEW_URL && shouldAsk(rating) && !busy;
  useEffect(() => {
    if (!ready) return;
    let timer = 0;
    const attempt = async () => {
      // Do not spend the only showing on a hidden tab or behind a dialog
      if (document.hidden || document.querySelector('dialog[open]')) timer = window.setTimeout(attempt, DELAY);
      else if (await claimAsk()) setShow(true);
    };
    timer = window.setTimeout(attempt, DELAY);
    return () => clearTimeout(timer);
  }, [ready, rating.cleanups]);
  if (!show || busy) return null;
  const close = () => setShow(false);
  return (
    <aside class="rate-card" aria-label={t('评价 Northstar', 'Rate Northstar')}>
      <span class="rate-icon"><Icon name="star" size={18} /></span>
      <div>
        <div class="rate-title">{t('收藏夹清爽多了', 'Your bookmarks are looking tidier')}</div>
        <div class="rate-text">{t('如果 Northstar 帮到了你，欢迎打个分。点星星就行，不用写字。只问这一次。', 'If Northstar helped, please rate it. Stars are enough, no need to write. We only ask once.')}</div>
        <div class="rate-acts">
          <a class="btn btn-sm" href={STORE_REVIEW_URL} target="_blank" rel="noreferrer" onClick={close}>{t('去打分', 'Rate it')}</a>
          <Btn small variant="ghost" onClick={close}>{t('不用了', 'No thanks')}</Btn>
        </div>
      </div>
    </aside>
  );
}
