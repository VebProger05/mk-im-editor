(() => {
  if (window.top !== window || window.crossOriginIsolated !== false ||
      !window.isSecureContext || !navigator.serviceWorker) return;
  const source = new URL('../isolation-worker.js', document.currentScript.src);
  const scope = new URL('./', source);
  const controller = navigator.serviceWorker.controller;
  if (controller && controller.scriptURL !== source.href) return;
  const key = 'mk-im:isolation-attempt:' + scope.pathname;
  try { if (sessionStorage.getItem(key)) return; }
  catch { return; }

  // Never reload over a student's interaction or a running preview.
  let interacted = false;
  const markInteraction = () => { interacted = true; };
  addEventListener('pointerdown', markInteraction, {capture:true, once:true});
  addEventListener('keydown', markInteraction, {capture:true, once:true});
  const reload = () => {
    if (interacted || window.crossOriginIsolated) return;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { return; }
    location.reload();
  };
  const changed = () => {
    if (navigator.serviceWorker.controller?.scriptURL === source.href) reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', changed, {once:true});
  navigator.serviceWorker.register(source.href, {scope:scope.pathname}).then(registration => {
    if (registration.active && navigator.serviceWorker.controller?.scriptURL === source.href) reload();
  }).catch(() => { /* The single-threaded model remains available. */ });
})();
