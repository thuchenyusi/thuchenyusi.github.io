(() => {
  'use strict';
  const meta = document.querySelector('meta[name="site-release"]');
  const valid = /^[a-f0-9]{16}$/;
  const issued = Number(meta?.dataset.issued);
  if (!valid.test(meta?.content || '') || !Number.isSafeInteger(issued) || issued <= 0 || !meta.dataset.manifest) return;

  const stamp = meta.content;
  const channel = new URL(meta.dataset.manifest, location.href);
  if (channel.origin !== location.origin) return;
  const worker = meta.dataset.worker;
  if (worker && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(worker, {updateViaCache:'none'}).catch(() => {});
  }

  const freshPage = new URL(location.href);
  if (freshPage.searchParams.has('site_refresh')) {
    freshPage.searchParams.delete('site_refresh');
    try { history.replaceState(history.state, '', freshPage.href); } catch {}
  }

  const notice = document.createElement('aside');
  notice.className = 'site-update';
  notice.setAttribute('aria-label','网站更新');
  notice.hidden = true;
  const text = document.createElement('p');
  text.setAttribute('role','status');
  const later = document.createElement('button');
  later.type = 'button';
  later.textContent = '稍后';
  const update = document.createElement('button');
  update.type = 'button';
  update.className = 'site-update-primary';
  update.textContent = '刷新页面';
  notice.append(text,later,update);
  document.body.append(notice);

  let current, ignored, lastCheck = -Infinity, checking = false, confirming = false;
  const unsafe = () => document.documentElement.getAttribute('data-site-unsaved') || '';
  function paint() {
    notice.hidden = !current || current.revision === ignored;
    const warning = unsafe();
    text.textContent = warning ? '网站有新版本。'+warning : '网站有新版本。';
    update.textContent = confirming && warning ? '仍然刷新' : '刷新页面';
  }
  function dismiss() {
    if (current) ignored = current.revision;
    confirming = false;
    paint();
  }
  later.addEventListener('click', dismiss);
  update.addEventListener('click', () => {
    if (!current || current.revision === ignored) return;
    if (unsafe() && !confirming) {
      confirming = true;
      paint();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set('site_refresh',current.revision+'-'+Date.now());
    location.replace(url.href);
  });
  new MutationObserver(() => { confirming = false; paint(); }).observe(document.documentElement,
    {attributes:true,attributeFilter:['data-site-unsaved']});

  async function check() {
    if (document.hidden || checking || Date.now() - lastCheck < 3000) return;
    checking = true;
    lastCheck = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(),8000);
    try {
      const url = new URL(channel);
      // Also bypass any older service worker that matches only by URL.
      url.searchParams.set('check',String(lastCheck));
      const res = await fetch(url,{cache:'no-store',signal:controller.signal});
      if (!res.ok) return;
      const next = await res.json();
      if (!valid.test(next?.revision || '') || !Number.isSafeInteger(next.issued) || next.issued < issued) return;
      // Don't let a stale edge response hide a newer version already found.
      if (current && next.issued < current.issued) return;
      if (next.revision !== current?.revision) confirming = false;
      current = next.revision !== stamp && next.issued > issued ? next : null;
      paint();
    } catch { /* Offline or a failed check must not disturb the page. */ }
    finally { clearTimeout(timeout); checking = false; }
  }
  document.addEventListener('visibilitychange',check);
  for (const event of ['focus','pageshow','online']) window.addEventListener(event,check);
  setInterval(check,60_000);
  check();
})();
