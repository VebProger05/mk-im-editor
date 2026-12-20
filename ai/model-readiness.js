export function fileLabel(model) {
  if (model.installed) return 'установлена';
  if (model.download?.status === 'downloading') {
    const percent = Math.floor(100 * model.download.received / model.bytes);
    return 'скачивается · ' + percent + '%';
  }
  if (model.fileState === 'invalid') return 'файл повреждён или скачан частично';
  if (model.fileState === 'unreadable') return 'нет доступа к файлу';
  return 'не установлена';
}

export function modelIssue(status, mode) {
  if (!status) return 'Нет связи с компьютером. Проверьте, что настольный редактор запущен.';
  if (!status.supported) return 'Запустите настольный редактор на этом компьютере с Windows x64 или Linux x64.';
  const model = status.models[mode];
  if (!model) return 'Обновите настольную версию редактора и повторите проверку.';
  if (!model.installed) {
    if (!model.fileState) return 'В папке редактора нет модели. Запустите install-model.bat или обновите настольную версию.';
    if (model.download?.status === 'downloading') return 'Доступ открыт. Модель ' + fileLabel(model) + '. Можно оставить вопрос в поле ввода.';
    if (model.fileState === 'unreadable') return 'Проверьте, доступен ли для чтения файл ai/models/' + model.file + '.';
    return model.fileState === 'invalid'
      ? 'Доступ открыт. Повреждённый файл нужно скачать заново.'
      : 'Доступ открыт. Скачайте файл выбранной модели на этот компьютер один раз.';
  }
  if (status.loaded !== mode && status.memory?.availableMB < model.minimumFreeMB) {
    return 'Мало свободной оперативной памяти. Для запуска нужно ' + model.minimumFreeMB + ' МБ. Закройте лишние программы и повторите проверку.';
  }
  return '';
}
