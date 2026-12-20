import {History} from './history.js';
import {WebBackend} from './web-backend.js';
import {generate} from './local-llm.js';
import {questionScope} from './question-scope.js';
import {LearningUI} from './learning-ui.js';
import {blockedTopic, restrictArticle, restrictContext, scopeMessages} from './learning-scope.js';
const $=id=>document.getElementById(id),bridge=window.MkEditor,store=new History();
const models = new WebBackend(refreshProfile, text => { $('mk-loading').textContent = text; });
const topicMessage = 'Mk_Im AI отвечает на вопросы по веб-разработке. Спросите про HTML, CSS, JavaScript, браузерные API или ошибки в веб-коде. Например, «Как выровнять блок по центру?»';
const messageId = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
let chat=null,busy=false,controller=null,worker=null,sequence=0,rendererPromise=null,focusBefore=null,idleTimer=null,saveQueue=Promise.resolve();const pending=new Map();
let renderSequence = 0, redrawAfterReset = false;
let modelCheck = 0, modelCheckTimer, currentIssue = '';
const panel=document.createElement('aside');panel.id='mk-panel';panel.hidden=true;panel.setAttribute('aria-label','Mk_Im AI');
panel.innerHTML=`
 <div class="mk-head"><img class="mk-symbol" src="ai/brand/mk-im-logo.png" width="38" height="38" alt=""><div class="mk-grow"><h2>Mk_Im AI</h2><small>Помощник по HTML, CSS и JavaScript</small></div><button id="mk-close" class="mk-icon" title="Закрыть (Esc)" aria-label="Закрыть помощника">×</button></div>
 <div class="mk-controls">
 <div class="mk-learning-strip"><span id="mk-learning-label" aria-live="polite">Этап 1 из 4 · HTML</span><button type="button" id="mk-learning-open">Обучение</button></div>
 <div class="mk-row"><select id="mk-mode" aria-label="Режим ассистента"><option value="reference">Справочный режим · HTML</option><option value="lite" disabled>🔒 Qwen 0.5B · после теста по JS</option><option value="extended" disabled>🔒 Qwen 1.5B · после практики</option></select><button id="mk-settings-toggle" title="Настройки модели" aria-label="Настройки модели">⚙</button></div>
 <p id="mk-mode-tip" class="mk-status" hidden></p>
 <div id="mk-model-notice" hidden><span id="mk-model-reason" role="status"></span><div class="mk-row"><button type="button" id="mk-recheck">Проверить ещё раз</button></div></div>
 <div class="mk-row"><select id="mk-chat-select" aria-label="История чатов"></select><button id="mk-new" title="Новый чат" aria-label="Новый чат">+</button><button id="mk-history-toggle" title="Управление историей" aria-label="Управление историей">⋯</button></div>

 <div class="mk-privacy"><span class="mk-dot"></span>Код и переписка остаются на вашем устройстве</div></div>
 <div id="mk-history-menu" class="mk-hidden"><div class="mk-row"><button id="mk-rename">Переименовать</button><button id="mk-export">Экспорт</button><button id="mk-clear">Очистить чат</button><button id="mk-delete">Удалить чат</button><button id="mk-clear-all">Удалить всю историю</button></div></div>
 <div id="mk-settings" class="mk-settings mk-hidden"><h3>Qwen в браузере</h3><p class="mk-status">Первый вопрос запускает автоматическую загрузку выбранной модели. Qwen 0.5B занимает 491 МБ, Qwen 1.5B — 1,12 ГБ. После загрузки вопрос обрабатывается на этом устройстве.</p>
 <label>Длина ответа, токенов <input id="mk-tokens" type="number" min="64" max="1536" step="64" value="512"></label><label>Температура <input id="mk-temperature" type="number" min="0" max="1" step="0.1" value="0.2"></label><label id="mk-threads-field">Потоки процессора <input id="mk-threads" type="number" min="1" max="8" step="1" value="2"></label>
 <div class="mk-row"><button id="mk-model-check">Проверить модель</button><button id="mk-model-unload">Освободить память</button></div><p id="mk-model-status" class="mk-status"></p></div>
 <div id="mk-messages" role="log" aria-label="Сообщения чата" aria-live="polite" aria-relevant="additions"></div>
 <div class="mk-composer"><div class="mk-quick"><button id="mk-explain">Объяснить код</button><button id="mk-errors">Найти ошибки</button><button id="mk-generate">Сгенерировать код</button></div>
 <div class="mk-context"><span>Контекст:</span><select id="mk-context" aria-label="Контекст проекта"><option value="none">Без кода</option><option value="selection">Выделение / текущий файл</option><option value="file">Текущий файл</option><option value="files">Несколько файлов</option></select><label><input type="checkbox" id="mk-console"> Консоль</label><div id="mk-file-list" class="mk-hidden"></div></div>
 <div id="mk-context-status" class="mk-hint"></div><div id="mk-loading" class="mk-loading mk-hidden" role="status">Поиск в локальной базе…</div>
 <textarea id="mk-question" maxlength="3000" placeholder="Задайте вопрос о коде…" rows="2" aria-label="Вопрос ассистенту"></textarea><div class="mk-send-row"><span class="mk-hint mk-grow">Enter — отправить<br>Shift + Enter — новая строка</span><button id="mk-stop" disabled>Стоп</button><button id="mk-send" class="mk-primary" disabled>Отправить ↗</button></div></div>`;
