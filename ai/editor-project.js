const D_HTML = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Мой сайт</title>
    <link rel="stylesheet" href="style.css">
</head>
<body>
    <div class="card">
        <h1 id="title">Мой сайт</h1>
        <p>HTML, CSS и JavaScript лежат в разных файлах.</p>
        <button id="btn">Нажми меня</button>
    </div>
    <script src="script.js"><\/script>
</body>
</html>`;
const D_CSS = `body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    justify-content: center;
    align-items: center;
    font-family: Arial;
    background: linear-gradient(135deg, #667eea, #764ba2);
}
.card {
    width: 400px;
    padding: 40px;
    text-align: center;
    background: white;
    border-radius: 20px;
    box-shadow: 0 20px 50px rgba(0,0,0,0.3);
}
h1 {
    color: #4f46e5;
}
p {
    color: #555;
    font-size: 18px;
}
button {
    padding: 12px 25px;
    border: none;
    border-radius: 10px;
    background: #4f46e5;
    color: white;
    cursor: pointer;
    font-size: 16px;
    transition: transform 0.2s;
}
button:hover {
    transform: scale(1.05);
}`;
const D_JS = `const button = document.getElementById("btn");
const title = document.getElementById("title");
button.addEventListener("click", function() {
    const logo = new Image(36, 36);
    logo.src = "ai/brand/mk-im-logo.png";
    logo.alt = "";
    logo.style.verticalAlign = "middle";
    title.textContent = "JavaScript работает! ";
    title.append(logo);
    title.style.color = "red";
    console.log("Клик по кнопке");
});`;
const LEGACY_DEMO_JS = `const button = document.getElementById("btn");
const title = document.getElementById("title");
button.addEventListener("click", function() {
    title.textContent = "JavaScript работает! 🚀";
    title.style.color = "red";
    console.log("Клик по кнопке");
});`;
const DEFAULT_PROJECT = { files: [
  { n: 'index.html', c: D_HTML }, { n: 'style.css', c: D_CSS }, { n: 'script.js', c: D_JS }
], open: ['index.html', 'style.css', 'script.js'], active: 'index.html' };

const $ = id => document.getElementById(id);
const [OLD_KEY, PRJ_KEY, SET_KEY] = ['html_editor_code', 'html_editor_project', 'html_editor_settings'].map(MkPlatform.storageKey);
const S = Object.assign({auto:true, wrap:false, map:true, light:true, size:16, tab:2, left:45, side:true, ext:[], theme:'', custom:[]},
  (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })());
if (S.left > 75 || S.left < 15) S.left = 45;
const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(S)); } catch (e) {} };
if (!S.stepik) { S.stepik = true; S.light = true; saveSettings(); }
if (!S.study) { S.study = true; S.size = Math.max(S.size, 16); saveSettings(); }   // для учебы шрифт покрупнее   // однократный переход на дизайн в стиле Stepik

const LANG = { html:'html', htm:'html', css:'css', js:'javascript', mjs:'javascript', json:'json', md:'markdown', ts:'typescript', svg:'xml', xml:'xml', txt:'plaintext' };
const COLOR = { html:'#e44d26', htm:'#e44d26', css:'#42a5f5', js:'#f0db4f', mjs:'#f0db4f', json:'#cbcb41', md:'#9aa5b1', ts:'#3178c6', svg:'#ffb13b' };
const ext = n => (n.split('.').pop() || '').toLowerCase();
const langOf = n => LANG[ext(n)] || 'plaintext';

let editor, timer, errors = 0, target = '';   // target — HTML-файл, который сейчас показан в предпросмотре
const P = { files: [], open: [], active: '' };   // files: {name, model, state}
const find = n => P.files.find(f => f.name === n);

// ---------- Предпросмотр и консоль ----------
const HOOK = '<script>(function(){var p=function(t,a){try{parent.postMessage({__ed:1,t:t,m:[].map.call(a,function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(" ")},"*")}catch(e){}};["log","info","warn","error"].forEach(function(k){var o=console[k];console[k]=function(){p(k,arguments);o.apply(console,arguments)}});addEventListener("error",function(e){p("error",[e.message+" (строка "+e.lineno+")"])});addEventListener("unhandledrejection",function(e){p("error",["Promise: "+e.reason])});document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href");if(!h||/^(https?:|mailto:|tel:|#|javascript:)/i.test(h))return;e.preventDefault();parent.postMessage({__nav:h},"*")})})();<\/script>';

function localAssets(code) {
  // The preview can also open as a blob URL, where relative asset URLs cannot resolve.
  const local = /(src|href)(\s*=\s*)(["'])(ai\/(?:vendor\/[^"']+|brand\/mk-im-logo\.png))\3/g;
  return code.replace(local, (match, attr, equals, quote, path) =>
    attr + equals + quote + new URL(path, location.href).href + quote);
}
function withHook(code) {
  code = localAssets(code);
  const re = /<head[^>]*>/i, re2 = /<html[^>]*>/i;
  if (re.test(code)) return code.replace(re, m => m + HOOK);
  if (re2.test(code)) return code.replace(re2, m => m + HOOK);
  return HOOK + code;
}

// Подставляет содержимое подключённых файлов (link rel=stylesheet и script src) прямо в страницу
function bundle(html, filename) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  function source(node, attribute) {
    const path = MkProjectFiles.resolvePath(node.getAttribute(attribute), filename);
    return path == null ? null : find(path)?.model.getValue() ?? null;
  }
  for (const link of doc.querySelectorAll('link[rel~="stylesheet" i][href]')) {
    const css = source(link, 'href');
    if (css === null) continue;
    const style = doc.createElement('style');
    if (link.media) style.media = link.media;
    style.textContent = css.replace(/<\/style/gi, '<\\/style');
    link.replaceWith(style);
  }
  for (const script of doc.querySelectorAll('script[src]')) {
    const js = source(script, 'src');
    if (js !== null) script.setAttribute('src', 'data:text/javascript;charset=utf-8,' + encodeURIComponent(js));
  }
  const doctype = doc.doctype ? new XMLSerializer().serializeToString(doc.doctype) + '\n' : '';
  return doctype + doc.documentElement.outerHTML;
}
function entry() {
  const t = find(target);
  const f = t && langOf(t.name) === 'html' ? t : (find('index.html') || P.files.find(f => langOf(f.name) === 'html'));
  target = f ? f.name : '';
  return f ? bundle(f.model.getValue(), f.name) : null;
}

function logLine(type, text) {
  const d = document.createElement('div');
  d.className = 'l-' + type;
  d.textContent = text;
  $('log').appendChild(d);
  $('log').scrollTop = 1e9;
  if (type === 'error') { errors++; $('cnt').textContent = errors; $('cnt').style.display = 'inline'; }
}
function clearLog() { $('log').innerHTML = ''; errors = 0; $('cnt').style.display = 'none'; }
window.addEventListener('message', e => {
  if (!e.data || e.source !== $('preview').contentWindow) return;
  if (e.data.__ed && ['log','info','warn','error'].includes(e.data.t) && typeof e.data.m === 'string') logLine(e.data.t, e.data.m);
  if (e.data.__nav) {
    const f = find(MkProjectFiles.resolvePath(e.data.__nav, target));
    if (f && langOf(f.name) === 'html') { target = f.name; activate(f.name); run(); }
    else logLine('warn', 'Файл «' + e.data.__nav + '» не найден в проекте');
  }
});

function run() {
  clearLog();
  const html = entry();
  $('preview').srcdoc = html === null ? '<p style="font-family:sans-serif;padding:20px">Добавьте HTML-файл (например index.html), чтобы увидеть предпросмотр.</p>' : withHook(html);
  $('pname').textContent = target ? target : '';
  $('sRun').textContent = 'Запущено ' + new Date().toLocaleTimeString();
}

// ---------- Сохранение проекта ----------
let lastProjectSnapshot = null;
function persist() {
  if (!editor) return;
  try {
    const snapshot = JSON.stringify({
      files: P.files.map(f => ({ n: f.name, c: f.model.getValue() })), open: P.open, active: P.active
    });
    if (snapshot === lastProjectSnapshot) return;
    localStorage.setItem(PRJ_KEY, snapshot);
    lastProjectSnapshot = snapshot;
  } catch (e) { logLine('warn', 'Браузер не сохранил изменения. Скачайте проект в ZIP через меню.'); }
}
function loadProject() {
  try {
    const p = JSON.parse(localStorage.getItem(PRJ_KEY));
    if (p && Array.isArray(p.files) && p.files.every(f => f && typeof f.n === 'string' && typeof f.c === 'string')) {
      const demo = p.files.find(file => file.n === 'script.js' && file.c === LEGACY_DEMO_JS);
      if (demo) demo.c = D_JS;
      return p;
    }
  } catch (e) {}
  try { // перенос кода из старой версии редактора
    const old = localStorage.getItem(OLD_KEY);
    if (old && old.trim()) return { files: [{ n: 'index.html', c: old }], open: ['index.html'], active: 'index.html' };
  } catch (e) {}
  return DEFAULT_PROJECT;
}

// ---------- Загрузка Monaco ----------
const BASE = new URL('ai/vendor/monaco-editor/min', location.href).href;
function fail() { $('msg').innerHTML = 'Не удалось загрузить Monaco.<br>Запустите start.bat / start.sh. Проверьте наличие ai/vendor. Через file:// редактор не запускается.'; }
window.MonacoEnvironment = {
  getWorkerUrl: () => URL.createObjectURL(new Blob(
    ["self.MonacoEnvironment={baseUrl:'" + BASE + "/'};importScripts('" + BASE + "/vs/base/worker/workerMain.js');"],
    { type: 'text/javascript' }))
};
