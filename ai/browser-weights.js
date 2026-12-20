import {sha256} from './vendor/noble/sha2.js';
import {bytesToHex} from './vendor/noble/utils.js';

const folderName = 'mk-im-models-v1';
const cacheName = 'mk-im-verified-models-v1';

function responseError(res) {
  return new Error('Не удалось загрузить модель с Hugging Face (HTTP ' + res.status + '). Повторите запрос, когда соединение восстановится.');
}
async function verify(blob, model, report) {
  if (blob.size !== model.bytes) throw new Error('Файл модели получен не полностью. Повторите запрос для продолжения.');
  const hash = sha256.create();
  const reader = blob.stream().getReader();
  let doneBytes = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      hash.update(value);
      doneBytes += value.length;
      report('verify', doneBytes, model.bytes);
    }
  } finally { reader.releaseLock(); }
  if (bytesToHex(hash.digest()) !== model.sha256) throw new Error('Контрольная сумма модели не совпала. Повторите запрос для чистой загрузки.');
}
const rangeSize = 32 * 1024 * 1024;

async function downloadRange(model, start, report, phase) {
  const end = Math.min(model.bytes, start + rangeSize) - 1;
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) {
      report('retry', start, model.bytes);
      await new Promise(resolve => setTimeout(resolve, 700 * 2 ** (attempt - 1)));
    }
    try {
      const source = new URL(model.url);
      source.searchParams.set('download', 'true');
      source.searchParams.set('mk_range', start + '-' + end);
      const response = await fetch(source, {
        cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer',
        headers:{Range:'bytes=' + start + '-' + end},
      });
      if (!response.ok || !response.body) {
        const error = responseError(response);
        if (response.status >= 400 && response.status < 500 && ![408,429].includes(response.status)) error.permanent = true;
        await response.body?.cancel().catch(() => {});
        throw error;
      }
      let expected = end - start + 1;
      if (response.status === 206) {
        const range = response.headers.get('content-range');
        if (range) {
          const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
          if (!match || Number(match[1]) !== start || Number(match[2]) > end || Number(match[3]) !== model.bytes) {
            await response.body.cancel();
            throw new Error('Источник вернул другой фрагмент модели.');
          }
          expected = Number(match[2]) - start + 1;
        }
      } else if (response.status === 200 && start === 0) {
        expected = model.bytes;
      } else {
        await response.body.cancel();
        throw new Error('Источник не подтвердил продолжение загрузки модели.');
      }
      let received = 0;
      const stream = response.body.pipeThrough(new TransformStream({transform(chunk, controller) {
        received += chunk.length;
        if (received > expected) throw new Error('Источник вернул файл другой длины.');
        report(phase, start + received, model.bytes);
        controller.enqueue(chunk);
      }}));
      const blob = await new Response(stream).blob();
      if (blob.size !== expected || !blob.size) throw new Error('Получен неполный фрагмент модели.');
      return blob;
    } catch (error) {
      if (error.permanent) throw error;
      lastError = error;
    }
  }
  throw new Error('Не удалось загрузить очередной фрагмент модели после четырёх попыток. Проверьте интернет и повторите вопрос.', {cause:lastError});
}

async function downloadWeights(model, offset, report, phase, consume) {
  while (offset < model.bytes) {
    report(phase, offset, model.bytes);
    const part = await downloadRange(model, offset, report, phase);
    await consume(part, offset);
    offset += part.size;
  }
  report(phase, model.bytes, model.bytes);
}

async function cachedFile(model, report, folder) {
  const fileName = model.sha256 + '.gguf';
  const flag = model.sha256 + '.ok';
  const handle = await folder.getFileHandle(fileName, {create:true});
  const existing = await handle.getFile();
  if (existing.size === model.bytes) {
    try {
      const marker = await (await folder.getFileHandle(flag)).getFile();
      if ((await marker.text()) === model.sha256) return existing;
    } catch (error) { if (error.name !== 'NotFoundError') throw error; }
  }
  const estimate = await navigator.storage.estimate().catch(() => ({}));
  if (existing.size < model.bytes && Number.isFinite(estimate.quota) && estimate.quota - (estimate.usage || 0) < model.bytes - existing.size + 8 * 1024 * 1024) {
    throw new DOMException('Мало места для постоянного хранения.', 'QuotaExceededError');
  }
  let stream = await handle.createSyncAccessHandle();
  try {
    let offset = stream.getSize();
    if (offset > model.bytes) { stream.truncate(0); offset = 0; }
    await downloadWeights(model, offset, report, 'download', async (part, position) => {
      const bytes = new Uint8Array(await part.arrayBuffer());
      const written = stream.write(bytes, {at:position});
      if (written !== bytes.length) throw new DOMException('Не хватило места для модели в браузере.', 'QuotaExceededError');
      stream.flush();
    });
  } finally { stream.close(); }
  const blob = await handle.getFile();
  try { await verify(blob, model, report); }
  catch (error) { await folder.removeEntry(fileName); throw error; }
  const marker = await folder.getFileHandle(flag, {create:true});
  stream = await marker.createSyncAccessHandle();
  try { stream.truncate(0); stream.write(new TextEncoder().encode(model.sha256)); stream.flush(); }
  finally { stream.close(); }
  return blob;
}
async function alternateStore(model, report, keep = true) {
  const key = new URL('./__verified__/' + model.sha256, import.meta.url).href;
  let cache;
  try {
    cache = await caches.open(cacheName);
    const saved = await cache.match(key);
    if (saved) {
      const blob = await saved.blob();
      if (blob.size === model.bytes) return blob;
    }
  } catch { /* An ephemeral profile can still run from a temporary Blob. */ }
  const parts = [];
  await downloadWeights(model, 0, report, keep ? 'download' : 'temporary', async part => { parts.push(part); });
  const blob = new Blob(parts);
  await verify(blob, model, report);
  try { if (cache && keep) await cache.put(key, new Response(blob)); } catch { /* Use this session's model. */ }
  return blob;
}
export async function getWeights(model, report) {
  const load = async () => {
    if (globalThis.FileSystemFileHandle?.prototype.createSyncAccessHandle && navigator.storage?.getDirectory) {
      let folder;
      try { folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(folderName, {create:true}); }
      catch { /* Use Cache Storage when this browser restricts OPFS. */ }
      if (folder) {
        try { return await cachedFile(model, report, folder); }
        catch (error) {
          if (error.name === 'QuotaExceededError') {
            // A failed partial download must not occupy the space needed by project files and chats.
            await folder.removeEntry(model.sha256 + '.gguf').catch(() => {});
            await folder.removeEntry(model.sha256 + '.ok').catch(() => {});
            return alternateStore(model, report, false);
          }
          if (!['SecurityError','NotSupportedError','NotAllowedError'].includes(error.name)) throw error;
        }
      }
    }
    return alternateStore(model, report);
  };
  return navigator.locks ? navigator.locks.request('mk-im-weights-' + model.sha256, load) : load();
}
