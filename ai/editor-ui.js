if (window.require) {
  require.config({ paths: { vs: BASE + '/vs', 'emmet-monaco-es': 'ai/vendor/emmet-monaco-es/dist/emmet-monaco.min' } });
  require(['vs/editor/editor.main'], init, fail);
}

// ---------- Файлы ----------
function addFile(name, text) {
  let f = find(name);
  if (f) { f.model.setValue(text); return f; }
  const model = monaco.editor.createModel(text, langOf(name));
  model.updateOptions({ tabSize: S.tab, insertSpaces: true });
  model.__prev = text;
  model.onDidChangeContent(e => {
    if (RENAME) rtHandle(model, e);
    model.__prev = model.getValue();
    if (LINT) lintModel(model);
    clearTimeout(timer);
    timer = setTimeout(() => { persist(); if (S.auto) run(); }, 400);
  });
  f = { name, model, state: null };
  P.files.push(f);
  P.files.sort((a, b) => a.name.localeCompare(b.name));
  return f;
}
function validName(n, except) {
  n = (n || '').trim();
  if (!n) return null;
  if (/[\\:*?"<>|]/.test(n) || n.includes('..') || n.startsWith('/')) { alert('Недопустимое имя файла'); return null; }
  if (n !== except && find(n)) { alert('Файл «' + n + '» уже существует'); return null; }
  return n;
}
function activate(name) {
  if (P.active && find(P.active)) find(P.active).state = editor.saveViewState();
  P.active = name;
  const f = find(name);
  if (f) {
    if (!P.open.includes(name)) P.open.push(name);
    editor.setModel(f.model);
    if (f.state) editor.restoreViewState(f.state);
    editor.focus();
    $('empty').style.display = 'none';
    if (langOf(name) === 'html' && target !== name) { target = name; run(); }
  } else {
    P.active = '';
    editor.setModel(null);
    $('empty').style.display = 'grid';
  }
  renderTabs(); renderTree(); updatePos(); persist();
}
function closeTab(name) {
  const i = P.open.indexOf(name);
  if (i < 0) return;
  P.open.splice(i, 1);
  if (P.active === name) activate(P.open[i] || P.open[i - 1] || '');
  else { renderTabs(); persist(); }
}
function newFile() {
  const n = validName(prompt('Имя нового файла (например, about.html, app.js, theme.css):', ''));
  if (!n) return;
  addFile(n, '');
  activate(n); run();
}
function renameFile(name) {
  const n = validName(prompt('Новое имя файла:', name), name);
  if (!n || n === name) return;
  const f = find(name);
  if (target === name) target = n;
  f.name = n;
  monaco.editor.setModelLanguage(f.model, langOf(n));
  P.open = P.open.map(x => x === name ? n : x);
  if (P.active === name) P.active = n;
  P.files.sort((a, b) => a.name.localeCompare(b.name));
  renderTabs(); renderTree(); updatePos(); persist(); run();
}
function deleteFile(name) {
  if (!confirm('Удалить файл «' + name + '»?')) return;
  const f = find(name), wasActive = P.active === name;
  const i = P.open.indexOf(name);
  if (i >= 0) P.open.splice(i, 1);
  if (target === name) target = '';
  P.files = P.files.filter(x => x !== f);
  if (wasActive) { P.active = ''; editor.setModel(null); }
  f.model.dispose();
  if (wasActive) activate(P.open[i] || P.open[i - 1] || '');
  else { renderTabs(); renderTree(); persist(); }
  run();
}
function renderTabs() {
  const t = $('tabs');
  t.innerHTML = '';
  P.open.forEach(n => {
    const d = document.createElement('div');
    d.className = 'tab' + (n === P.active ? ' act' : '');
    d.textContent = n;
    d.onclick = () => activate(n);
    d.onauxclick = e => { if (e.button === 1) closeTab(n); };
    const x = document.createElement('button');
    x.className = 'x'; x.textContent = '×'; x.title = 'Закрыть';
    x.onclick = e => { e.stopPropagation(); closeTab(n); };
    d.appendChild(x);
    t.appendChild(d);
  });
  const p = document.createElement('button');
  p.className = 'plus'; p.textContent = '＋'; p.title = 'Новый файл'; p.onclick = newFile;
  t.appendChild(p);
}
function renderTree() {
  const t = $('tree');
  t.innerHTML = '';
  P.files.forEach(f => {
    const d = document.createElement('div');
    d.className = 'it' + (f.name === P.active ? ' act' : '');
    const i = document.createElement('i');
    i.style.background = COLOR[ext(f.name)] || '';
    const s = document.createElement('span');
    s.className = 'n'; s.textContent = f.name; s.title = f.name;
    const r = document.createElement('button');
    r.className = 'ib'; r.textContent = '✎'; r.title = 'Переименовать';
    r.onclick = e => { e.stopPropagation(); renameFile(f.name); };
    const x = document.createElement('button');
    x.className = 'ib'; x.textContent = '✕'; x.title = 'Удалить';
    x.onclick = e => { e.stopPropagation(); deleteFile(f.name); };
    d.append(i, s, r, x);
    d.onclick = () => activate(f.name);
    d.ondblclick = () => renameFile(f.name);
    t.appendChild(d);
  });
}

function init() {
  $('msg').remove();
  monaco.editor.defineTheme('ed-dark', { base: 'vs-dark', inherit: true, rules: [],
    colors: { 'editor.background': '#171624', 'editorGutter.background': '#171624' } });

  monaco.editor.defineTheme('study', { base: 'vs', inherit: true,
    rules: [
      { token: 'tag', foreground: '4338ca' }, { token: 'attribute.name', foreground: '0e7490' }, { token: 'attribute.value', foreground: '15803d' },
      { token: 'string', foreground: '15803d' }, { token: 'keyword', foreground: '7c3aed' }, { token: 'number', foreground: 'c2410c' },
      { token: 'comment', foreground: '8b8798', fontStyle: 'italic' }, { token: 'delimiter.html', foreground: '6b6676' }, { token: 'type', foreground: '0e7490' }],
    colors: { 'editor.background': '#fffdf8', 'editor.foreground': '#2b2a33', 'editorGutter.background': '#fffdf8',
      'editorLineNumber.foreground': '#b9b2a2', 'editorLineNumber.activeForeground': '#4f46e5', 'editor.selectionBackground': '#dcdcff',
      'editor.inactiveSelectionBackground': '#ececff', 'editor.lineHighlightBackground': '#f8f4ea', 'editorCursor.foreground': '#4f46e5',
      'editorIndentGuide.background1': '#eee7d8', 'editorSuggestWidget.background': '#fffdf8', 'editorSuggestWidget.border': '#e7dfcf',
      'editorSuggestWidget.selectedBackground': '#ececff', 'editorHoverWidget.background': '#fffdf8', 'editorHoverWidget.border': '#e7dfcf' } });

  editor = monaco.editor.create($('editor'), {
    model: null,
    theme: 'ed-dark',
    automaticLayout: true,
    fontSize: S.size,
    fontFamily: '"JetBrains Mono","Cascadia Code",Consolas,monospace',
    fontLigatures: true,
    wordWrap: S.wrap ? 'on' : 'off',
    minimap: { enabled: S.map },
    linkedEditing: true,
    autoClosingBrackets: 'always',
    autoClosingQuotes: 'always',
    autoSurround: 'languageDefined',
    formatOnPaste: true,
    formatOnType: true,
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true, indentation: true },
    stickyScroll: { enabled: true },
    smoothScrolling: true,
    cursorSmoothCaretAnimation: 'on',
    cursorBlinking: 'smooth',
    mouseWheelZoom: true,
    multiCursorModifier: 'alt',
    renderWhitespace: 'selection',
    scrollBeyondLastLine: false,
    quickSuggestions: { other: true, comments: false, strings: true },
    suggest: { showSnippets: true, preview: true },
    snippetSuggestions: 'top',
    padding: { top: 14, bottom: 14 },
    colorDecorators: true,
    folding: true,
    showFoldingControls: 'always',
    matchBrackets: 'always',
    occurrencesHighlight: 'singleFile',
    dragAndDrop: true,
    links: true
  });

  try { window.MkInstallEmmet(monaco,zoneInfo); } catch(e) { logLine('warn','Emmet: '+e.message); }

  const { KeyMod: M, KeyCode: K } = monaco;
  editor.addCommand(M.CtrlCmd | K.Enter, () => { persist(); run(); });
  editor.addCommand(M.CtrlCmd | K.KeyS, () => { persist(); run(); downloadActive(); });
  editor.addCommand(M.Alt | K.KeyZ, toggleWrap);
  editor.onDidChangeCursorPosition(updatePos);
  editor.onDidChangeCursorSelection(updatePos);

  const p = loadProject();
  p.files.forEach(f => addFile(f.n, f.c));
  P.open = (Array.isArray(p.open) ? p.open : []).filter(n => find(n));
  syncButtons();
  S.ext = (Array.isArray(S.ext) ? S.ext : []).filter(id => EXT.some(x => x.id === id));
  if (!S.rt) { S.rt = true; if (!S.ext.includes('tool-renametag')) S.ext.push('tool-renametag'); saveSettings(); }   // Auto Rename Tag включён по умолчанию
  if (!S.hints) { S.hints = true; if (!S.ext.includes('tool-hints')) S.ext.push('tool-hints'); saveSettings(); }   // подсказки включены по умолчанию
  S.ext.forEach(id => { const x = EXT.find(e => e.id === id); if (x.cat !== 'lib') enable(x).catch(err => logLine('warn', 'Не удалось загрузить «' + x.name + '»: ' + (err.message || err))); });
  applyTheme();
  if (!Array.isArray(S.custom)) S.custom = [];
  S.custom.forEach(loadCustom);
  activate(find(p.active) ? p.active : (P.open[0] || ''));
  updateZoom();
  run();
  window.dispatchEvent(new Event('mk-editor-ready'));
}

function updatePos() {
  const m = editor && editor.getModel();
  if (!m) { $('sPos').textContent = '—'; $('sLang').textContent = '—'; return; }
  const p = editor.getPosition(), n = m.getValueInRange(editor.getSelection()).length;
  $('sPos').textContent = 'Строка ' + p.lineNumber + ', столбец ' + p.column + (n ? ' (выбрано: ' + n + ')' : '');
  $('sLang').textContent = m.getLanguageId().toUpperCase();
}
function updateZoom() { $('sZoom').textContent = editor.getOption(monaco.editor.EditorOption.fontSize) + 'px'; }

// ---------- Расширения ----------
const THEMES = {
  'th-dracula': ['Dracula', 'Тёмная тема с фиолетово-розовыми акцентами', '#282a36', '#f8f8f2', '#44475a', { comment:'6272a4', keyword:'ff79c6', string:'f1fa8c', number:'bd93f9', tag:'ff79c6', 'attribute.name':'50fa7b', 'attribute.value':'f1fa8c', type:'8be9fd' }],
  'th-onedark': ['One Dark', 'Классическая тема из Atom', '#282c34', '#abb2bf', '#3e4451', { comment:'5c6370', keyword:'c678dd', string:'98c379', number:'d19a66', tag:'e06c75', 'attribute.name':'d19a66', 'attribute.value':'98c379', type:'e5c07b' }],
  'th-monokai': ['Monokai', 'Контрастная тема из Sublime Text', '#272822', '#f8f8f2', '#49483e', { comment:'75715e', keyword:'f92672', string:'e6db74', number:'ae81ff', tag:'f92672', 'attribute.name':'a6e22e', 'attribute.value':'e6db74', type:'66d9ef' }],
  'th-github': ['GitHub Dark', 'Тема в стиле GitHub', '#0d1117', '#c9d1d9', '#264f78', { comment:'8b949e', keyword:'ff7b72', string:'a5d6ff', number:'79c0ff', tag:'7ee787', 'attribute.name':'79c0ff', 'attribute.value':'a5d6ff', type:'ffa657' }],
  'th-night': ['Night Owl', 'Тема для работы по ночам', '#011627', '#d6deeb', '#1d3b53', { comment:'637777', keyword:'c792ea', string:'ecc48d', number:'f78c6c', tag:'7fdbca', 'attribute.name':'addb67', 'attribute.value':'ecc48d', type:'ffcb8b' }]
};
const LIBS = [
  ['lib-bootstrap', 'Bootstrap 5', 'Сетка, компоненты и утилиты. Стили и скрипты', ['<link href="ai/vendor/bootstrap/dist/css/bootstrap.min.css" rel="stylesheet">', '<script src="ai/vendor/bootstrap/dist/js/bootstrap.bundle.min.js"><\/script>']],
  ['lib-tailwind', 'Tailwind CSS', 'Утилитарные классы (локальная Play-сборка, для разработки)', ['<script src="ai/vendor/tailwind/tailwind.js"><\/script>']],
  ['lib-jquery', 'jQuery 3', 'Работа с DOM и событиями', ['<script src="ai/vendor/jquery/dist/jquery.min.js"><\/script>']],
  ['lib-fa', 'Font Awesome 6', 'Иконки: <i class="fa-solid fa-house"></i>', ['<link rel="stylesheet" href="ai/vendor/fortawesome-fontawesome-free/css/all.min.css">']],
  ['lib-animate', 'Animate.css', 'Готовые CSS-анимации', ['<link rel="stylesheet" href="ai/vendor/animate.css/animate.min.css">']],
  ['lib-alpine', 'Alpine.js', 'Лёгкая реактивность прямо в HTML', ['<script defer src="ai/vendor/alpinejs/dist/cdn.min.js"><\/script>']],
  ['lib-vue', 'Vue 3', 'Фреймворк (глобальная сборка)', ['<script src="ai/vendor/vue/dist/vue.global.prod.js"><\/script>']],
  ['lib-react', 'React 18 + Babel', 'JSX в браузере: пишите <script type="text/babel">', ['<script src="ai/vendor/react/umd/react.production.min.js"><\/script>', '<script src="ai/vendor/react-dom/umd/react-dom.production.min.js"><\/script>', '<script src="ai/vendor/babel-standalone/babel.min.js"><\/script>']],
  ['lib-gsap', 'GSAP', 'Профессиональные анимации', ['<script src="ai/vendor/gsap/dist/gsap.min.js"><\/script>']],
  ['lib-chart', 'Chart.js', 'Графики и диаграммы на canvas', ['<script src="ai/vendor/chart.js/dist/chart.umd.js"><\/script>']]
];
const SNIP = {
  'snip-html': ['Сниппеты HTML', 'Шаблон HTML5, nav, form, карточка, Open Graph', 'html', [
    ['html5-шаблон', 'Страница HTML5', '<!DOCTYPE html>\n<html lang="ru">\n<head>\n\t<meta charset="UTF-8">\n\t<meta name="viewport" content="width=device-width, initial-scale=1.0">\n\t<title>${1:Документ}</title>\n</head>\n<body>\n\t$0\n</body>\n</html>'],
    ['nav-меню', 'Навигация', '<nav>\n\t<ul>\n\t\t<li><a href="${1:index.html}">${2:Главная}</a></li>\n\t\t<li><a href="${3:about.html}">${4:О нас}</a></li>\n\t</ul>\n</nav>'],
    ['form-форма', 'Форма с полями', '<form action="${1:#}" method="post">\n\t<label for="${2:name}">${3:Имя}</label>\n\t<input type="text" id="${2:name}" name="${2:name}" required>\n\t<button type="submit">${4:Отправить}</button>\n</form>'],
    ['card-карточка', 'Карточка', '<article class="card">\n\t<img src="${1:image.jpg}" alt="${2:Описание}">\n\t<h2>${3:Заголовок}</h2>\n\t<p>${4:Текст}</p>\n</article>'],
    ['meta-og', 'Open Graph метатеги', '<meta property="og:title" content="${1:Заголовок}">\n<meta property="og:description" content="${2:Описание}">\n<meta property="og:image" content="${3:https://example.com/image.jpg}">']]],
  'snip-css': ['Сниппеты CSS', 'Центрирование, grid, медиазапросы, анимации', 'css', [
    ['flex-центр', 'Центрирование через flex', 'display: flex;\njustify-content: center;\nalign-items: center;'],
    ['grid-колонки', 'Адаптивная сетка', 'display: grid;\ngrid-template-columns: repeat(auto-fit, minmax(${1:240px}, 1fr));\ngap: ${2:16px};'],
    ['media-запрос', 'Медиазапрос', '@media (max-width: ${1:768px}) {\n\t$0\n}'],
    ['keyframes-анимация', 'Анимация', '@keyframes ${1:name} {\n\tfrom { $2 }\n\tto { $3 }\n}'],
    ['абсолют-на-весь', 'Абсолютное заполнение', 'position: absolute;\ninset: 0;'],
    ['переход', 'Плавный переход', 'transition: ${1:all} ${2:0.2s} ${3:ease};']]],
  'snip-js': ['Сниппеты JavaScript', 'clg, fetch, querySelector, addEventListener и другие', 'javascript', [
    ['clg', 'console.log', 'console.log($1);'],
    ['qs', 'querySelector', 'const ${1:el} = document.querySelector(\'${2:.selector}\');'],
    ['qsa', 'querySelectorAll', 'const ${1:items} = document.querySelectorAll(\'${2:.selector}\');'],
    ['ael', 'addEventListener', '${1:el}.addEventListener(\'${2:click}\', (e) => {\n\t$0\n});'],
    ['fetch-json', 'Запрос fetch (async)', 'async function ${1:load}() {\n\ttry {\n\t\tconst res = await fetch(${2:url});\n\t\tif (!res.ok) throw new Error(res.status);\n\t\tconst data = await res.json();\n\t\t$0\n\t} catch (err) {\n\t\tconsole.error(err);\n\t}\n}'],
    ['foreach', 'Перебор массива', '${1:arr}.forEach((${2:item}) => {\n\t$0\n});'],
    ['timeout', 'setTimeout', 'setTimeout(() => {\n\t$0\n}, ${1:1000});']]]
};
const EXT = [
  ...Object.keys(THEMES).map(id => ({ id, cat: 'theme', name: THEMES[id][0], desc: THEMES[id][1] })),
  ...LIBS.map(([id, name, desc, tags]) => ({ id, cat: 'lib', name, desc, tags })),
  ...Object.keys(SNIP).map(id => ({ id, cat: 'snip', name: SNIP[id][0], desc: SNIP[id][1] })),
  { id: 'tool-hints', cat: 'tool', name: 'Умные подсказки', desc: 'Классы и id вашего проекта в class, CSS и JS (querySelector, getElementById), описания тегов, свойств и API на русском при наведении' },
  { id: 'tool-renametag', cat: 'tool', name: 'Auto Rename Tag', desc: 'Меняете <div> на <section>, и закрывающий тег переименуется сам (и наоборот). Заодно закрывает теги после > и дописывает имя после </' },
  { id: 'tool-prettier', cat: 'tool', name: 'Prettier', desc: 'Форматирование HTML, CSS, JS и JSON (включено в автономную сборку)' },
  { id: 'tool-htmlhint', cat: 'tool', name: 'HTML-линтер', desc: 'Подсказки: img без alt, повторяющиеся id, нет lang, viewport, title' }
];
const EXTD = {};
let FMT = null, LINT = false, ecat = 'all', eq = '';
const reg = (id, ...d) => { (EXTD[id] = EXTD[id] || []).push(...d); };
const unreg = id => { (EXTD[id] || []).forEach(d => d.dispose && d.dispose()); delete EXTD[id]; };

function applyTheme() {
  const id = S.ext.includes(S.theme) ? S.theme : '';
  monaco.editor.setTheme(S.light ? 'study' : (id || 'ed-dark'));
  if (id && !S.light) document.documentElement.style.setProperty('--ed', THEMES[id][2]);
  else document.documentElement.style.removeProperty('--ed');
}

// --- Библиотеки: теги вставляются прямо в <head> HTML-файла, который сейчас в предпросмотре ---
const htmlFile = () => { const t = find(target); return t && langOf(t.name) === 'html' ? t : null; };
const mark = (id, end) => '<!-- ' + (end ? '/' : '') + 'ext:' + id + ' -->';
function libOn(x) { const f = htmlFile(); return !!f && f.model.getValue().includes(mark(x.id)); }
function installLib(x) {
  const f = htmlFile();
  if (!f) throw new Error('сначала откройте HTML-файл');
  const m = f.model, i = m.getValue().search(/<\/head>/i);
  const text = '    ' + mark(x.id) + '\n' + x.tags.map(t => '    ' + t).join('\n') + '\n    ' + mark(x.id, true) + '\n';
  const p = i >= 0 ? m.getPositionAt(i) : m.getPositionAt(0);
  const pre = i >= 0 && p.column > 1 ? '\n' : '';
  m.pushEditOperations([], [{ range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column), text: pre + text }], () => null);
}
function removeLib(x) {
  const f = htmlFile();
  if (!f) return;
  const m = f.model, v = m.getValue();
  let s = v.indexOf(mark(x.id)), e = v.indexOf(mark(x.id, true));
  if (s < 0 || e < 0) return;
  e += mark(x.id, true).length;
  while (s > 0 && /[ \t]/.test(v[s - 1])) s--;
  if (v[e] === '\r') e++;
  if (v[e] === '\n') e++;
  const a = m.getPositionAt(s), b = m.getPositionAt(e);
  m.pushEditOperations([], [{ range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column), text: '' }], () => null);
}

