/* Project Pages share an origin. Keep every site's work in its own namespace. */
(() => {
  const root = new URL('../', document.currentScript.src);
  const pages = document.querySelector('meta[name="mk-im-edition"]')?.content === 'pages';
  window.MkPlatform = Object.freeze({
    pages,
    storageKey: name => pages ? 'mk-im:' + root.pathname + ':' + name : name,
  });
})();
