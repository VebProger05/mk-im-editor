export const practiceChecks = {
  html: 'На странице есть заголовок, счётчик и обе кнопки.',
  css: 'Файл style.css подключён, цвет и размер счётчика совпадают с заданием.',
  start: 'При открытии страницы счётчик показывает 0.',
  increment: 'Два нажатия на кнопку увеличения дают 1 и 2.',
  reset: 'Сброс возвращает 0, а следующее увеличение даёт 1.',
  script: 'Файл script.js подключён и выполняется без ошибок.',
};

function runInPracticeFrame(files, key) {
  const harness = document.currentScript;
  const nonce = harness.nonce;
  harness.remove();

  const parsed = new DOMParser().parseFromString(files.html, 'text/html');
  const references = (node, attribute, name) =>
    node.getAttribute(attribute)?.trim().split(/[?#]/)[0].replace(/^\.\//, '') === name;
  const stylesheet = Array.from(parsed.querySelectorAll('link[rel~="stylesheet"]'))
    .find(node => references(node, 'href', 'style.css'));
  const script = Array.from(parsed.querySelectorAll('script[src]')).find(node => references(node, 'src', 'script.js'));
  parsed.querySelectorAll('script, style, link, iframe, object, embed, base, meta[http-equiv]')
    .forEach(node => node.remove());

  document.documentElement.className = parsed.documentElement.className;
  document.body.className = parsed.body.className;
  document.body.replaceChildren(...parsed.body.childNodes);

  if (stylesheet) {
    const style = document.createElement('style');
    style.nonce = nonce;
    style.textContent = files.css;
    document.head.append(style);
  }

  const counter = document.getElementById('count');
  const increment = document.getElementById('increment');
  const reset = document.getElementById('reset');
  const heading = document.querySelector('h1');
  const hasControls = increment instanceof HTMLButtonElement && reset instanceof HTMLButtonElement;
  const css = counter && getComputedStyle(counter);
  const checks = {
    html: Boolean(counter && heading?.textContent.trim() && hasControls),
    css: Boolean(stylesheet && css?.color === 'rgb(37, 99, 235)' && Number.parseFloat(css.fontSize) >= 24),
    start: false,
    increment: false,
    reset: false,
    script: false,
  };

  let failed = false;
  window.addEventListener('error', () => { failed = true; });
  window.addEventListener('unhandledrejection', () => { failed = true; });
  const nextPaint = () => new Promise(resolve => setTimeout(resolve, 40));
  const displayed = () => counter?.textContent.trim();
  const supportedScript = script && ['', 'text/javascript', 'application/javascript', 'module'].includes(script.type);

  window.addEventListener('load', async () => {
    await nextPaint();
    checks.start = displayed() === '0';
    if (hasControls) {
      increment.click();
      await nextPaint();
      const one = displayed();
      increment.click();
      await nextPaint();
      checks.increment = one === '1' && displayed() === '2';
      reset.click();
      await nextPaint();
      const zero = displayed();
      increment.click();
      await nextPaint();
      checks.reset = zero === '0' && displayed() === '1';
    }
    checks.script = Boolean(supportedScript && files.js.trim() && !failed);
    parent.postMessage({practice: key, checks}, '*');
  }, {once: true});

  if (supportedScript) {
    const studentScript = document.createElement('script');
    studentScript.nonce = nonce;
    studentScript.type = script.type;
    studentScript.textContent = files.js;
    document.body.append(studentScript);
  }
}

export function checkPractice(projectFiles, signal) {
  const files = new Map(projectFiles.map(file => [file.name, file.text]));
  const names = ['index.html', 'style.css', 'script.js'];
  const missing = names.filter(name => !files.get(name)?.trim());
  if (missing.length) throw new Error('Создайте и заполните файлы ' + missing.join(', ') + '.');

  const parts = {html: files.get(names[0]), css: files.get(names[1]), js: files.get(names[2])};
  const input = JSON.stringify(parts).replace(/</g, '\\u003c');
  const key = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const nonce = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'Проверка учебного проекта';
  frame.sandbox.add('allow-scripts');
  frame.srcdoc = '<!doctype html><meta charset="utf-8">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
    + 'script-src \'nonce-' + nonce + '\'; style-src \'nonce-' + nonce + '\'; base-uri \'none\'; form-action \'none\'">'
    + '<body><script nonce="' + nonce + '">(' + runInPracticeFrame.toString() + ')(' + input + ', '
    + JSON.stringify(key) + ')</scr' + 'ipt>';

  return new Promise((resolve, reject) => {
    function finish(error, checks) {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
      signal?.removeEventListener('abort', abort);
      frame.remove();
      if (error) reject(error);
      else resolve(checks);
    }

    function receive(event) {
      if (event.source !== frame.contentWindow || event.data?.practice !== key) return;
      const checks = event.data.checks;
      if (!checks || Object.keys(practiceChecks).some(name => typeof checks[name] !== 'boolean')) return;
      finish(null, checks);
    }

    function abort() {
      finish(new DOMException('Проверка отменена.', 'AbortError'));
    }

    const timer = setTimeout(() => {
      finish(new Error('Проверка заняла слишком много времени. Проверьте код и запустите её ещё раз.'));
    }, 6000);
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, {once: true});
    window.addEventListener('message', receive);
    document.body.append(frame);
  });
}