// --- Сниппеты ---
function enableSnip(id) {
  const [, , lang, items] = SNIP[id];
  reg(id, monaco.languages.registerCompletionItemProvider(lang, {
    provideCompletionItems(model, pos) {
      const w = model.getWordUntilPosition(pos);
      const range = { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
      return { suggestions: items.map(([label, detail, insertText]) => ({
        label, detail, documentation: detail, insertText, range,
        kind: monaco.languages.CompletionItemKind.Snippet,
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet })) };
    }
  }));
}

// --- Умные подсказки: классы и id вашего проекта + описания на русском ---
const HTML_DOCS = {
  html:'корневой элемент страницы', head:'служебная часть: title, meta, подключение стилей и скриптов', body:'видимое содержимое страницы', title:'заголовок вкладки браузера', meta:'метаданные: кодировка, viewport, описание', link:'подключает внешние ресурсы, чаще всего CSS (`rel="stylesheet"`)', style:'CSS-код прямо в странице', script:'JavaScript-код или подключение файла `src`',
  div:'универсальный блок без смысла, для вёрстки и группировки', span:'универсальный строчный элемент для выделения части текста', a:'ссылка; адрес задаётся в `href`', img:'изображение; обязательно указывайте `alt`', p:'абзац текста', br:'перенос строки', hr:'горизонтальная линия-разделитель', ul:'маркированный список', ol:'нумерованный список', li:'элемент списка', strong:'важный текст (обычно жирный)', em:'акцент в тексте (обычно курсив)',
  header:'шапка страницы или раздела', footer:'подвал страницы или раздела', nav:'блок навигации', main:'основное содержимое страницы (один на странице)', section:'тематический раздел, обычно с заголовком', article:'самостоятельный материал: статья, карточка, пост', aside:'побочный блок: сайдбар, врезка',
  form:'форма отправки данных', input:'поле ввода; тип задаётся атрибутом `type`', label:'подпись к полю; связывается через `for` и `id`', button:'кнопка', select:'выпадающий список', option:'пункт списка select', textarea:'многострочное поле ввода',
  table:'таблица', thead:'шапка таблицы', tbody:'тело таблицы', tr:'строка таблицы', th:'ячейка-заголовок', td:'ячейка таблицы',
  video:'видеоплеер', audio:'аудиоплеер', canvas:'область для рисования через JavaScript', iframe:'встроенная страница', picture:'адаптивное изображение с несколькими источниками', source:'источник для picture, video или audio', figure:'иллюстрация с подписью', figcaption:'подпись к figure', details:'раскрывающийся блок', summary:'заголовок блока details', dialog:'модальное или обычное диалоговое окно', template:'шаблон, который не показывается, пока его не вставят скриптом'
};
for (let i = 1; i <= 6; i++) HTML_DOCS['h' + i] = 'заголовок уровня ' + i + (i === 1 ? ' (главный, обычно один на странице)' : '');
const CSS_DOCS = {
  display:'тип отображения: `block`, `inline`, `flex`, `grid`, `none`', position:'способ позиционирования: `static`, `relative`, `absolute`, `fixed`, `sticky`', top:'отступ позиционированного элемента сверху', right:'отступ позиционированного элемента справа', bottom:'отступ позиционированного элемента снизу', left:'отступ позиционированного элемента слева', inset:'сокращение для top, right, bottom и left', 'z-index':'порядок наложения: больше число, выше элемент',
  flex:'сокращение: flex-grow, flex-shrink и flex-basis', 'flex-direction':'направление главной оси: `row`, `column`', 'flex-wrap':'разрешает перенос flex-элементов на новую строку', 'justify-content':'выравнивание по главной оси: `center`, `space-between`, `flex-end`', 'align-items':'выравнивание по поперечной оси: `center`, `stretch`, `flex-start`', gap:'расстояние между элементами flex и grid', order:'порядок flex-элемента', grid:'сокращение для настройки сетки', 'grid-template-columns':'размеры колонок сетки, например `repeat(3, 1fr)`', 'place-items':'выравнивание в сетке: align-items и justify-items сразу',
  width:'ширина элемента', height:'высота элемента', 'max-width':'максимальная ширина', 'min-height':'минимальная высота', margin:'внешние отступы', padding:'внутренние отступы', border:'граница: толщина, стиль, цвет', 'border-radius':'скругление углов', 'box-shadow':'тень блока: смещение x y, размытие, цвет', 'box-sizing':'как считается размер: `border-box` включает padding и border', overflow:'что делать с содержимым, которое не влезло: `hidden`, `auto`, `scroll`', 'aspect-ratio':'соотношение сторон, например `16 / 9`',
  background:'сокращение для фона: цвет, картинка, положение', 'background-color':'цвет фона', color:'цвет текста', opacity:'прозрачность от 0 до 1', filter:'графические эффекты: blur, brightness, grayscale', 'backdrop-filter':'эффекты для области позади элемента (например, размытие)',
  'font-size':'размер шрифта', 'font-family':'шрифт и запасные варианты', 'font-weight':'насыщенность: 400 обычный, 700 жирный', 'line-height':'высота строки', 'text-align':'выравнивание текста: `left`, `center`, `right`, `justify`', 'text-decoration':'подчёркивание и зачёркивание', 'letter-spacing':'расстояние между буквами', 'white-space':'как обрабатывать пробелы и переносы строк',
  transition:'плавное изменение свойств: свойство, длительность, функция', transform:'повороты, масштаб и сдвиг: `rotate()`, `scale()`, `translate()`', animation:'подключает анимацию `@keyframes`: имя, длительность, повторы', cursor:'вид курсора при наведении: `pointer`, `not-allowed`', 'object-fit':'как картинка вписывается в блок: `cover`, `contain`', 'pointer-events':'`none` делает элемент «прозрачным» для мыши', 'user-select':'можно ли выделять текст', visibility:'`hidden` скрывает элемент, сохраняя его место', content:'содержимое для `::before` и `::after`'
};
const JS_DOCS = {
  querySelector:'возвращает первый элемент по CSS-селектору или `null`', querySelectorAll:'возвращает все элементы по CSS-селектору (NodeList)', getElementById:'возвращает элемент по id или `null`', createElement:'создаёт новый элемент по имени тега', appendChild:'добавляет элемент в конец родителя', append:'добавляет узлы или текст в конец родителя', remove:'удаляет элемент из страницы', addEventListener:'подписывает функцию на событие: `el.addEventListener("click", fn)`', removeEventListener:'отменяет подписку на событие', preventDefault:'отменяет действие браузера по умолчанию (отправка формы, переход по ссылке)', stopPropagation:'останавливает всплытие события к родителям',
  textContent:'текст элемента (безопасно, без разбора HTML)', innerHTML:'HTML внутри элемента; не вставляйте непроверенные данные', classList:'управление классами: `add`, `remove`, `toggle`, `contains`', setAttribute:'задаёт значение атрибута', getAttribute:'читает значение атрибута', dataset:'доступ к атрибутам `data-*`', style:'встроенные стили элемента',
  fetch:'HTTP-запрос; возвращает Promise с ответом: `await fetch(url)`', setTimeout:'выполняет функцию один раз через заданное число миллисекунд', setInterval:'выполняет функцию регулярно, пока не вызван `clearInterval`', clearTimeout:'отменяет `setTimeout`', clearInterval:'останавливает `setInterval`', requestAnimationFrame:'вызывает функцию перед следующей отрисовкой, удобно для анимаций',
  parse:'JSON.parse: превращает строку JSON в объект', stringify:'JSON.stringify: превращает объект в строку JSON', localStorage:'хранилище в браузере, сохраняется между сессиями', sessionStorage:'хранилище до закрытия вкладки', getItem:'читает значение из хранилища по ключу', setItem:'записывает значение в хранилище (значение всегда строка)',
  forEach:'перебирает массив, ничего не возвращает', map:'создаёт новый массив из результатов функции', filter:'создаёт массив из элементов, прошедших проверку', reduce:'сворачивает массив в одно значение', find:'возвращает первый подходящий элемент массива', includes:'проверяет, есть ли значение в массиве или строке', Promise:'объект для отложенного результата: `then`, `catch`, `await`'
};

function zoneInfo(m, pos) {
  const l = m.getLanguageId();
  if (l === 'css') return { z: 'css', text: m.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: pos.lineNumber, endColumn: pos.column }) };
  if (l === 'javascript') return { z: 'js', text: '' };
  if (l !== 'html') return { z: '', text: '' };
  const t = m.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: pos.lineNumber, endColumn: pos.column }), low = t.toLowerCase();
  for (const [tag, z] of [['style', 'css'], ['script', 'js']]) {
    const s = low.lastIndexOf('<' + tag), e = low.lastIndexOf('</' + tag), gt = low.indexOf('>', s);
    if (s > e && gt >= 0) return { z, text: t.slice(gt + 1) };
  }
  return { z: 'html', text: '' };
}
function cssSyms(css, cls, ids) {
  const r = /([^{};]+)\{/g;
  let t;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((t = r.exec(css))) {
    if (t[1].trim().startsWith('@')) continue;
    (t[1].match(/\.-?[_a-zA-Z][\w-]*/g) || []).forEach(c => cls.add(c.slice(1)));
    (t[1].match(/#-?[_a-zA-Z][\w-]*/g) || []).forEach(i => ids.add(i.slice(1)));
  }
}
function symbols() {
  const cls = new Set(), ids = new Set();
  P.files.forEach(f => {
    const v = f.model.getValue(), l = f.model.getLanguageId();
    let r, t;
    if (l === 'html') {
      r = /\bclass\s*=\s*["']([^"']*)["']/gi;
      while ((t = r.exec(v))) t[1].split(/\s+/).forEach(c => c && cls.add(c));
      r = /\bid\s*=\s*["']([^"']+)["']/gi;
      while ((t = r.exec(v))) ids.add(t[1]);
      r = /<style[^>]*>([\s\S]*?)<\/style>/gi;
      while ((t = r.exec(v))) cssSyms(t[1], cls, ids);
    } else if (l === 'css') cssSyms(v, cls, ids);
  });
  return { cls: [...cls].sort(), ids: [...ids].sort() };
}
function inDecl(text) {   // курсор внутри значения свойства (а не в селекторе)?
  const lb = text.lastIndexOf('{');
  if (lb < 0 || lb < text.lastIndexOf('}')) return false;
  const seg = text.slice(Math.max(lb, text.lastIndexOf(';')) + 1);
  const d = seg.match(/^\s*(-?-?[a-z][-a-z]*)\s*:(\s?)/i);
  return !!d && (d[2] !== '' || d[1].includes('-') || d[1] in CSS_DOCS);
}
function hintItems(model, pos) {
  const line = model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
  const { z, text } = zoneInfo(model, pos), { cls, ids } = symbols(), out = [];
  const add = (names, prefix, len, detail) => names.forEach(n => out.push({
    label: prefix + n, insertText: prefix + n, detail, sortText: '0' + n,
    kind: monaco.languages.CompletionItemKind.Value,
    range: { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: pos.column - len, endColumn: pos.column } }));
  const word = (line.match(/[\w-]*$/) || [''])[0].length;
  let m;
  if (z === 'js') {
    if (/getElementById\(\s*["'`][\w-]*$/.test(line)) add(ids, '', word, 'id из проекта');
    else if (/(?:classList\.(?:add|remove|toggle|contains|replace)|getElementsByClassName)\(\s*(?:["'`][\w-]*["'`]\s*,\s*)*["'`][\w-]*$/.test(line)) add(cls, '', word, 'класс из проекта');
    else if ((m = line.match(/(?:querySelector(?:All)?|closest|matches)\(\s*["'`][^"'`]*?([.#]?)[\w-]*$/))) {
      const len = word + m[1].length;
      if (m[1] !== '.') add(ids, '#', len, 'id из проекта');
      if (m[1] !== '#') add(cls, '.', len, 'класс из проекта');
    }
  } else if (z === 'html') {
    if (/\bclass\s*=\s*["'][^"']*$/.test(line)) add(cls, '', word, 'класс из проекта');
    else if (/\b(?:for|aria-labelledby|aria-describedby|aria-controls)\s*=\s*["'][^"']*$/.test(line)) add(ids, '', word, 'id из проекта');
    else if (/\bhref\s*=\s*["']#[\w-]*$/.test(line)) add(ids, '', word, 'якорь на id из проекта');
  } else if (z === 'css' && (m = line.match(/([.#])[\w-]*$/)) && !inDecl(text.replace(/[.#][\w-]*$/, ''))) {
    add(m[1] === '.' ? cls : ids, m[1], m[0].length, m[1] === '.' ? 'класс из проекта' : 'id из проекта');
  }
  return { suggestions: out };
}
function enableHints() {
  ['html', 'css', 'javascript'].forEach(l => {
    reg('tool-hints', monaco.languages.registerCompletionItemProvider(l, {
      triggerCharacters: ['"', "'", '`', '.', '#', ' ', '('], provideCompletionItems: hintItems }));
    reg('tool-hints', monaco.languages.registerHoverProvider(l, {
      provideHover(model, pos) {
        const w = model.getWordAtPosition(pos);
        if (!w) return null;
        const { z } = zoneInfo(model, pos), before = model.getLineContent(pos.lineNumber).slice(0, w.startColumn - 1), after = model.getLineContent(pos.lineNumber).slice(w.endColumn - 1);
        let d;
        if (z === 'css' && /^\s*:/.test(after)) d = CSS_DOCS[w.word];
        else if (z === 'js') d = JS_DOCS[w.word];
        else if (z === 'html' && /<\/?$/.test(before)) d = HTML_DOCS[w.word.toLowerCase()];
        return d ? { range: new monaco.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn), contents: [{ value: '**' + w.word + '** — ' + d }] } : null;
      } }));
  });
}

// --- Auto Rename Tag (+ автозакрытие тегов) ---
const RT_VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', '!doctype']);
const RT_NAME = /[\w:.-]/, RT_PURE = /^[\w:.-]*$/;
const RT_TAG = () => /<(\/?)([A-Za-z][\w:.-]*)(?:\s[^>]*?)?(\/?)>/g;
let RENAME = false, RT_BUSY = false;

// Маскирует комментарии и содержимое script/style пробелами (длина текста не меняется)
function rtMask(t) {
  const sp = m => m.replace(/[^\n]/g, ' ');
  return t.replace(/<!--[\s\S]*?-->/g, sp).replace(/(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2>)/gi, (m, a, b, c, d) => a + sp(c) + d);
}
// Ищет парный тег. s..en — имя изменённого тега, old — прежнее имя. Возвращает позицию имени пары или -1
function rtPartner(M, s, en, closing, old) {
  const o = old.toLowerCase(), re = RT_TAG();
  let m, depth = 0;
  if (!closing) {
    const gt = M.indexOf('>', en);
    if (gt < 0 || M[gt - 1] === '/') return -1;
    re.lastIndex = gt + 1;
    while ((m = re.exec(M))) {
      if (m[2].toLowerCase() !== o) continue;
      if (m[1]) { if (!depth) return m.index + 2; depth--; } else if (!m[3]) depth++;
    }
    return -1;
  }
  const toks = [];
  while ((m = re.exec(M)) && m.index < s - 2) toks.push(m);
  for (let i = toks.length - 1; i >= 0; i--) {
    m = toks[i];
    if (m[2].toLowerCase() !== o) continue;
    if (m[1]) depth++; else if (!m[3]) { if (!depth) return m.index + 1; depth--; }
  }
  return -1;
}
// Ближайший незакрытый тег перед позицией upto (для автодополнения </)
function rtUnclosed(M, upto) {
  const re = RT_TAG(), st = [];
  let m;
  while ((m = re.exec(M)) && m.index < upto) {
    const n = m[2].toLowerCase();
    if (m[1]) { const i = st.lastIndexOf(n); if (i >= 0) st.length = i; }
    else if (!m[3] && !RT_VOID.has(n)) st.push(n);
  }
  return st.length ? st[st.length - 1] : '';
}
function rtApply(model, ver, range, text, cursor) {
  queueMicrotask(() => {
    if (model.isDisposed() || model.getVersionId() !== ver) return;
    RT_BUSY = true;
    try {
      model.pushEditOperations(editor.getModel() === model ? editor.getSelections() : [], [{ range, text }], () => cursor || null);
    } finally { RT_BUSY = false; }
  });
}
function rtHandle(model, e) {
  if (RT_BUSY || e.isUndoing || e.isRedoing || e.isFlush || e.changes.length !== 1 || !['html', 'xml'].includes(model.getLanguageId())) return;
  const c = e.changes[0], removed = (model.__prev || '').substr(c.rangeOffset, c.rangeLength);
  const text = model.getValue(), M = rtMask(text), R = (a, b) => {
    const p = model.getPositionAt(a), q = model.getPositionAt(b);
    return new monaco.Range(p.lineNumber, p.column, q.lineNumber, q.column);
  };
  // 1) Набрали «>» в открывающем теге: добавляем закрывающий
  if (c.text === '>' && !c.rangeLength) {
    const off = c.rangeOffset, lt = M.lastIndexOf('<', off - 1), m = lt >= 0 && M.slice(lt, off).match(/^<([A-Za-z][\w:.-]*)(\s[^<>]*)?$/);
    if (m && !M.slice(lt, off).endsWith('/') && !RT_VOID.has(m[1].toLowerCase()) && !M.slice(off + 1).toLowerCase().startsWith('</' + m[1].toLowerCase())) {
      const p = model.getPositionAt(off + 1);
      rtApply(model, e.versionId, R(off + 1, off + 1), '</' + m[1] + '>', [new monaco.Selection(p.lineNumber, p.column, p.lineNumber, p.column)]);
    }
    return;
  }
  // 2) Набрали «</»: подставляем имя ближайшего незакрытого тега
  if (c.text === '/' && !c.rangeLength && M[c.rangeOffset - 1] === '<') {
    const name = rtUnclosed(M, c.rangeOffset - 1);
    if (name && !RT_NAME.test(M[c.rangeOffset + 1] || ' ')) {
      const p = model.getPositionAt(c.rangeOffset + 1);
      rtApply(model, e.versionId, R(c.rangeOffset + 1, c.rangeOffset + 1), name + '>', [new monaco.Selection(p.lineNumber, p.column + name.length + 1, p.lineNumber, p.column + name.length + 1)]);
    }
    return;
  }
  // 3) Правка имени тега: переименовываем парный
  if (!RT_PURE.test(c.text) || !RT_PURE.test(removed) || (!c.text && !removed)) return;
  const at = c.rangeOffset + c.text.length;
  let s = at, en = at;
  while (s > 0 && RT_NAME.test(M[s - 1])) s--;
  while (en < M.length && RT_NAME.test(M[en])) en++;
  const closing = M.slice(s - 2, s) === '</';
  if ((!closing && M[s - 1] !== '<') || c.rangeOffset < s) return;
  const name = M.slice(s, en);
  let old = name.slice(0, c.rangeOffset - s) + removed + name.slice(at - s);
  const pend = model.__pend;
  model.__pend = null;
  if (!name) { model.__pend = { old, off: s, closing }; return; }   // имя стёрто целиком: запоминаем, что было
  if (!old && pend && pend.off === s && pend.closing === closing) old = pend.old;
  if (!old || old === name) return;
  const pos = rtPartner(M, s, en, closing, old);
  if (pos >= 0) rtApply(model, e.versionId, R(pos, pos + old.length), name, null);
}

// --- Prettier ---
async function enablePrettier() {
  const B = new URL('ai/vendor/prettier/', location.href).href;
  const [pr, ...pl] = await Promise.all(['standalone.mjs', 'plugins/html.mjs', 'plugins/postcss.mjs', 'plugins/babel.mjs', 'plugins/estree.mjs'].map(f => import(B + f)));
  const fmt = pr.format || pr.default.format, map = { html: 'html', css: 'css', javascript: 'babel', json: 'json' };
  FMT = { map, run: async m => {
    const version=m.getVersionId(),source=m.getValue();
    const t = await fmt(source, { parser: map[m.getLanguageId()], plugins: pl, tabWidth: S.tab, printWidth: 100 });
    if(m.isDisposed()||m.getVersionId()!==version||editor.getModel()!==m)return;
    editor.executeEdits('prettier', [{ range: m.getFullModelRange(), text: t }]);
  } };
  reg('tool-prettier', editor.addAction({
    id: 'ext.prettier', label: 'Форматировать документ (Prettier)',
    keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF],
    run: () => formatActive()
  }));
}
function formatActive() {
  const m = editor.getModel();
  if (!m) return;
  if (FMT && FMT.map[m.getLanguageId()]) FMT.run(m).catch(e => logLine('error', 'Prettier: ' + (e.message || e).toString().split('\n')[0]));
  else act('editor.action.formatDocument');
}

// --- HTML-линтер ---
function lintModel(m) {
  if (m.isDisposed() || m.getLanguageId() !== 'html') return;
  const v = m.getValue(), mk = [], R = monaco.MarkerSeverity;
  const add = (i, len, message, severity) => {
    const a = m.getPositionAt(i), b = m.getPositionAt(i + len);
    mk.push({ severity, message, source: 'HTML-линтер', startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column });
  };
  let r = /<img\b[^>]*>/gi, t;
  while ((t = r.exec(v))) if (!/\balt\s*=/i.test(t[0])) add(t.index, t[0].length, 'У <img> нет атрибута alt', R.Warning);
  const ids = {};
  r = /\bid\s*=\s*["']([^"']+)["']/gi;
  while ((t = r.exec(v))) { if (ids[t[1]]) add(t.index, t[0].length, 'Повторяющийся id «' + t[1] + '»', R.Error); ids[t[1]] = 1; }
  const h = v.search(/<html\b/i), hd = v.search(/<head\b/i);
  if (h >= 0 && !/<html\b[^>]*\blang=/i.test(v)) add(h, 5, 'У <html> нет атрибута lang', R.Info);
  if (hd >= 0 && !/name=["']viewport["']/i.test(v)) add(hd, 5, 'Нет <meta name="viewport">: страница будет плохо выглядеть на телефонах', R.Info);
  if (hd >= 0 && !/<title\b/i.test(v)) add(hd, 5, 'Нет <title>', R.Warning);
  monaco.editor.setModelMarkers(m, 'htmlhint', mk);
}

async function enable(x) {
  if (x.cat === 'theme') {
    const [, , bg, fg, sel, rules] = THEMES[x.id];
    monaco.editor.defineTheme(x.id, { base: 'vs-dark', inherit: true,
      rules: Object.keys(rules).map(k => ({ token: k, foreground: rules[k] })),
      colors: { 'editor.background': bg, 'editor.foreground': fg, 'editorGutter.background': bg, 'editor.selectionBackground': sel } });
  } else if (x.cat === 'snip') enableSnip(x.id);
  else if (x.id === 'tool-hints') enableHints();
  else if (x.id === 'tool-renametag') { RENAME = true; editor.updateOptions({ linkedEditing: false }); P.files.forEach(f => { f.model.__prev = f.model.getValue(); }); }
  else if (x.id === 'tool-prettier') await enablePrettier();
  else if (x.id === 'tool-htmlhint') { LINT = true; P.files.forEach(f => lintModel(f.model)); }
}
function disable(x) {
  unreg(x.id);
  if (x.id === 'tool-prettier') FMT = null;
  if (x.id === 'tool-renametag') { RENAME = false; editor.updateOptions({ linkedEditing: true }); }
  if (x.id === 'tool-htmlhint') { LINT = false; P.files.forEach(f => monaco.editor.setModelMarkers(f.model, 'htmlhint', [])); }
}
const isOn = x => x.cat === 'lib' ? libOn(x) : S.ext.includes(x.id);

async function toggleExt(x) {
  x.busy = true; renderExt();
  try {
    if (x.cat === 'lib') { isOn(x) ? removeLib(x) : installLib(x); }
    else if (isOn(x)) {
      disable(x);
      S.ext = S.ext.filter(i => i !== x.id);
      if (S.theme === x.id) S.theme = '';
      applyTheme();
    } else {
      await enable(x);
      S.ext.push(x.id);
      if (x.cat === 'theme') { S.theme = x.id; applyTheme(); }
    }
    saveSettings();
  } catch (e) { alert('Не удалось выполнить действие для «' + x.name + '»: ' + (e.message || e)); }
  x.busy = false; renderExt();
}

function renderExt() {
  const cats = [['all', 'Все'], ['theme', 'Темы'], ['lib', 'Библиотеки'], ['snip', 'Сниппеты'], ['tool', 'Инструменты']];
  const cb = $('ecats');
  cb.innerHTML = '';
  cats.forEach(([k, l]) => {
    const b = document.createElement('button');
    b.className = 'chip' + (ecat === k ? ' on' : ''); b.textContent = l;
    b.onclick = () => { ecat = k; renderExt(); };
    cb.appendChild(b);
  });
  const hf = htmlFile();
  $('enote').textContent = (ecat === 'all' || ecat === 'lib') ? 'Библиотеки добавляются в <head> файла: ' + (hf ? hf.name : 'откройте HTML-файл') : '';
  const q = eq.toLowerCase(), box = $('elist');
  box.innerHTML = '';
  EXT.filter(x => (ecat === 'all' || x.cat === ecat) && (x.name + ' ' + x.desc).toLowerCase().includes(q)).forEach(x => {
    const on = isOn(x), d = document.createElement('div');
    d.className = 'ex';
    const t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small');
    t.className = 't'; b.textContent = x.name; s.textContent = x.desc;
    t.append(b, s);
    d.appendChild(t);
    const btn = (label, fn, cls) => {
      const e = document.createElement('button');
      e.className = cls; e.textContent = label; e.disabled = !!x.busy; e.onclick = fn;
      d.appendChild(e);
    };
    if (x.busy) btn('Загрузка…', null, 'rm');
    else if (!on) btn('Установить', () => toggleExt(x), 'go');
    else {
      if (x.cat === 'theme' && S.theme !== x.id) btn('Применить', () => { S.theme = x.id; applyTheme(); saveSettings(); renderExt(); }, 'go');
      else if (x.cat === 'theme') btn('Применена', null, 'rm');
      btn('Удалить', () => toggleExt(x), 'rm');
    }
    box.appendChild(d);
  });
  if (!box.children.length) box.textContent = 'Ничего не найдено';
  S.custom.forEach(u => {
    const d = document.createElement('div'), t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), e = document.createElement('button');
    d.className = 'ex'; t.className = 't'; b.textContent = 'Свой скрипт'; s.textContent = u; t.append(b, s);
    e.className = 'rm'; e.textContent = 'Удалить';
    e.onclick = () => { S.custom = S.custom.filter(i => i !== u); saveSettings(); renderExt(); alert('Расширение отключено. Оно перестанет работать после перезагрузки страницы.'); };
    d.append(t, e);
    box.appendChild(d);
  });
}
function loadCustom(u) {
  window.EditorExt = { monaco, editor, files: () => P.files, run };
  const s = document.createElement('script');
  s.src = u;
  s.onerror = () => logLine('warn', 'Не удалось загрузить расширение: ' + u);
  document.head.appendChild(s);
}
function openExt(open) { $('extm').hidden = !open; if (open) { renderExt(); $('eq').focus(); } }
$('bExt').onclick = () => openExt(true);
$('eclose').onclick = () => openExt(false);
$('extm').onclick = e => { if (e.target === $('extm')) openExt(false); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('extm').hidden) openExt(false); });
$('eq').oninput = e => { eq = e.target.value; renderExt(); };
$('eurl').onclick = () => {
  const u = (prompt('Адрес JavaScript-файла расширения (https://…):', 'https://') || '').trim();
  if (!/^https:\/\/.+/i.test(u)) return;
  if (!confirm('Скрипт получит полный доступ к редактору и вашему коду. Устанавливайте только то, чему доверяете.\n\n' + u)) return;
  if (!S.custom.includes(u)) S.custom.push(u);
  saveSettings(); loadCustom(u); renderExt();
};

// ---------- Кнопки ----------
function syncButtons() {
  $('bAuto').classList.toggle('on', S.auto);
  $('bWrap').classList.toggle('on', S.wrap);
  $('bMap').classList.toggle('on', S.map);
  $('bTheme').classList.toggle('on', S.light);
  $('bSideT').classList.toggle('on', S.side);
  document.body.classList.toggle('light', S.light);
  document.body.classList.toggle('noside', !S.side);
  $('sTab').textContent = 'Пробелов: ' + S.tab;
}
function toggleWrap() { S.wrap = !S.wrap; editor.updateOptions({ wordWrap: S.wrap ? 'on' : 'off' }); syncButtons(); saveSettings(); }
function act(id) { editor.focus(); const a = editor.getAction(id); if(a)Promise.resolve(a.run()).catch(e=>{if(!/cancel/i.test(e.name+' '+e.message))logLine('warn',e.message||String(e));}); }
function saveBlob(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function downloadActive() {
  const f = find(P.active);
  if (f) saveBlob(f.name.split('/').pop(), new Blob([f.model.getValue()], { type: 'text/plain' }));
}
function zipLibrary() {
  return window.JSZip || new Promise((resolve, reject) => window.require(['ai/vendor/jszip/dist/jszip.min'], resolve, reject));
}
async function downloadZip() {
  try {
    const Zip = await zipLibrary();
    window.JSZip = Zip;
    const z = new Zip();
    P.files.forEach(f=>z.file(f.name,f.model.getValue()));
    const all = P.files.map(f=>f.model.getValue()).join('\n');
    const r = await fetch('ai/export-assets.json');
    if(!r.ok)throw new Error('Список ресурсов не найден');
    const assets = await r.json();
    for(const [prefix,paths] of Object.entries(assets)) if(all.includes(prefix)) {
      for(const path of paths) { const response=await fetch(path);if(!response.ok)throw new Error(path);z.file(path,await response.arrayBuffer()); }
    }
    saveBlob('project.zip',await z.generateAsync({type:'blob'}));
  } catch(e) { alert('Не удалось создать ZIP: '+e.message); }
}

$('bRun').onclick = () => { persist(); run(); };
$('bSideT').onclick = () => { S.side = !S.side; syncButtons(); saveSettings(); };
$('bFmt').onclick = formatActive;
$('bCmd').onclick = () => { editor.focus(); editor.trigger('ui', 'editor.action.quickCommand'); };
$('bFind').onclick = () => act('actions.find');
$('bAuto').onclick = () => { S.auto = !S.auto; syncButtons(); saveSettings(); };
$('bWrap').onclick = toggleWrap;
$('bMap').onclick = () => { S.map = !S.map; editor.updateOptions({ minimap: { enabled: S.map } }); syncButtons(); saveSettings(); };
$('bTheme').onclick = () => { S.light = !S.light; applyTheme(); syncButtons(); saveSettings(); };
$('bPlus').onclick = () => { S.size = Math.min(32, S.size + 1); editor.updateOptions({ fontSize: S.size }); updateZoom(); saveSettings(); };
$('bMinus').onclick = () => { S.size = Math.max(9, S.size - 1); editor.updateOptions({ fontSize: S.size }); updateZoom(); saveSettings(); };
$('sTab').onclick = () => {
  S.tab = S.tab === 2 ? 4 : 2;
  P.files.forEach(f => f.model.updateOptions({ tabSize: S.tab }));
  syncButtons(); saveSettings();
};
$('bNew').onclick = newFile;
$('bOpen').onclick = () => $('file').click();
$('file').onchange = async event => {
  const files = [...event.target.files];
  event.target.value = '';
  if (!files.length) return;
  try {
    let items;
    const archive = files.find(file => /\.zip$/i.test(file.name));
    if (archive) {
      if (files.length !== 1) throw new Error('Откройте один архив проекта за раз.');
      const response = await fetch('ai/export-assets.json');
      if (!response.ok) throw new Error('Не удалось прочитать список встроенных библиотек.');
      items = await MkProjectFiles.readArchive(archive, await zipLibrary(), await response.json());
      if (!confirm('Открыть проект «' + archive.name + '»? Текущие файлы будут заменены. При необходимости сначала скачайте свой проект в ZIP.')) return;
      editor.setModel(null);
      P.files.forEach(file => file.model.dispose());
      P.files = []; P.open = []; P.active = ''; target = '';
    } else {
      items = await Promise.all(files.map(async file => ({n:file.name, t:await file.text()})));
      if (!items.every(item => validName(item.n, item.n))) return;
      const existing = items.filter(item => find(item.n));
      if (existing.length && !confirm('Заменить файлы в проекте: ' + existing.map(i => i.n).join(', ') + '?')) return;
    }
    for (const item of items) addFile(item.n, item.t);
    const first = archive ? (items.find(i => i.n === 'index.html') || items.find(i => langOf(i.n) === 'html') || items[0]) : items.at(-1);
    activate(first.n);
    run();
  } catch (error) { alert('Не удалось открыть проект. ' + error.message); }
};
$('bSave').onclick = downloadActive;
$('bZip').onclick = downloadZip;
$('bTab').onclick = () => {
  if (entry() === null) return;
  const key = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const pages = Object.fromEntries(P.files.filter(f => langOf(f.name) === 'html')
    .map(f => [f.name, withHook(bundle(f.model.getValue(), f.name))]));
  const active = target;
  const receive = event => {
    if (event.origin !== location.origin || event.source !== tab || event.data?.kind !== 'mk-preview-ready' || event.data.key !== key) return;
    clearTimeout(timer);
    window.removeEventListener('message', receive);
    tab.postMessage({kind:'mk-preview-data', key, pages, active}, location.origin);
  };
  window.addEventListener('message', receive);
  const tab = window.open(new URL('preview.html#' + key, location.href).href, '_blank');
  const timer = setTimeout(() => window.removeEventListener('message', receive), 30000);
  if (!tab) { clearTimeout(timer); window.removeEventListener('message', receive); alert('Разрешите открытие новой вкладки для предпросмотра.'); }
};
$('bReset').onclick = () => {
  if (!confirm('Удалить все файлы и вернуть исходный проект?')) return;
  P.files.forEach(f => f.model.dispose());
  P.files = []; P.open = []; P.active = ''; target = '';
  DEFAULT_PROJECT.files.forEach(f => addFile(f.n, f.c));
  P.open = [...DEFAULT_PROJECT.open];
  activate(DEFAULT_PROJECT.active);
  run();
};

document.querySelectorAll('.dev button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.dev button').forEach(x => x.classList.remove('on'));
  b.classList.add('on');
  $('preview').style.width = b.dataset.w;
  $('preview').style.boxShadow = b.dataset.w === '100%' ? 'none' : '0 0 0 1px #9ca3af';
});
$('bClear').onclick = e => { e.stopPropagation(); clearLog(); };
$('cbar').onclick = () => { const c = $('cons'); c.classList.toggle('min'); $('bCons').textContent = c.classList.contains('min') ? '▴' : '▾'; };

// Разделитель
(function () {
  const sp = $('split'), main = $('main');
  const apply = v => main.style.setProperty('--left', v + '%');
  apply(S.left);
  sp.addEventListener('pointerdown', e => {
    sp.setPointerCapture(e.pointerId);
    sp.classList.add('drag');
    $('preview').style.pointerEvents = 'none';
    const move = ev => {
      const r = main.getBoundingClientRect(), sw = S.side ? $('side').offsetWidth : 0;
      S.left = Math.min(75, Math.max(15, (ev.clientX - r.left - sw) / r.width * 100));
      apply(S.left);
    };
    const up = () => {
      sp.classList.remove('drag');
      $('preview').style.pointerEvents = '';
      sp.removeEventListener('pointermove', move);
      sp.removeEventListener('pointerup', up);
      saveSettings();
    };
    sp.addEventListener('pointermove', move);
    sp.addEventListener('pointerup', up);
  });
})();

// Меню-«плашка» слева
(function () {
  const burger = $('burger'), menu = $('menu');
  const set = open => { menu.hidden = !open; burger.setAttribute('aria-expanded', open); };
  burger.onclick = e => { e.stopPropagation(); set(menu.hidden); };
  menu.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && !b.classList.contains('keep')) set(false);   // переключатели и размер шрифта оставляют меню открытым
  });
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { set(false); burger.focus(); } });
  window.addEventListener('blur', () => set(false));   // клик по предпросмотру (iframe)
})();

window.addEventListener('beforeunload', persist);
