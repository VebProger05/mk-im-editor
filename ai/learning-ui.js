import {bindTeacherActions} from './teacher-access.js';
import {checkPractice, practiceChecks} from './practice.js';

const stages = [
  {name: 'HTML', test: 'Тест по HTML', description: 'Изучите разметку, ссылки, списки, формы и структуру страницы.'},
  {name: 'CSS', test: 'Тест по CSS', description: 'Изучите селекторы, оформление и раскладку страницы.'},
  {name: 'JavaScript', test: 'Тест по JavaScript', description: 'Изучите переменные, условия, работу с DOM и обработку событий.'},
  {name: 'Практика', description: 'Создайте страницу со счётчиком нажатий и проверьте её в редакторе.'},
];

const modeNames = {
  reference: 'Полный справочный режим',
  lite: 'Qwen 0.5B · облегчённый',
  extended: 'Qwen 1.5B · расширенный',
  all: 'Все режимы сразу · все 4 этапа',
};

const scopeNames = {
  html: 'HTML',
  'html-css': 'HTML и CSS',
  web: 'вся веб-разработка',
};

const scopeLevel = {html: 1, 'html-css': 2, web: 3};
const lockedHistory = 'Этот ответ станет доступен после открытия соответствующего раздела или модели.';

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function action(text, handler, id = '') {
  const button = element('button', text);
  button.type = 'button';
  if (id) button.id = id;
  button.onclick = handler;
  return button;
}

export class LearningUI {
  constructor({request, readState, backend, dialog, files, edit, changed, notify}) {
    this.readState = readState;
    this.backend = backend;
    this.revision = 0;
    this.request = request;
    this.dialog = dialog;
    this.files = files;
    this.edit = edit;
    this.changed = changed;
    this.notify = notify;
    this.state = {stage: 1, completed: false, access: {reference: 'html', lite: false, extended: false}};
  }

  async load() {
    const revision = ++this.revision;
    try {
      const state = await this.readState();
      if (this.revision === revision) await this.setState(state);
    } catch {
      if (this.revision !== revision) return;
      await this.setState({stage:1, completed:false, access:{reference:'html', lite:false, extended:false}});
      this.notify('Учебный прогресс недоступен. Проверьте соединение с редактором и откройте «Обучение» ещё раз.');
    }
  }

  async setState(state) {
    this.revision++;
    this.state = state;
    await this.changed();
  }

  async post(path, body, signal) {
    const response = await this.request('/api/learning/' + path, body, signal);
    const result = await response.json();
    if (result.warning) this.notify(result.warning);
    return result;
  }

  get canPreviewStages() {
    return this.state.teacherStages === true && !this.backend.training;
  }

  canUse(mode) {
    return Boolean(this.state.access[mode]) && (mode === 'reference' || !this.backend.training);
  }

  referenceScope(mode = 'reference') {
    return mode === 'reference' ? this.state.access.reference : 'web';
  }

  canView(message) {
    if (message.role !== 'assistant' || message.outOfScope || message.learningNotice) return true;
    let mode = message.mode;
    if (!mode) {
      if (/Qwen 0\.5B/i.test(message.label || '')) mode = 'lite';
      else if (/Qwen 1\.5B/i.test(message.label || '')) mode = 'extended';
      else mode = 'reference';
    }
    if (!this.canUse(mode)) return false;
    return mode !== 'reference' || scopeLevel[this.referenceScope()] >= scopeLevel[message.scope || 'web'];
  }

  maskedAnswer() {
    return lockedHistory;
  }

  openDialog(title) {
    const dialog = this.dialog(title);
    dialog.classList.add('mk-learning-dialog');
    dialog.setAttribute('aria-label', title);
    const body = element('div', '', 'mk-dialog-content mk-learning-body');
    dialog.append(body);
    dialog.showModal();
    return {dialog, body};
  }

