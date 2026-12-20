import {practiceChecks} from './practice.js';

const key = MkPlatform.storageKey('web-course-v1');
const grants = {reference: 1, lite: 2, extended: 4, all: 15};
const teacherDigest = '5994471abb01112afcc18159f6cc74b4f511b99806da59b3caf5a9c173cacfc5';
let memory, useMemory = false, questionBank;

function record() {
  if (!useMemory) {
    try {
      const item = JSON.parse(localStorage.getItem(key));
      if (item && [1, 2, 3, 4].includes(item.stage) && typeof item.run === 'string' && Number.isInteger(item.grants)) {
        return item;
      }
    } catch { /* Storage can be unavailable in a private profile. */ }
  }
  if (!memory) save({stage: 1, completed: false, grants: 0, run: crypto.randomUUID()});
  return memory;
}

function save(next) {
  memory = next;
  try { localStorage.setItem(key, JSON.stringify(next)); }
  catch { useMemory = true; }
}

function state(profile) {
  const {stage, grants, completed, run} = profile;
  return {stage, completed, run, teacherStages: Boolean(grants & 8), access: {
    reference: (grants & 1) || stage >= 3 ? 'web' : stage === 2 ? 'html-css' : 'html',
    lite: stage === 4 || Boolean(grants & 2),
    extended: completed || Boolean(grants & 4),
  }};
}
export const webState = () => state(record());
export const isCourseKey = name => name === null || name === key;

function shuffled(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
async function questions() {
  if (!questionBank) {
    questionBank = fetch(new URL('./learning-questions.json', import.meta.url)).then(res => {
      if (!res.ok) throw new Error('Не удалось загрузить вопросы. Повторите попытку.');
      return res.json();
    }).catch(error => { questionBank = undefined; throw error; });
  }
  return questionBank;
}
async function checkTeacher(code) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code)));
  const digest = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
  if (digest !== teacherDigest) throw new Error('Неверный код преподавателя. Доступ закрыт.');
}

async function apply(path, body, signal) {
  signal?.throwIfAborted();
  const tester = path === 'quiz' || path === 'quiz/grade';
  const bank = tester ? await questions() : null;
  if (path === 'teacher' || path === 'reset') await checkTeacher(body.code);
  signal?.throwIfAborted();
  const profile = {...record()};
  const previous = state(profile);
  const preview = tester ? body.previewStage !== undefined : body.preview === true;
  if (preview && !previous.teacherStages) throw new Error('Просмотр других этапов доступен преподавателю.');
  let result = {};
  if (path === 'reset') {
    save({stage: 1, completed: false, grants: 0, run: crypto.randomUUID()});
  } else if (path === 'teacher') {
    if (!Object.hasOwn(grants, body.target)) throw new Error('Выберите режим.');
    save({...profile, grants: profile.grants | grants[body.target]});
  } else if (tester) {
    const stage = preview ? body.previewStage : profile.stage;
    if (![1,2,3].includes(stage)) throw new Error('Откройте текущий этап обучения.');
    const items = bank[stage];
    if (path === 'quiz') return {stage, preview, run: profile.run, passScore: 8,
      questions: shuffled(items).map(q => ({id: q.id, text: q.text,
        options: shuffled(q.options.map((text, id) => ({id, text})))}))};
    if (body.stage !== stage || body.run !== profile.run) throw new Error('Этот тест устарел. Откройте его заново.');
    if (!items.every(q => Number.isInteger(body.answers?.[q.id]) && body.answers[q.id] >= 0 && body.answers[q.id] < q.options.length)) {
      throw new Error('Выберите один ответ в каждом вопросе.');
    }
    const score = items.filter(q => body.answers[q.id] === q.correct).length;
    const passed = score >= 8;
    if (passed && !preview) save({...profile, stage: stage + 1});
    result = {score, passed, passScore: 8, total: items.length, preview};
  } else if (path === 'practice') {
    if (body.run !== profile.run || (!preview && profile.stage !== 4)) throw new Error('Откройте практику на текущем этапе.');
    if (!Object.keys(practiceChecks).every(k => body.checks?.[k] === true)) throw new Error('Исправьте отмеченные пункты практики.');
    if (!preview) save({...profile, completed: true});
    result = {preview};
  } else throw new Error('Неизвестное действие в учебном режиме.');
  return {...result, state: webState(), warning: useMemory ? 'Прогресс сохранён до закрытия вкладки.' : ''};
}
export function courseRequest(path, body, signal) {
  const change = () => apply(path, body, signal);
  return navigator.locks ? navigator.locks.request(key, change) : change();
}
