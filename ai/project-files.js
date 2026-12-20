/* Relative URLs in student files resolve from the entry document, independent of the editor's own URL. */
(() => {
  function resolvePath(value, current) {
    if (typeof value !== 'string') return null;
    value = value.trim();
    if (!value || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(value)) return null;
    try {
      const base = new URL(current.split('/').map(encodeURIComponent).join('/'), 'https://project.invalid/');
      return decodeURIComponent(new URL(value, base).pathname.slice(1));
    } catch { return null; }
  }

  async function readArchive(file, Zip, assets) {
    if (file.size > 32 * 1024 * 1024) throw new Error('Архив превышает 32 МБ.');
    const archive = await Zip.loadAsync(file);
    const bundled = new Set(Object.values(assets).flat());
    const entries = Object.values(archive.files).filter(entry => !entry.dir && !bundled.has(entry.name));
    if (!entries.length || entries.length > 300) throw new Error('В архиве должно быть от 1 до 300 файлов проекта.');
    const result = [];
    let bytes = 0;
    for (const entry of entries) {
      const n = entry.name;
      if ((entry.unsafeOriginalName && entry.unsafeOriginalName !== n) || n.split('/').some(part =>
        !part || part === '.' || part === '..') || /[\\:*?"<>|\u0000-\u001f]/.test(n)) throw new Error('Недопустимый путь в архиве.');
      const limit = 12 * 1024 * 1024;
      if (bytes + (entry._data?.uncompressedSize || 0) > limit) throw new Error('Общий размер текстовых файлов превышает 12 МБ.');
      const data = await entry.async('uint8array');
      bytes += data.length;
      if (bytes > limit) throw new Error('Общий размер текстовых файлов превышает 12 МБ.');
      let t;
      try {
        if (data.includes(0)) throw new Error();
        t = new TextDecoder('utf-8', {fatal:true}).decode(data);
      } catch { throw new Error('Редактор открывает текстовые файлы UTF-8. Не удалось прочитать «' + n + '».'); }
      result.push({n, t});
    }
    return result;
  }
  window.MkProjectFiles = Object.freeze({resolvePath, readArchive});
})();