  overview() {
    const {dialog, body} = this.openDialog('Этапы обучения');
    dialog.classList.add('mk-learning-overview');
    const {stage, completed, access} = this.state;
    const progression = element('ol', '', 'mk-learning-steps');
    stages.forEach(({name}, index) => {
      const done = completed || index + 1 < stage;
      const step = element('li', name, done ? 'done' : '');
      if (!completed && index + 1 === stage) step.setAttribute('aria-current', 'step');
      progression.append(step);
    });
    const active = stages[stage - 1];
    body.append(
      progression,
      element('h3', completed ? 'Курс завершён' : 'Этап ' + stage + ' из 4 · ' + active.name),
      element('p', completed ? (this.backend.training ? 'Три тренировки и практическая работа пройдены в этом браузере.' : 'Вы прошли тесты и практическую работу. Все режимы доступны.') : active.description),
    );

    const availability = element('ul', '', 'mk-learning-access');
    availability.append(
      element('li', 'Справочник · ' + scopeNames[access.reference]),
      element('li', modeNames.lite + ' · ' + (access.lite ? 'доступна' : 'после теста по JavaScript')),
      element('li', modeNames.extended + ' · ' + (access.extended ? 'доступна' : 'после практики')),
    );
    if (this.backend.training) {
      availability.replaceChildren(element('li', 'Справочник · ' + scopeNames[access.reference]));
      body.append(element('p', 'Тренировочный результат сохраняется в этом браузере. Для зачёта и моделей подключите компьютер до начала теста.'));
    }
    body.append(availability);

    const buttons = element('div', '', 'mk-learning-buttons');
    if (!completed) {
      const next = action(stage === 4 ? 'Открыть практику' : active.test, () => {
        dialog.close();
        if (stage === 4) this.practice();
        else this.quiz();
      }, 'mk-learning-next');
      next.className = 'mk-primary';
      buttons.append(next);
    }
    if (!this.backend.training) buttons.append(action('Преподавателю', () => {
      dialog.close();
      if (this.backend.paired) this.backend.teacher();
      else this.teacher();
    }, 'mk-learning-teacher'));
    body.append(buttons);
    if (this.canPreviewStages) {
      const section = element('section', '', 'mk-stage-preview');
      section.append(element('h3', 'Просмотр преподавателя'), this.previewIntro(), this.stageChoices(dialog));
      body.append(section);
    }
  }

  previewIntro() {
    return element('p', 'Выберите любой этап. Можно посмотреть задания и проверить ответы. Зачётный прогресс студента ведётся отдельно.');
  }

  stageChoices(dialog, current = 0) {
    const nav = element('nav', '', current ? 'mk-stage-switcher' : 'mk-preview-choices');
    nav.setAttribute('aria-label', 'Этапы для просмотра');
    for (const [index, item] of stages.entries()) {
      const stage = index + 1;
      const label = current ? item.name : stage + '. ' + (item.test || 'Практическая работа');
      const button = action(label, () => {
        if (!dialog.open || !this.canPreviewStages || current === stage) return;
        dialog.close();
        if (stage === 4) this.practice(true);
        else this.quiz(stage);
      }, (current ? 'mk-switch-stage-' : 'mk-preview-') + stage);
      if (stage === current) button.setAttribute('aria-current', 'step');
      nav.append(button);
    }
    return nav;
  }

  catalog() {
    if (!this.canPreviewStages) return false;
    const existing = document.querySelector('dialog.mk-stage-catalog[open]');
    if (existing) {
      existing.querySelector('nav button').focus();
      return true;
    }
    for (const previous of document.querySelectorAll('dialog.mk-preview-dialog[open], dialog.mk-learning-overview[open]')) {
      previous.close();
    }
    const {dialog, body} = this.openDialog('Просмотр преподавателя');
    dialog.classList.add('mk-stage-catalog', 'mk-preview-dialog');
    const choices = this.stageChoices(dialog);
    body.append(this.previewIntro(), choices);
    choices.querySelector('button').focus();
    return true;
  }

  addPreviewNavigation(dialog, body, stage) {
    dialog.classList.add('mk-preview-dialog');
    const nav = this.stageChoices(dialog, stage);
    body.before(nav);
    nav.querySelector('[aria-current]').focus();
  }

  backToStages(dialog) {
    return action('К списку этапов', () => { dialog.close(); this.catalog(); });
  }

  async quiz(previewStage) {
    if (previewStage && !this.canPreviewStages) return;
    const title = stages[(previewStage || this.state.stage) - 1].test || 'Проверка знаний';
    const {dialog, body} = this.openDialog(previewStage ? 'Просмотр · ' + title : title);
    if (previewStage) this.addPreviewNavigation(dialog, body, previewStage);
    body.textContent = 'Загружаем вопросы…';
    const controller = new AbortController();
    dialog.addEventListener('close', () => controller.abort(), {once: true});
    try {
      const quiz = await this.post('quiz', previewStage ? {previewStage} : {}, controller.signal);
      if (!dialog.open) return;
      if (previewStage && (quiz.preview !== true || quiz.stage !== previewStage)) {
        throw new Error('Откройте список этапов и выберите тест ещё раз.');
      }
      this.renderQuiz(dialog, body, quiz, controller.signal);
    } catch (error) {
      if (dialog.open) body.textContent = error.message;
    }
  }

