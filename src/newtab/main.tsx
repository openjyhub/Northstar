import { render } from 'preact';
import { preload, peek } from '../lib/storage';
import { ensureReviewStart } from '../lib/organize';
import { setLang } from '../i18n';
import { App } from './App';
import './styles.css';

(async () => {
  await preload();
  await ensureReviewStart();
  const s = peek('settings');
  await setLang(s.lang);
  if (s.theme !== 'auto') document.documentElement.dataset.theme = s.theme;
  document.documentElement.dataset.bg = s.background;
  render(<App />, document.getElementById('app')!);
})();
