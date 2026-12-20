(() => {
  const key = location.hash.slice(1);
  if (!key) return;
  const cacheKey = 'mk-preview:' + key;
  let pages, active, frame;
  function show(name) {
    if (!Object.hasOwn(pages, name)) return;
    active = name;
    document.title = active + ' · Предпросмотр';
    if (!frame) {
      frame = document.createElement('iframe');
      frame.title = 'Страница проекта';
      frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups');
      document.body.replaceChildren(frame);
    }
    frame.srcdoc = pages[name];
  }
  function load(data) {
    if (!data || typeof data.pages !== 'object' || !data.pages || typeof data.active !== 'string') return;
    pages = data.pages;
    show(data.active);
  }
  window.addEventListener('message', event => {
    if (window.opener && event.source === window.opener && event.origin === location.origin &&
        event.data?.kind === 'mk-preview-data' && event.data.key === key) {
      window.opener = null;
      try { sessionStorage.setItem(cacheKey, JSON.stringify(event.data)); } catch {}
      load(event.data);
    } else if (frame && event.source === frame.contentWindow && typeof event.data?.__nav === 'string') {
      const target = window.MkProjectFiles.resolvePath(event.data.__nav, active);
      if (target && Object.hasOwn(pages, target)) show(target);
    }
  });
  if (window.opener) window.opener.postMessage({kind:'mk-preview-ready', key}, location.origin);
  else { try { load(JSON.parse(sessionStorage.getItem(cacheKey))); } catch {} }
})();