  renderQuiz(dialog, body, quiz, signal) {
    const form = element('form', '', 'mk-quiz');
    form.id = quiz.preview ? 'mk-preview-quiz' : 'mk-quiz';
    if (quiz.preview) form.append(this.backToStages(dialog),
      element('p', 'Пробный тест преподавателя. Результат виден только для этой попытки.'));
    form.append(element('p', 'Выберите один вариант в каждом вопросе. Проходной балл — '
      + quiz.passScore + ' из ' + quiz.questions.length + ' баллов.'));
    for (const [index, question] of quiz.questions.entries()) {
      const group = element('fieldset', '', 'mk-quiz-question');
      group.append(element('legend', (index + 1) + '. ' + question.text));
      for (const option of question.options) {
        const label = element('label', '', 'mk-quiz-option');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = question.id;
        input.value = String(option.id);
        input.required = true;
        label.append(input, element('span', option.text));
        group.append(label);
      }
      form.append(group);
    }
    const result = element('p', '', 'mk-learning-feedback');
    result.setAttribute('role', 'status');
    const submit = element('button', 'Проверить тест', 'mk-primary');
    submit.type = 'submit';
    form.append(result, submit);
    body.replaceChildren(form);

    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      result.textContent = 'Проверяем ответы…';
      const answers = Object.fromEntries([...new FormData(form)].map(([id, value]) => [id, Number(value)]));
      try {
        const submission = {stage: quiz.stage, answers, run: quiz.run};
        if (quiz.preview) submission.previewStage = quiz.stage;
        const grade = await this.post('quiz/grade', submission, signal);
        if (!dialog.open || signal.aborted) return;
        await this.setState(grade.state);
        if (dialog.open) this.quizResult(dialog, body, grade);
      } catch (error) {
        if (dialog.open) result.textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    };
  }

  quizResult(dialog, body, grade) {
    const heading = element('h3', grade.preview ? 'Результат пробного теста' : grade.passed ? 'Тест пройден' : 'Вы не прошли проверку');
    const score = element('p', 'Результат — ' + grade.score + ' из ' + grade.total + '.', 'mk-learning-score');
    const note = grade.preview ? 'Пробная проверка завершена. Студент продолжает со своего зачётного этапа.' : grade.passed
      ? 'Открыт этап «' + stages[grade.state.stage - 1].name + '».'
        + (grade.state.stage === 4 && !this.backend.training ? ' В списке режимов теперь доступна Qwen 0.5B.' : '')
      : 'Доступ к следующему этапу закрыт. Для зачёта нужно набрать ' + grade.passScore + ' баллов.';
    const button = grade.preview ? this.backToStages(dialog) : action(grade.passed ? 'К новому этапу' : 'Повторить тест', () => {
      dialog.close();
      if (grade.passed) this.overview();
      else this.quiz();
    });
    score.id = grade.preview ? 'mk-preview-quiz-result' : 'mk-quiz-result';
    score.setAttribute('role', 'status');
    body.replaceChildren(heading, score, element('p', note), button);
    body.scrollTop = 0;
    button.focus();
  }

  teacher() {
    const {dialog, body} = this.openDialog('Доступ преподавателя');
    const form = element('form', '', 'mk-teacher-form');
    form.id = 'mk-teacher-form';
    const target = document.createElement('select');
    target.id = 'mk-teacher-target';
    const modeLabel = element('label', 'Что открыть');
    modeLabel.htmlFor = target.id;
    for (const [value, text] of Object.entries(modeNames)) {
      const option = element('option', text);
      option.value = value;
      target.append(option);
    }
    target.value = 'all';
    const field = document.createElement('input');
    field.type = 'password';
    field.inputMode = 'numeric';
    field.maxLength = 5;
    field.required = true;
    field.autocomplete = 'off';
    field.id = 'mk-teacher-code';
    const codeLabel = element('label', 'Код преподавателя');
    codeLabel.htmlFor = field.id;
    const submit = element('button', 'Разблокировать', 'mk-primary');
    submit.type = 'submit';
    const feedback = element('p', '', 'mk-learning-feedback');
    feedback.id = 'mk-teacher-result';
    feedback.setAttribute('role', 'status');
    const reset = element('button', 'Вернуть на этап 1');
    reset.id = 'mk-teacher-reset';
    reset.type = 'submit';
    reset.value = 'reset';
    const buttons = element('div', '', 'mk-learning-buttons');
    buttons.append(submit, reset);
    const browse = action('Открыть список этапов', () => { dialog.close(); this.catalog(); }, 'mk-browse-stages');
    browse.hidden = !this.state.teacherStages;
    form.append(modeLabel, target, codeLabel, field, buttons, feedback, browse);
    body.append(element('p', 'Код открывает выбранный режим. Пункт «Все режимы сразу» также открывает просмотр всех этапов.'),
      element('p', 'Чтобы начать обучение заново, введите код и нажмите «Вернуть на этап 1». Это сбросит тесты, практику и разрешения в текущем профиле.'), form);
    bindTeacherActions(form, {
      field, target, feedback,
      request: (path, data) => this.post(path, data),
      changed: async state => {
        await this.setState(state);
        browse.hidden = !state.teacherStages;
      },
    });
  }