document.body.append(panel);
const learning = new LearningUI({
  request: (path, body, signal) => models.request(path, body, signal),
  readState: () => models.read('/api/learning'),
  backend: models,
  dialog: makeDialog,
  files: () => bridge.files(),
  edit: () => open(false),
  changed: updateLearning,
  notify: toast,
});
$('mk-learning-open').onclick = async () => { await learning.load(); learning.overview(); };
$('mk-threads-field').hidden = !window.crossOriginIsolated;
async function refreshProfile(change) {
  if (change === 'grant') {
    const overview = document.querySelector('dialog.mk-learning-overview[open]');
    await learning.load();
    if (overview?.open) {
      overview.close();
      learning.overview();
    }
    const browse = document.querySelector('dialog[open] #mk-browse-stages');
    if (browse) browse.hidden = !learning.canPreviewStages;
    return;
  }
  controller?.abort();
  const reset = change === 'reset';
  for (const d of document.querySelectorAll(reset ? 'dialog.mk-dialog[open]' : 'dialog.mk-learning-dialog[open]')) d.close();
  if (reset) {
    renderSequence++;
    $('mk-messages').replaceChildren();
    redrawAfterReset = busy;
    await learning.setState({stage:1, completed:false, teacherStages:false, access:{reference:'html', lite:false, extended:false}});
  }
  await learning.load();
}

function updateLearning() {
  const {stage, completed, access} = learning.state;
  const stageName = ['HTML', 'CSS', 'JavaScript', 'Практика'][stage - 1];
  const progress = completed ? 'Курс завершён' : 'Этап ' + stage + ' из 4 · ' + stageName;
  $('mk-learning-label').textContent = learning.state.teacherStages ? progress + ' · Открыты все этапы' : progress;
  const select = $('mk-mode');
  const referenceName = {html: 'HTML', 'html-css': 'HTML и CSS', web: 'вся веб-разработка'}[access.reference];
  select.options[0].textContent = 'Справочный режим · ' + referenceName;
  select.options[1].disabled = !access.lite;
  select.options[1].textContent = access.lite ? 'Qwen 0.5B · облегчённый' : '🔒 Qwen 0.5B · после теста по JS';
  select.options[2].disabled = !access.extended;
  select.options[2].textContent = access.extended ? 'Qwen 1.5B · расширенный' : '🔒 Qwen 1.5B · после практики';
  if (!learning.canUse(select.value)) select.value = 'reference';
  if (select.value === 'reference') { clearModelIssue(); $('mk-mode-tip').hidden = true; }
  updateLearningControls();
  if (chat && !busy) return renderChat();
}

