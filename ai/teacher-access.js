const resetPrompt = 'Вернуть студента на этап 1? Результаты зачётных тестов и практики будут сброшены. Доступ ко всем этапам и моделям придётся открыть заново. Файлы проекта и история чатов сохранятся.';

export function bindTeacherActions(form, {field, target, feedback, request, changed}) {
  const buttons = [...form.querySelectorAll('button[type="submit"]')];
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (buttons.some(button => button.disabled)) return;
    const reset = event.submitter?.value === 'reset';
    if (reset && !window.confirm(resetPrompt)) {
      field.value = '';
      feedback.textContent = 'Сброс отменён.';
      field.focus();
      return;
    }
    const selected = target.value;
    const code = field.value.trim();
    const label = target.selectedOptions[0].textContent;
    buttons.forEach(button => { button.disabled = true; });
    field.value = '';
    feedback.textContent = 'Проверяем код…';
    try {
      const result = await request(reset ? 'reset' : 'teacher', reset ? {code} : {code, target:selected});
      await changed(result.state, reset ? 'reset' : 'grant');
      feedback.textContent = reset ? 'Открыт этап 1. Доступен только справочник по HTML. Тесты можно проходить заново.'
        : selected === 'all' ? 'Все режимы открыты. В разделе «Обучение» доступны три теста и практика.'
        : 'Открыт доступ к режиму «' + label + '».';
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  });
}
