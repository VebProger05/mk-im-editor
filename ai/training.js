/* Self-study questions on the static site. Graded classes use the local server's own bank. */
import {practiceChecks} from './practice.js';

const html = [
  ['Внутри какого элемента размещают видимое содержимое страницы?', ['head','body','title','meta'], 1],
  ['Как связать подпись label с полем ввода?', ['Дать им один class','Установить placeholder','Указать id поля в атрибуте for у label','Добавить title форме'], 2],
  ['Какой элемент группирует пункты списка с маркерами?', ['ul','li','ol','p'], 0],
  ['Как сделать текст ссылкой на раздел с id="contacts"?', ['Добавить name="contacts" тексту','Создать тег link в body','Указать href=".contacts"','Указать href="#contacts" у ссылки'], 3],
  ['Как кратко описать смысл фотографии для человека, который её не видит?', ['Атрибутом width','Атрибутом alt','Именем CSS-класса','Атрибутом loading'], 1],
  ['Какой тег содержит главную навигацию страницы?', ['section','address','nav','figure'], 2],
  ['Чтобы кнопка внутри формы по умолчанию не отправляла форму, какой type задать?', ['button','submit','form','reset-form'], 0],
  ['В какой элемент поместить название для вкладки браузера?', ['header','caption','h1','title'], 3],
  ['Каким атрибутом обозначают язык страницы?', ['charset','lang','type','country'], 1],
  ['Какой элемент подойдёт для отдельной самостоятельной публикации?', ['aside','span','article','br'], 2],
];
const css = [
  ['Как выбрать каждый элемент с классом card?', ['#card','.card','card','*card'], 1],
  ['Как задать внутренний отступ карточки?', ['padding','gap','margin','outline'], 0],
  ['Как включить раскладку Flexbox у контейнера?', ['position: flex','layout: flex','display: flex','float: flex'], 2],
  ['Какое свойство задаёт расстояние между ячейками Grid?', ['padding-inline','line-height','border-spacing-grid','gap'], 3],
  ['Как задать элементу ширину с учётом padding и border?', ['box-sizing: content-box','box-sizing: border-box','display: block','width: auto'], 1],
  ['Как выбрать ссылку при наведении указателя?', ['a::before','a:focus','a:hover','a[hover]'], 2],
  ['Какое правило применяет оформление при заданной ширине экрана?', ['@media','@import','@font-face','@keyframes'], 0],
  ['Какое свойство задаёт расстояние между строками текста?', ['text-align','font-weight','letter-spacing','line-height'], 3],
];
const js = [
  ['Как получить элемент с id="total"?', ['document.getElementById("total")','document.createElement("total")','window.getId("total")','document.querySelector("total")'], 0],
  ['Как подписать кнопку на щелчок?', ['button.push("click", f)','button.addEventListener("click", f)','button.onload = "click"','button.style.click = f'], 1],
  ['Чему равно строгое сравнение 5 === "5"?', ['true','undefined','false','5'], 2],
  ['Как добавить значение в конец массива?', ['values.shift(x)','values.pop(x)','values.join(x)','values.push(x)'], 3],
  ['Что делает event.preventDefault() в обработчике отправки формы?', ['Отменяет стандартное действие','Стирает форму','Удаляет обработчик','Перезагружает страницу'], 0],
  ['Чему равен n после let n = 2 и n += 3?', ['23','5','3','undefined'], 1],
  ['Как вывести введённый пользователем текст в абзаце без интерпретации HTML?', ['p.className = value','p.innerHTML = value','p.textContent = value','p.id = value'], 2],
];
const groups = {1: html, 2: [...css, html[2], html[5]], 3: [...js, css[3], css[6], html[6]]};
const passScore = 8;
const keyFor = step => MkPlatform.storageKey('training-v1-' + step);
const memory = new Set();

function has(step) {
  try { return memory.has(step) || localStorage.getItem(keyFor(step)) === 'passed'; }
  catch { return memory.has(step); }
}

export function trainingState() {
  const stage = [1, 2, 3].find(step => !has(step)) || 4;
  return {stage, completed: stage === 4 && has(4), access: {
    reference: ['html', 'html-css', 'web', 'web'][stage - 1], lite: false, extended: false,
  }};
}

function record(step) {
  memory.add(step);
  try { localStorage.setItem(keyFor(step), 'passed'); return ''; }
  catch { return 'Браузер разрешил сохранить результат только до закрытия вкладки.'; }
}

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function trainingRequest(path, body) {
  const {stage} = trainingState();
  if (path === '/api/learning/practice') {
    if (stage !== 4 || !Object.keys(practiceChecks).every(name => body.checks?.[name] === true)) {
      throw new Error('Сначала пройдите три теста и исправьте замечания к проекту.');
    }
    const warning = record(4);
    return {state: trainingState(), warning};
  }
  if (path !== '/api/learning/quiz' && path !== '/api/learning/quiz/grade') {
    throw new Error('Для работы с локальной моделью подключите компьютер.');
  }
  const questions = groups[stage];
  if (!questions || (path.endsWith('/grade') && body.stage !== stage)) throw new Error('Этап изменился. Откройте раздел «Обучение» заново.');
  const ids = questions.map((_, i) => 'study-' + stage + '-' + (i + 1));
  if (path === '/api/learning/quiz') {
    return {stage, passScore, questions: shuffle(questions.map(([text, options], i) => ({
      id: ids[i], text, options: shuffle(options.map((text, id) => ({id, text}))),
    })))};
  }
  if (!body.answers || Object.keys(body.answers).length !== ids.length || !ids.every((id, i) =>
    Number.isInteger(body.answers[id]) && body.answers[id] >= 0 && body.answers[id] < questions[i][1].length)) {
    throw new Error('Выберите один ответ на каждый вопрос.');
  }
  const score = questions.filter((q, i) => body.answers[ids[i]] === q[2]).length;
  const passed = score >= passScore;
  const warning = passed ? record(stage) : '';
  return {score, passed, total: questions.length, passScore, warning, state: trainingState()};
}

export function isTrainingKey(key) {
  return key === null || [1, 2, 3, 4].some(step => key === keyFor(step));
}