function updateLearningControls() {
  const mode = $('mk-mode').value;
  const blocked = mode !== 'reference' && Boolean(currentIssue);
  const restricted = learning.referenceScope(mode) !== 'web';
  $('mk-send').disabled = !chat || busy || blocked;
  $('mk-explain').disabled = $('mk-errors').disabled = busy || blocked;
  $('mk-generate').disabled = busy || restricted || blocked;
  $('mk-generate').textContent = mode === 'reference' ? 'Примеры кода' : 'Сгенерировать код';
  $('mk-console').disabled = restricted;
}
function toast(text){document.querySelector('.mk-toast')?.remove();const e=document.createElement('div');e.className='mk-toast';e.setAttribute('role','status');e.textContent=text;document.body.append(e);setTimeout(()=>e.remove(),6500);}
async function renderer() {
  if (!rendererPromise) {
    rendererPromise = Promise.all([
      import('./vendor/marked/lib/marked.esm.js'),
      import('./vendor/dompurify/dist/purify.es.mjs'),
    ]).then(([m, p]) => ({
      parse: m.marked.parse, Renderer: m.Renderer,
      clean: p.default.sanitize.bind(p.default),
    })).catch(error => { rendererPromise = null; throw error; });
  }
  return rendererPromise;
}
async function renderHTML(text, generated = false) {
  const r = await renderer();
  const options = {gfm:true};
  if (generated) {
    options.renderer = new r.Renderer();
    // Model output is text about code. Preserve raw tags and never interpret them as elements.
    options.renderer.html = ({text}) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  return r.clean(r.parse(text, options), {
    FORBID_TAGS:['style','script','iframe','img','video','audio','form','input','button','svg','math','object','embed'],
    FORBID_ATTR:['style','id','name','src','srcset'],
  });
}
function releaseWorker(){if(!pending.size){worker?.terminate();worker=null;}}
function request(type,extra={},signal){
 if(!worker){worker=new Worker(new URL('./search-worker.js',import.meta.url));worker.onmessage=({data:d})=>{const p=pending.get(d.id);if(!p)return;pending.delete(d.id);p.cleanup();d.ok?p.resolve(d):p.reject(new Error(d.error));};worker.onerror=()=>{for(const p of pending.values()){p.cleanup();p.reject(new Error('Поиск недоступен. Проверьте файлы базы или перезапустите панель.'));}pending.clear();worker?.terminate();worker=null;};}
 const id=++sequence;return new Promise((resolve,reject)=>{let timeout;const cleanup=()=>{signal?.removeEventListener('abort',abort);clearTimeout(timeout);};const abort=()=>{worker?.postMessage({type:'cancel',id});pending.delete(id);cleanup();reject(new DOMException('Операция отменена','AbortError'));};if(signal?.aborted)return abort();signal?.addEventListener('abort',abort,{once:true});timeout=setTimeout(()=>{pending.delete(id);cleanup();releaseWorker();reject(new Error('Поиск занял слишком много времени. Повторите более короткий запрос.'));},60000);pending.set(id,{resolve,reject,cleanup});worker.postMessage({id,type,...extra});});
}
const narrowOverlay = matchMedia('(max-width:800px) and (max-height:639px)');
function syncPanelLayout() {
  const modal = narrowOverlay.matches && !panel.hidden;
  for (const id of ['main', 'top', 'status']) $(id).inert = modal;
  panel.setAttribute('role', modal ? 'dialog' : 'region');
  if (modal) panel.setAttribute('aria-modal', 'true');
  else panel.removeAttribute('aria-modal');
}
narrowOverlay.addEventListener('change', syncPanelLayout);
function open(value = true, focusInput = true) {
  panel.hidden = !value;
  document.body.classList.toggle('mk-open', value);
  $('mk-toggle').setAttribute('aria-expanded', String(value));
  syncPanelLayout();
  clearTimeout(idleTimer);
  if (value) {
    recheckOnReturn();
    focusBefore = document.activeElement;
    refreshFiles();
    if (focusInput) $('mk-question').focus();
    renderer().catch(e => toast(e.message));
  } else {
    focusBefore?.focus?.();
    if (!busy) idleTimer = setTimeout(releaseWorker, 120000);
  }
}
$('mk-toggle').onclick=()=>open(panel.hidden);$('mk-close').onclick=()=>open(false);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&!document.querySelector('.mk-dialog[open]')){open(false);e.preventDefault();}if(e.ctrlKey&&e.altKey&&e.key.toLowerCase()==='a'){e.preventDefault();open(panel.hidden);}});
function contextStatus(){const s=bridge.ready()?bridge.snapshot():null,mode=$('mk-context').value;$('mk-context-status').textContent=mode==='none'?'':s?((mode==='selection'&&s.selected?'Выделено '+s.selected.length+' символов':'Файл: '+s.name)+' · '+s.language):'Нет открытого файла';}
function refreshFiles(){const box=$('mk-file-list'),checked=new Set([...box.querySelectorAll('input:checked')].map(e=>e.value));box.replaceChildren();const active=bridge.snapshot()?.name;for(const f of bridge.files()){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=f.name;c.checked=checked.size?checked.has(f.name):f.name===active;l.append(c,document.createTextNode(' '+f.name));box.append(l);}contextStatus();}
$('mk-context').onchange=()=>{$('mk-file-list').classList.toggle('mk-hidden',$('mk-context').value!=='files');refreshFiles();};
function connectEditor(){bridge.editor().onDidChangeCursorSelection(contextStatus);bridge.editor().onDidChangeModel(contextStatus);}if(bridge.ready())connectEditor();else window.addEventListener('mk-editor-ready',connectEditor,{once:true});
function setBusy(value){busy=value;for(const id of ['mk-send','mk-chat-select','mk-new','mk-rename','mk-clear','mk-delete','mk-clear-all','mk-mode','mk-explain','mk-errors','mk-learning-open'])$(id).disabled=value;$('mk-stop').disabled=!value;$('mk-loading').classList.toggle('mk-hidden',!value);updateLearningControls();}
function scrollBottom(){const e=$('mk-messages');e.scrollTop=e.scrollHeight;}
async function save(){if(!chat)return;chat.updated=Date.now();const copy=structuredClone(chat);saveQueue=saveQueue.catch(()=>{}).then(()=>store.put(copy));try{await saveQueue;}catch(e){toast('Не удалось сохранить чат: '+e.message+'. Экспортируйте переписку.');}}
async function listChats(){const list=(await store.list()).sort((a,b)=>b.updated-a.updated);const sel=$('mk-chat-select');sel.replaceChildren();for(const c of list){const o=document.createElement('option');o.value=c.id;o.textContent=c.title;sel.append(o);}if(chat)sel.value=chat.id;}
async function newChat(){chat={id:messageId(),title:'Новый чат',created:Date.now(),updated:Date.now(),messages:[]};await save();await listChats();await renderChat();}
function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>Promise.resolve().then(fn).catch(e=>toast(e.message));return b;}
function welcome() {
  const card = document.createElement('div');
  card.className = 'mk-welcome';
  card.innerHTML = '<h3>Вопросы по веб-разработке</h3><div class="mk-prompts"></div>';
  const prompts = {
    html: ['Как добавить ссылку в HTML?', 'Что такое alt у картинки?', 'Как создать нумерованный список?'],
    'html-css': ['Как выровнять блок по центру?', 'Чем отличаются margin и padding?', 'Как создать нумерованный список?'],
    web: ['Как выровнять блок по центру?', 'Чем отличаются Flexbox и Grid?', 'Почему fetch не ловит ошибку 404?'],
  };
  for (const prompt of prompts[learning.referenceScope($('mk-mode').value)]) {
    card.querySelector('.mk-prompts').append(button(prompt, () => send(prompt)));
  }
  return card;
}
async function renderChat() {
  const turn = ++renderSequence;
  const list = $('mk-messages');
  list.replaceChildren();
  if (!chat.messages.length) list.append(welcome());
  for (const message of chat.messages) {
    const article = await renderMessage(message, document.createElement('article'));
    if (turn !== renderSequence) return;
    list.append(article);
  }
  scrollBottom();
}
async function copy(text){try{await navigator.clipboard.writeText(text);}catch{const t=document.createElement('textarea');t.value=text;document.body.append(t);t.select();document.execCommand('copy');t.remove();}toast('Скопировано');}
function decorateLinks(el, allowExternal = true){el.querySelectorAll('a').forEach(a=>{const href=a.getAttribute('href');if(href?.startsWith('/'))a.href='https://developer.mozilla.org'+href;if(!allowExternal||!/^https?:/i.test(a.href)){a.removeAttribute('href');return;}a.target='_blank';a.rel='noopener noreferrer';});}
function guessLanguage(text){return /^\s*</.test(text)?'html':/\{[\s\S]*?:[\s\S]*?;/.test(text)&&!/(const|let|function|=>)/.test(text)?'css':'javascript';}
async function codeActions(container){for(const pre of container.querySelectorAll('pre')){const code=pre.querySelector('code')||pre,text=code.textContent;let lang=code.className.match(/language-([\w-]+)/)?.[1]||guessLanguage(text);if(lang==='js')lang='javascript';const bar=document.createElement('div');bar.className='mk-code-actions';bar.append(button('Копировать',()=>copy(text)),button('Вставить в редактор',()=>propose(text,lang,'insert')),button('Создать файл',()=>propose(text,lang,'new')),button('Показать изменения',()=>propose(text,lang,'insert')));pre.after(bar);if(bridge.ready())bridge.monaco().editor.colorize(text,lang,{}).then(out=>{code.innerHTML=out;}).catch(()=>{});}}
function exportMessage(m){if(!learning.canView(m))return learning.maskedAnswer();return m.content+(m.diagnostics?.length?'\n\n'+m.diagnostics.map(d=>d.file+':'+d.line+' — '+d.message).join('\n'):'')+(m.sources?.length?'\n\nИсточники:\n'+m.sources.map(s=>s.title+(m.scope&&m.scope!=='web'?'':' — '+s.source)+' ('+s.author+', '+s.license+')').join('\n'):'');}
async function renderMessage(m,existing){
 const e=existing||document.createElement('article');e.className='mk-message mk-'+m.role;e.dataset.messageId=m.id;e.replaceChildren();if(m.role==='user'){e.textContent=m.content;if(!existing)$('mk-messages').append(e);return e;}
 if (!learning.canView(m)) {
   e.textContent = learning.maskedAnswer();
   if (!existing) $('mk-messages').append(e);
   return e;
 }
 const scope = m.scope || 'web';
 const label=document.createElement('div');label.className='mk-label';label.textContent=m.label||'Справочная подборка · локальная база';e.append(label);const body=document.createElement('div');body.className='mk-body';try{body.innerHTML=await renderHTML(m.content, ['lite','extended'].includes(m.mode) || /Qwen/i.test(m.label || ''));if (!body.textContent.trim() && m.content.trim()) body.textContent = m.content;}catch{body.textContent=m.content;}decorateLinks(body, scope === 'web');e.append(body);await codeActions(body);
 for(const d of m.diagnostics||[]){const item=document.createElement('div');item.className='mk-diagnostic '+d.level;const b=document.createElement('b');b.textContent=d.file+(d.line?' : '+d.line:'');const p=document.createElement('div');p.textContent=d.message;item.append(b,p);e.append(item);}
 if(m.sources?.length){const sources=document.createElement('div');sources.className='mk-sources';const title=document.createElement('strong');title.textContent='Источники и связанные материалы';sources.append(title);for(const d of m.sources){const row=document.createElement('div');row.className='mk-source';const col=document.createElement('div');col.append(button(d.title,()=>showArticle(d, scope)));const small=document.createElement('small');small.textContent=(d.language==='ru'?'Русский':'English')+' · '+d.author+' · '+d.license;col.append(document.createElement('br'),small);row.append(col);if(d.source&&scope==='web'){const a=document.createElement('a');a.href=d.source;a.textContent='Оригинал ↗';a.target='_blank';a.rel='noopener noreferrer';row.append(a);}sources.append(row);}e.append(sources);}
 const actions=document.createElement('div');actions.className='mk-actions';actions.append(button('Копировать ответ',()=>copy(exportMessage(m))));e.append(actions);if(!existing)$('mk-messages').append(e);return e;
}
function makeDialog(title){const d=document.createElement('dialog');d.className='mk-dialog';const h=document.createElement('div');h.className='mk-dialog-head';h.append(document.createTextNode(title),button('Закрыть',()=>d.close()));d.append(h);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
async function showArticle(source, scope) {
  const dialog = makeDialog(source.title);
  const body = document.createElement('div');
  body.className = 'mk-dialog-content mk-body';
  body.textContent = 'Загрузка локального материала…';
  dialog.append(body);
  dialog.showModal();
  const controller = new AbortController();
  dialog.addEventListener('close', () => controller.abort(), {once: true});
  try {
    const {docs: [doc]} = await request('article', {articleId: source.id, scope}, controller.signal);
    body.innerHTML = await renderHTML(restrictArticle(doc.body, scope));
    decorateLinks(body, scope === 'web');
    const attribution = document.createElement('p');
    attribution.textContent = doc.author + ' · ' + doc.license + ' · ' + doc.modified;
    body.append(attribution);
    await codeActions(body);
  } catch (error) {
    if (error.name !== 'AbortError') body.textContent = error.message;
  }
}
function propose(code,language,kind){
 if(!bridge.ready())return toast('Дождитесь загрузки Monaco.');const snapshot=bridge.snapshot();if(kind!=='new'&&!snapshot)return toast('Откройте файл для вставки.');
 const d=makeDialog('Показать изменения'),meta=document.createElement('div');meta.className='mk-diff-meta';const title=document.createElement('div'),name=document.createElement('input'),select=document.createElement('select');name.setAttribute('aria-label','Имя нового файла');select.setAttribute('aria-label','Способ применения');select.innerHTML='<option value="insert">Вставить в позицию курсора / заменить выделение</option><option value="replace">Заменить содержимое всего файла</option>';
 if(kind==='new'){title.textContent='Будет создан новый файл:';name.value=({html:'component.html',css:'component.css',javascript:'component.js',json:'data.json'})[language]||'example.txt';meta.append(title,name);}else{title.textContent=snapshot.name+' · сравните исходный код и результат';meta.append(title,select);}
 const note=document.createElement('small');note.textContent='До нажатия «Применить» проект не изменится. Правку существующего файла можно отменить через Ctrl+Z.';meta.append(note);d.append(meta);const diffEl=document.createElement('div');diffEl.id='mk-diff';d.append(diffEl);const foot=document.createElement('div');foot.className='mk-dialog-foot';const error=document.createElement('span');error.className='mk-status mk-grow';const cancel=button('Отменить',()=>d.close()),apply=button('Применить',()=>{try{bridge.apply(snapshot,after.getValue(),kind==='new'?name.value.trim():null);d.close();toast(kind==='new'?'Файл создан':'Изменения применены');refreshFiles();}catch(e){error.textContent=e.message;}});apply.className='mk-primary';foot.append(error,cancel,apply);d.append(foot);d.showModal();
 const monaco=bridge.monaco();const before=monaco.editor.createModel(kind==='new'?'':snapshot.text,language);const result=()=>kind==='new'||select.value==='replace'?code:snapshot.text.slice(0,snapshot.start)+code+snapshot.text.slice(snapshot.end);const after=monaco.editor.createModel(result(),language);const diff=monaco.editor.createDiffEditor(diffEl,{readOnly:true,originalEditable:false,automaticLayout:true,renderSideBySide:innerWidth>700,minimap:{enabled:false},fontSize:12,scrollBeyondLastLine:false});diff.setModel({original:before,modified:after});select.onchange=()=>after.setValue(result());name.oninput=()=>{apply.disabled=!bridge.validName(name.value.trim());error.textContent=apply.disabled?'Недопустимое имя или файл уже существует.':'';};if(kind==='new')name.oninput();d.addEventListener('close',()=>{diff.dispose();before.dispose();after.dispose();},{once:true});
}
function getContext(action){const s=bridge.snapshot();let mode=$('mk-context').value;if(['explain','errors'].includes(action)&&mode==='none')mode='selection';let files=[];if(mode==='files'){const names=new Set([...document.querySelectorAll('#mk-file-list input:checked')].map(e=>e.value));files=bridge.files().filter(f=>names.has(f.name));}else if(s&&mode!=='none')files=[{name:s.name,language:s.language,text:mode==='selection'&&s.selected?s.selected:s.text,partial:mode==='selection'&&!!s.selected}];let left=60000,truncated=files.length>8;files=files.slice(0,8).map(f=>{const t=f.text.slice(0,Math.max(0,left));if(t.length<f.text.length)truncated=true;left-=t.length;return {...f,text:t};}).filter(f=>f.text);return {files,logs:$('mk-console').checked||action==='errors'?bridge.logs():[],markers:bridge.markers(),truncated};}
function queryFromCode(ctx){const all=ctx.files.map(f=>f.text).join('\n');return [...new Set([...all.matchAll(/<(\w[\w-]*)\b|\b([\w-]+)\s*:|\b([\w$]+)\s*\(/g)].map(m=>m[1]||m[2]||m[3]))].slice(0,16).join(' ');}
function excerpt(doc,max=3400){const b=doc.body;if(b.length<=max)return b;let cut=b.lastIndexOf('\n\n',max);if(cut<300)cut=max;let text=b.slice(0,cut);if((text.match(/^```/gm)||[]).length%2)text+='\n```';return text+'\n\n*Продолжение — в локальном материале ниже.*';}
function referenceAnswer(docs, context, action, diagnostics, scope) {
  const paragraphs = [];
  if (action === 'generate') paragraphs.push('В справочном режиме доступна подборка готовых примеров.');
  if (action === 'explain') paragraphs.push('Ниже — справка по конструкциям из выбранного кода.');
  if (action === 'errors') {
    const coverage = scope === 'web'
      ? 'Выполнены проверка синтаксиса JavaScript, диагностические правила и сбор ошибок Monaco и консоли.'
      : 'Диагностические правила проверили код по темам текущего этапа.';
    paragraphs.push(coverage + (diagnostics.length
      ? ' Найдены замечания. Проверьте их в контексте проекта.'
      : ' По этим проверкам замечаний нет.'));
    if (scope === 'web' && context.files.some(file => file.partial)) {
      paragraphs.push('Для выделенного фрагмента проверка синтаксиса JavaScript пропущена. Для проверки выберите файл целиком.');
    }
  }
  if (context.truncated) paragraphs.push('Контекст ограничен 60 000 символами и 8 файлами.');
  if (!docs.length) {
    if (scope === 'html') paragraphs.push('В разделе HTML подходящего материала нет. Уточните тег или атрибут.');
    else if (scope === 'html-css') paragraphs.push('В разделах HTML и CSS подходящего материала нет. Уточните тег, атрибут или CSS-свойство.');
    else paragraphs.push('Подходящего ответа в локальной базе не найдено. Уточните название тега, CSS-свойства, JavaScript-метода или текст ошибки.');
    return paragraphs.join('\n\n');
  }
  if (docs.every(doc => doc.confidence === 'nearby')) paragraphs.push('Точного совпадения нет. Ниже — близкий материал.');
  paragraphs.push('### ' + docs[0].title);
  if (docs[0].language === 'en') paragraphs.push('*Этот материал MDN доступен в сборке на английском языке.*');
  paragraphs.push(excerpt(docs[0]));
  return paragraphs.join('\n\n');
}
async function send(question,action='question'){
  if (busy || !chat) return;
  question = (question ?? $('mk-question').value).trim();
  if (!question) return;
  if (chat.messages.length >= 160) return toast('Чат достиг лимита 160 сообщений. Экспортируйте его и создайте новый.');

  const mode = $('mk-mode').value;
  if (!learning.canUse(mode)) return toast('Этот режим пока закрыт. Откройте раздел «Обучение».');
  if (mode !== 'reference' && currentIssue) return toast(currentIssue);
  const referenceScope = learning.referenceScope(mode);
  if (referenceScope !== 'web' && action === 'generate') return toast(scopeMessages[referenceScope]);

  const suppliedContext = getContext(action);
  const ctx = restrictContext(suppliedContext, referenceScope);
  const codeAction = ['explain', 'errors'].includes(action);
  if (codeAction && !suppliedContext.files.length) return toast('Откройте файл или выберите файлы для анализа.');
  const relevantMessages = chat.messages.filter(message =>
    !message.outOfScope && !message.learningNotice && learning.canView(message)
    && (message.role !== 'user' || !blockedTopic(message.content, referenceScope)));
  const history = relevantMessages.map(({role, content}) => ({role, content}));
  const previousQuestion = relevantMessages.findLast(message => message.role === 'user' && !message.followUp)?.content || '';
  const scope = questionScope(question, {previousQuestion});
  const lockedTopic = blockedTopic(scope.query, referenceScope)
    || (referenceScope !== 'web' && codeAction && !ctx.files.length);
  const query = codeAction ? scope.query + ' ' + queryFromCode(ctx) : scope.query;

  setBusy(true);
  controller = new AbortController();
  let m = null, element = null, stream = '';
  try {
    const u = {id: messageId(), role: 'user', content: question, time: Date.now(), followUp: scope.followUp};
    if (!chat.messages.length) {
      chat.title = question.slice(0, 45);
      $('mk-messages').replaceChildren();
    }
    chat.messages.push(u);
    await renderMessage(u);
    $('mk-question').value = '';
    await save();
    await listChats();

    scrollBottom();
    m = {id: messageId(), role: 'assistant', time: Date.now(), content: '', mode, scope: referenceScope};
    if (scope.offTopic) {
      u.outOfScope = true;
      Object.assign(m, {label: 'Тематика помощника', content: topicMessage, outOfScope: true});
    } else if (lockedTopic) {
      u.learningNotice = true;
      Object.assign(m, {label: 'Учебный доступ', content: scopeMessages[referenceScope], learningNotice: true});
    } else {
      $('mk-loading').textContent = 'Поиск в локальной базе…';
      const {docs: articles, diagnostics} = await request(
        'search', {query, context: ctx, scope: referenceScope}, controller.signal,
      );
      const docs = articles.map(doc => ({...doc, body: restrictArticle(doc.body, referenceScope)}));
      m.label = mode === 'reference'
        ? 'Справочная подборка · локальная база'
        : 'Модель в браузере · ' + (mode === 'lite' ? 'Qwen 0.5B' : 'Qwen 1.5B');
      m.diagnostics = action === 'errors' ? diagnostics : [];
      m.sources = docs.slice(0, mode === 'reference' ? 6 : 2).map(({id, title, source, author, license, language}) =>
        ({id, title, source, author, license, language}));
      if (mode === 'reference') {
        m.content = referenceAnswer(docs, ctx, action, diagnostics, referenceScope);
      } else {
        const modelQuestion = scope.followUp
          ? 'Предыдущая задача в этом чате: ' + previousQuestion.slice(0, 300) + '\nТекущее уточнение: ' + question
          : question;
        $('mk-loading').textContent = 'Подготавливаем Qwen…';
        element = document.createElement('article');
        element.className = 'mk-message mk-assistant';
        const body = document.createElement('div');
        body.className = 'mk-body';
        body.style.whiteSpace = 'pre-wrap';
        element.append(body);
        $('mk-messages').append(element);
        try {
          const maxTokens = Number($('mk-tokens').value) || 512;
          const r = await generate(models, {
            mode, question: modelQuestion, context: ctx, docs, history,
            settings: {
              maxTokens,
              temperature: Number($('mk-temperature').value) || 0,
              threads: Number($('mk-threads').value) || 2,
            },
            signal: controller.signal,
            onToken(text) {
              stream = text;
              body.textContent = text;
              scrollBottom();
            },
          });
          m.content = r.answer;
          if (r.truncated) m.content += '\n\n*Контекст сокращён по лимиту памяти модели.*';
          if (r.limited) {
            const adjustedLimit = r.answerLimit && r.answerLimit < maxTokens;
            m.content += adjustedLimit
              ? '\n\n*С учётом размера контекста лимит ответа составил ' + r.answerLimit + ' токенов. Ответ может быть неполным.*'
              : '\n\n*Достигнут лимит длины ответа. Ответ может быть неполным.*';
          } else if (!r.complete) {
            m.content += '\n\n*Соединение прервалось; ответ может быть неполным.*';
          }
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          if (e.code === 'learning_locked') {
            u.learningNotice = true;
            Object.assign(m, {label: 'Учебный доступ', content: e.message, sources: [], diagnostics: [], learningNotice: true});
            $('mk-mode').value = 'reference';
            await learning.load();
          } else {
            if (e.code === 'context_limit') {
              m.label = 'Справочная подборка · контекст слишком большой';
              m.content = 'Локальная модель не выполнила запрос: ' + e.message + '\n\n'
                + referenceAnswer(docs, ctx, action, diagnostics, referenceScope);
            } else {
              m.label = 'Qwen · запрос не выполнен';
              m.content = e.message;
              m.sources = [];
              m.diagnostics = [];
              if (!$('mk-question').value) $('mk-question').value = question;
              await inspectModel();
            }
          }
        }
      }
    }
    chat.messages.push(m);
    await renderMessage(m, element);
    await save();
  } catch (e) {
    m = {
      id: m?.id || messageId(),
      role: 'assistant',
      time: Date.now(),
      ...m,
    };
    if (e.name === 'AbortError') {
      m.label = 'Операция остановлена';
      m.content = stream ? stream + '\n\n*Ответ неполный.*' : 'Операция отменена пользователем.';
    } else {
      m.label = 'Не удалось выполнить запрос';
      m.content = e.message + '\n\nРедактор остаётся доступным. Повторите запрос или откройте новый чат.';
    }
    chat.messages.push(m);
    await renderMessage(m, element);
    await save();
  } finally {
    controller = null;
    setBusy(false);
    if (redrawAfterReset) {
      redrawAfterReset = false;
      await renderChat();
    }
    scrollBottom();
    $('mk-question').focus();
  }
}
$('mk-send').onclick=()=>send();$('mk-question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}};$('mk-stop').onclick=()=>{controller?.abort();if ($('mk-mode').value !== 'reference') models.unload().catch(error => toast(error.message));};
$('mk-explain').onclick=()=>send($('mk-question').value.trim()||'Объясни выбранный код и использованные конструкции.','explain');$('mk-errors').onclick=()=>send($('mk-question').value.trim()||'Найди ошибки в выбранном коде.','errors');$('mk-generate').onclick=()=>{if(!$('mk-question').value.trim()){$('mk-question').placeholder='Опишите, какой код нужно создать…';$('mk-question').focus();toast('Опишите задачу в поле вопроса.');return;}send($('mk-question').value,'generate');};
$('mk-settings-toggle').onclick=()=>$('mk-settings').classList.toggle('mk-hidden');$('mk-history-toggle').onclick=()=>$('mk-history-menu').classList.toggle('mk-hidden');$('mk-new').onclick=newChat;
$('mk-chat-select').onchange=async()=>{await save();chat=(await store.list()).find(c=>c.id===$('mk-chat-select').value);await renderChat();};$('mk-rename').onclick=async()=>{const title=prompt('Название чата:',chat.title)?.trim();if(title){chat.title=title.slice(0,100);await save();await listChats();}};
$('mk-clear').onclick=async()=>{if(confirm('Очистить сообщения текущего чата?')){chat.messages=[];await save();await renderChat();}};$('mk-delete').onclick=async()=>{if(!confirm('Удалить текущий чат?'))return;await store.delete(chat.id);const list=await store.list();if(list.length){chat=list.sort((a,b)=>b.updated-a.updated)[0];await listChats();await renderChat();}else await newChat();};$('mk-clear-all').onclick=async()=>{if(confirm('Удалить всю историю Mk_Im AI с этого устройства?')){await store.clear();await newChat();}};
$('mk-export').onclick=()=>bridge.download('Mk_Im_AI_chat.md','# '+chat.title+'\n\n'+chat.messages.map(m=>'## '+(m.role==='user'?'Вы':m.label||'Mk_Im AI')+'\n\n'+exportMessage(m)).join('\n\n---\n\n'),'text/markdown;charset=utf-8');
function clearModelIssue() {
  ++modelCheck;
  clearTimeout(modelCheckTimer);
  currentIssue = '';
  $('mk-model-notice').hidden = true;
}
async function inspectModel() {
  const turn = ++modelCheck;
  const mode = $('mk-mode').value;
  let status;
  try {
    status = await models.inspect();
  } catch (e) { if (turn === modelCheck) currentIssue = e.message; }
  if (turn !== modelCheck || mode !== $('mk-mode').value) return;
  if (status) currentIssue = mode !== 'reference' && !status.supported
    ? 'Для работы Qwen нужен современный браузер с WebAssembly и защищённое соединение.' : '';
  $('mk-model-status').textContent = status?.loaded
    ? 'В памяти: ' + status.models[status.loaded].name + '.'
    : 'Модель загружается при первом вопросе. Код и переписка обрабатываются на устройстве.';
  $('mk-model-reason').textContent = currentIssue;
  $('mk-model-notice').hidden = !currentIssue;
  updateLearningControls();
  return status;
}
$('mk-model-check').onclick = $('mk-recheck').onclick = inspectModel;
function recheckOnReturn() {
  if (!document.hidden && !panel.hidden && $('mk-mode').value !== 'reference' && !busy) inspectModel();
}
window.addEventListener('focus', recheckOnReturn);
document.addEventListener('visibilitychange', recheckOnReturn);
$('mk-model-unload').onclick = async () => {
  controller?.abort();
  try { await models.unload(); const status = await inspectModel(); if (status && !status.loaded) toast('Локальная модель выгружена.'); }
  catch (error) { toast(error.message); }
};
$('mk-mode').onchange = async () => {
  const select = $('mk-mode');
  if (!learning.canUse(select.value)) {
    select.value = 'reference';
    toast('Этот режим пока закрыт. Откройте раздел «Обучение».');
  }
  const mode = select.value;
  clearModelIssue();
  if (mode !== 'reference') currentIssue = 'Проверяем поддержку браузера…';
  updateLearningControls();
  if (chat && !chat.messages.length) await renderChat();
  if (mode !== select.value) return;
  $('mk-mode-tip').hidden = mode === 'reference';
  $('mk-mode-tip').textContent = mode === 'lite' ? 'При первом вопросе браузер скачает 491 МБ.' : 'При первом вопросе браузер скачает 1,12 ГБ.';
  if (mode !== 'reference') return inspectModel();
  try { await models.unload(); } catch (error) { toast(error.message); }
};
$('mk-threads').value=String(Math.max(1,Math.min(4,(navigator.hardwareConcurrency||3)-1)));for(const id of ['mk-tokens','mk-temperature','mk-threads']){try{const value=localStorage.getItem(MkPlatform.storageKey(id));if(value!==null)$(id).value=value;}catch{}$(id).onchange=()=>{const e=$(id);e.value=String(Math.max(Number(e.min),Math.min(Number(e.max),Number(e.value)||Number(e.min))));try{localStorage.setItem(MkPlatform.storageKey(id),e.value);}catch{}};}
open(true, false);
(async()=>{updateLearning();await learning.load();await store.open();if(store.warning)toast(store.warning);const list=await store.list();if(list.length){chat=list.sort((a,b)=>b.updated-a.updated)[0];await listChats();await renderChat();}else await newChat();updateLearningControls();})().catch(e=>toast(e.message));