  practice(preview = false) {
    if (preview && !this.canPreviewStages) return;
    const practiceRun = this.state.run;
    const previousDialog = preview && document.querySelector('dialog[open]');
    const {dialog, body} = this.openDialog(preview ? 'Просмотр · Практическая работа' : 'Практика · счётчик нажатий');
    if (preview) {
      this.addPreviewNavigation(dialog, body, 4);
      body.append(this.backToStages(dialog), element('p', 'Пробная проверка проекта. Зачётный прогресс сохранится.'));
    }
    const controller = new AbortController();
    dialog.addEventListener('close', () => controller.abort(), {once: true});
    const criteria = element('ol', '', 'mk-practice-criteria');
    for (const text of [
      'Создайте или используйте три файла текущего проекта. Это index.html, style.css и script.js.',
      'В index.html добавьте заголовок h1, элемент с id="count" и кнопки с id="increment" и id="reset". Подключите оба файла к странице.',
      'В style.css оформите счётчик. Задайте ему цвет #2563eb и размер текста от 24px.',
      'В script.js задайте начальное значение 0. Первая кнопка увеличивает число на 1, вторая сбрасывает его до 0.',
    ]) criteria.append(element('li', text));
    const results = element('div', '', 'mk-practice-results');
    results.setAttribute('aria-live', 'polite');
    const edit = action(previousDialog ? 'Вернуться к занятию' : 'К редактору', () => {
      dialog.close();
      if (!previousDialog?.open) this.edit();
    });
    const verify = action('Проверить текущий проект', async () => {
      if (verify.disabled) return;
      verify.disabled = true;
      results.textContent = 'Запускаем страницу и проверяем кнопки…';
      try {
        const submission = this.files();
        const checks = await checkPractice(submission, controller.signal);
        if (!dialog.open) return;
        const report = element('ul', '', 'mk-learning-access');
        for (const [name, criterion] of Object.entries(practiceChecks)) {
          const passed = checks[name];
          const status = element('strong', passed ? 'Готово. ' : 'Исправьте. ');
          const item = element('li', '', passed ? 'passed' : 'failed');
          item.append(status, document.createTextNode(criterion));
          report.append(item);
        }
        const summary = element('p', preview ? 'Пробная проверка выявила замечания. Исправьте отмеченные пункты.' : 'Практика пока не зачтена. Исправьте замечания и повторите проверку.', 'mk-learning-feedback');
        summary.id = preview ? 'mk-preview-practice-result' : 'mk-practice-result';
        results.replaceChildren(summary, report);
        if (Object.values(checks).every(Boolean)) {
          summary.textContent = 'Проверки пройдены. Сохраняем результат…';
          const body = this.backend.paired
            ? {files: submission.filter(file => ['index.html','style.css','script.js'].includes(file.name)).map(({name,text}) => ({name,text}))}
            : {checks, run:practiceRun};
          if (preview) body.preview = true;
          const response = await this.post('practice', body, controller.signal);
          if (!dialog.open || controller.signal.aborted) return;
          await this.setState(response.state);
          if (dialog.open) {
            summary.textContent = preview ? 'Проект прошёл все шесть проверок. Пробная попытка завершена.' : this.backend.training ? 'Тренировка завершена. Страница прошла все шесть проверок.' : 'Практика зачтена. Все режимы, включая Qwen 1.5B, открыты.';
            verify.hidden = true;
          }
        }
      } catch (error) {
        if (dialog.open) results.textContent = error.message;
      } finally {
        verify.disabled = false;
      }
    }, preview ? 'mk-preview-practice-check' : 'mk-practice-check');
    verify.className = 'mk-primary';
    const buttons = element('div', '', 'mk-learning-buttons');
    buttons.append(edit, verify);
    body.append(element('p', 'Сделайте мини-сайт на HTML, CSS и JavaScript. Редактор проверит результат по пунктам.'), criteria, buttons, results);
  }
}
