(function () {
  'use strict';

  const revision = /^[0-9a-f]{16}$/;
  const loaded = document.querySelector('meta[name="chupu-release"]')?.content;
  // A plain local copy and the standalone playtest do not have a build stamp.
  if (!revision.test(loaded || '') || new URLSearchParams(location.search).has('preview')) return;

  const prompt = document.getElementById('release-prompt');
  const message = document.getElementById('release-message');
  const game = document.getElementById('game-page');
  let pending = null, ignored = null, lastProbe = 0, checking = false;

  function paintPrompt() {
    if (pending) {
      message.textContent = game.dataset.screen === 'play' ? '有新版本，更新会结束当前对局。' : '有新版本。';
    }
    prompt.hidden = !pending;
  }

  async function check() {
    if (document.hidden || checking || Date.now() - lastProbe < 3000) return;
    lastProbe = Date.now();
    checking = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL('version.json', location.href);
      // cache: no-store bypasses HTTP cache; a fresh URL also avoids an
      // existing service worker's CacheStorage entry.
      url.searchParams.set('check', String(lastProbe));
      const response = await fetch(url, {cache:'no-store', signal:controller.signal});
      if (!response.ok) return;
      const next = (await response.json())?.revision;
      if (typeof next !== 'string' || !revision.test(next)) return;
      pending = next === loaded || next === ignored ? null : next;
      paintPrompt();
    } catch {
      // Offline or a failed probe should not affect a game already open.
    } finally {
      window.clearTimeout(timeout);
      checking = false;
    }
  }

  document.getElementById('release-later').addEventListener('click', () => {
    ignored = pending;
    pending = null;
    prompt.hidden = true;
  });
  document.getElementById('release-apply').addEventListener('click', () => {
    if (!pending) return;
    const url = new URL(location.href);
    url.searchParams.set('v', pending);
    url.searchParams.set('fresh', String(Date.now()));
    location.replace(url.href);
  });

  new MutationObserver(paintPrompt).observe(game, {attributes:true, attributeFilter:['data-screen']});
  document.addEventListener('visibilitychange', check);
  for (const event of ['focus','pageshow','online']) window.addEventListener(event, check);
  window.setInterval(check, 60_000);
  check();
})();
