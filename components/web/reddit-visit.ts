// Session-only attribution. Event requests carry no trip, referrer, or visitor ID.
const seen = new Set<string>();
type Stage = 'visit' | 'route_submitted' | 'route_ready';

function has(key: string) {
  try { return seen.has(key) || sessionStorage.getItem(key) === '1'; }
  catch { return seen.has(key); }
}

export function recordRedditStage(stage: Stage) {
  const prefix = 'scootroute.reddit.';
  if (navigator.doNotTrack === '1') return;
  if (!has(prefix + 'visit')) {
    if (stage !== 'visit') return;
    const tagged = new URLSearchParams(location.search).get('utm_source') === 'reddit';
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    if (!tagged && !/(^|\.)reddit\.com$/.test(host) && host !== 'redd.it') return;
  }
  const key = prefix + stage;
  if (has(key)) return;
  seen.add(key);
  try { sessionStorage.setItem(key, '1'); } catch { /* Fall back to this page visit. */ }
  void fetch('/api/campaign/reddit/' + stage, {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
  }).catch(() => {});
}
