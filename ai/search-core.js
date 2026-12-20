(function(root){
 const stop=new Set('как почему что это такой такая такое сделать делать работает работать нужно нужен можно для при мне мой моя мои пожалуйста объясни объяснить расскажи найти ошибки код кода сгенерируй пример примеры покажи помоги использовать между или где когда чем через какой какая какие html5 the a an is are how to what why in of for with my please code example does do use explain and on this that'.split(' '));
 const synonyms=[
 [/рандом|случайн.{0,20}числ|угада[йть].{0,18}числ|угадыван|random\s+number/i,'Math.random random number generator number guessing game'],
 [/(?:сч[её]тчик|подсч[её]т|количество).{0,30}попыт|неверн.{0,20}попыт/i,'counter increment increment operator let count attempts'],
 [/центр|центрир|цетр|center/i,'center flex align-items justify-content grid place-items'],[/фле[ккcс]|flex|flxe|flax/i,'flexbox flex display align-items justify-content flex-wrap'],[/сетк|колон|грид|grid/i,'grid grid-template-columns repeat minmax gap'],[/отступ|margin|padding/i,'margin padding gap box-model'],[/ширин|высот|размер|width|height/i,'width height box-sizing sizing'],[/адаптив|мобильн|телефон|responsive/i,'responsive media queries viewport'],[/переменн|variable/i,'let const var custom-properties'],[/замыкани|closure/i,'closures closure lexical scope'],[/асинхрон|промис|promise|async|await/i,'async await promise asynchronous'],[/событи|клик|нажат|event|click/i,'event addEventListener click bubbling'],[/делегиров|delegat/i,'event delegation target closest'],[/запрос|сервер|fetch|network/i,'fetch response request http cors'],[/массив|array/i,'array map filter reduce sort'],[/сортир|sort/i,'array sort toSorted compare'],[/фильтр|filter/i,'array filter'],[/сумм|reduce/i,'array reduce'],[/объект|object/i,'object properties entries keys'],[/прототип|prototype/i,'prototype inheritance'],[/класс|class/i,'class classes'],[/функци|function/i,'function return arrow'],[/стрелоч|arrow/i,'arrow functions this'],[/контекст|this\b/i,'this bind call apply'],[/цикл|loop/i,'for while iteration'],[/услови|condition/i,'if else switch conditional'],[/тип[ыа]?\b|typeof|types/i,'data types typeof coercion'],[/равен|сравнен|equal/i,'equality comparison strict'],[/модул|import|export/i,'modules import export'],[/ошибк|error|исключени/i,'error try catch exception'],[/event.?loop|микрозадач/i,'event loop microtask queueMicrotask'],[/форм[аыу]|form/i,'form input label validation'],[/кнопк|button/i,'button click'],[/изображ|картин|img|image/i,'img image alt picture'],[/ссылк|link|href/i,'anchor href link'],[/таблиц|table/i,'table thead tbody th tr td'],[/семанти|semantic/i,'semantic main header nav article section'],[/доступност|accessib|скринридер/i,'accessibility aria label keyboard focus'],[/валидац|validat/i,'validation required pattern checkValidity'],[/видео|video|аудио|audio/i,'video audio source track'],[/метадан|seo|поисков/i,'meta title description metadata'],[/селектор|selector/i,'selectors querySelector'],[/специфич|specificity/i,'specificity cascade selectors'],[/каскад|cascade/i,'cascade layers @layer'],[/наследован|inherit/i,'inherit inheritance'],[/позицион|position|absolute|sticky/i,'position absolute relative sticky containing block'],[/слои|z-index/i,'z-index stacking context'],[/анимац|animation/i,'animation keyframes transition'],[/псевдокласс|hover|focus/i,'pseudo-classes :hover :focus :focus-visible'],[/псевдоэлемент|before|after/i,'pseudo-elements ::before ::after content'],[/хранилищ|сохран|storage|localstorage/i,'localStorage storage indexeddb'],[/консол|console/i,'console log error debugging'],[/dom\b/i,'document DOM querySelector createElement'],[/текст|textcontent/i,'textContent innerHTML'],[/безопас|xss/i,'security innerHTML textContent sandbox'],[/debounce|дебаунс|задержк/i,'debounce setTimeout clearTimeout'],[/единиц|rem\b|em\b|vh\b/i,'length units rem em vh dvh'],[/контейнер|container/i,'container queries @container'],[/диалог|модаль|dialog/i,'dialog showModal close'],[/шаблон|компонент|template/i,'template component html'],[/список|list/i,'ul ol li list'],[/деструктур|destructur/i,'destructuring assignment'],[/разниц|отлич/i,'comparison differences']];
 function normalize(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/(?:array|object|string)\.prototype\./g,'');}
 function tokenize(s){return normalize(s).match(/[\p{L}\p{N}_$-]+/gu)||[];}
 function processTerm(s){if(stop.has(s)||s.length<2)return null;return /[а-я]/.test(s)&&s.length>5?s.replace(/(иями|ями|ами|ого|ему|ому|ыми|ими|ость|ости|ение|ения|ать|ять|ить|ый|ий|ая|ое|ые|ой|ей|ов|ах|ях|ам|ям|ом|ем|а|ы|и|у|е)$/,''):s;}
 function expand(s){const a=[s];for(const [re,v] of synonyms)if(re.test(s))a.push(v);return a.join(' ');}
 function options(){return {fields:['title','aliases','slug','intro'],storeFields:['title','slug','chunk','language','category'],tokenize,processTerm,searchOptions:{boost:{title:8,aliases:6,slug:3,intro:1},prefix:t=>t.length>=4,fuzzy:t=>t.length>4?.17:false}};}
 const htmlRecipes = new Set(['form', 'image', 'semantic', 'table', 'template']);
 const cssRecipes = new Set(['animation', 'box', 'center', 'container', 'flex-grid', 'focus', 'overflow', 'responsive', 'specificity', 'sticky', 'variables']);

 function matchesScope(hit, scope) {
  if (scope === 'web') return true;
  if (scope !== 'html' && scope !== 'html-css') return false;
  if (hit.category === 'html') return true;
  if (hit.category === 'css') return scope === 'html-css';
  if (hit.category !== 'examples') return false;
  const recipe = hit.slug.split('/').at(-1);
  return htmlRecipes.has(recipe) || (scope === 'html-css' && cssRecipes.has(recipe));
 }

 function search(engine, question, limit = 6, scope = 'web') {
  const terms = tokenize(question).map(processTerm).filter(Boolean).slice(0, 32);
  if (!terms.length) return [];
  const normalizedQuestion = normalize(question).replace(/[<>]/g, '').trim();
  const hits = engine.search(expand(question), {
   combineWith: 'OR',
   filter: hit => matchesScope(hit, scope),
  });
  for (const hit of hits) {
   const title = normalize(hit.title);
   const exact = title === normalizedQuestion || title.replace(/[()]/g, '') === normalizedQuestion;
   const titleTerms = new Set(tokenize(title + ' ' + hit.slug).map(processTerm));
   const matches = terms.filter(term => titleTerms.has(term)).length;
   hit.rank = hit.score + (exact ? 1000 : 0) + matches * 12
    + (hit.language === 'ru' ? 4 : 0) + (hit.category === 'examples' ? 10 : 0);
   hit.confidence = exact ? 'exact' : matches ? 'related' : 'nearby';
  }
  return hits.sort((a, b) => b.rank - a.rank).slice(0, limit);
 }
 root.MkSearch={normalize,tokenize,processTerm,expand,options,search,matchesScope};
})(typeof self!=='undefined'?self:globalThis);
