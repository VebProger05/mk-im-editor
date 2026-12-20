import {trainingRequest, trainingState, isTrainingKey} from './training.js';

const address = 'http://127.0.0.1:8765';
const abortError = () => new DOMException('Операция отменена.', 'AbortError');
const offline = () => new Error('Соединение с компьютером закрыто. Для Qwen подключите компьютер снова.');

export class PagesBackend {
  constructor(onChange, onOpenCatalog) {
    this.onChange = onChange;
    this.onOpenCatalog = onOpenCatalog;
    this.port = this.popup = this.attempt = null;
    this.pending = new Map();
    this.sequence = 0;
    window.addEventListener('pagehide', () => this.disconnect(false));
    window.addEventListener('pageshow', event => { if (event.persisted) onChange(); });
    window.addEventListener('storage', event => {
      if (!this.port && isTrainingKey(event.key)) onChange();
    });
  }

  get training() { return !this.port; }
  get paired() { return Boolean(this.port); }

  connect() {
    if (this.port) { this.popup.focus(); return Promise.resolve(); }
    if (this.attempt) { this.popup?.focus(); return this.attempt.promise; }
    const key = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const popup = window.open(address + '/connect.html#' + key, '_blank', 'popup,width=520,height=630');
    if (!popup) return Promise.reject(new Error('Разрешите всплывающее окно для этого сайта и нажмите кнопку ещё раз.'));
    this.popup = popup;
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    const cleanup = () => {
      clearInterval(poll);
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      this.attempt = null;
    };
    const cancel = message => {
      cleanup();
      popup.close();
      this.popup = null;
      reject(new Error(message));
    };
    const receive = event => {
      if (event.source !== popup || event.origin !== address || event.data?.key !== key) return;
      if (event.data.kind === 'mk-declined') return cancel('Подключение отменено. Тренировка доступна.');
      if (event.data.kind !== 'mk-connected' || !event.ports[0]) return;
      cleanup();
      this.port = event.ports[0];
      this.port.onmessage = event => this.receive(event.data);
      this.port.onmessageerror = () => this.disconnect();
      this.watch = setInterval(() => { if (popup.closed) this.disconnect(); }, 750);
      resolve();
    };
    const poll = setInterval(() => {
      if (popup.closed) return cancel('Окно подключения закрыто. Тренировка доступна.');
      try { popup.postMessage({kind:'mk-connect', key, stageCatalog:true}, address); } catch {}
    }, 400);
    const timeout = setTimeout(() => cancel('Нет подтверждения с компьютера. Запустите обновлённый start.bat или start.sh на этом устройстве.'), 90000);
    window.addEventListener('message', receive);
    this.attempt = {promise, cancel};
    return promise;
  }

  installationURL(mode) {
    return this.paired ? address + '/models.html?mode=' + encodeURIComponent(mode) : '';
  }

  teacher() {
    if (!this.port) throw offline();
    this.popup.focus();
    this.port.postMessage({kind:'teacher'});
  }

  disconnect(notify = true) {
    if (this.attempt) this.attempt.cancel('Подключение отменено.');
    if (!this.port) return;
    this.port.postMessage({kind:'disconnect'});
    this.port.close();
    this.port = this.popup = null;
    clearInterval(this.watch);
    for (const task of this.pending.values()) task.fail(offline());
    if (notify) this.onChange();
  }

  async receive(data) {
    if (data?.kind === 'open-stage-catalog') {
      const channel = this.port;
      if (!channel) return;
      let opened = false;
      try { opened = await this.onOpenCatalog(); } catch { /* The companion reports a failed opening. */ }
      if (this.port === channel) channel.postMessage({kind:'catalog-result', revision:data.revision, opened});
      return;
    }
    if (data?.kind === 'closed') return this.disconnect();
    if (data?.kind === 'access-changed') return this.onChange(data.change);
    const task = this.pending.get(data?.id);
    if (!task) return;
    if (data.kind === 'stream') {
      const stream = new ReadableStream({
        start(controller) { task.stream = controller; },
        cancel: () => task.abort(),
      });
      task.resolve(new Response(stream, {headers:{'X-Mk-Im-Answer-Limit':String(data.limit || '')}}));
    } else if (data.kind === 'chunk') {
      task.stream?.enqueue(data.value);
    } else if (data.kind === 'end') {
      task.stream?.close();
      task.clean();
    } else if (data.kind === 'json') {
      task.resolve(Response.json(data.value));
      task.clean();
    } else if (data.kind === 'error') {
      const error = new Error(data.message);
      error.code = data.code;
      task.fail(error);
    }
  }

  async request(path, body, signal) {
    if (signal?.aborted) throw abortError();
    if (!this.port) {
      if (path === '/api/learning') return Response.json(trainingState());
      if (path === '/api/unload') return Response.json({ok:true});
      return Response.json(trainingRequest(path, body || {}));
    }
    const channel = this.port;
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const clean = () => {
        this.pending.delete(id);
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      };
      const fail = error => {
        if (task.stream) { try { task.stream.error(error); } catch {} }
        reject(error);
        clean();
      };
      const abort = () => { channel.postMessage({kind:'abort', id}); fail(abortError()); };
      const task = {resolve, clean, fail, abort, stream:null};
      const timer = setTimeout(() => {
        channel.postMessage({kind:'abort', id});
        fail(new Error('Компьютер долго не отвечает. Проверьте окно подключения и повторите запрос.'));
      }, path === '/api/generate' ? 600000 : 30000);
      this.pending.set(id, task);
      signal?.addEventListener('abort', abort, {once:true});
      channel.postMessage({kind:'request', id, path, body});
    });
  }

  async read(path, signal) { return (await this.request(path, null, signal)).json(); }
  inspect() { return this.read('/api/status'); }
  unload() { return this.request('/api/unload', {}); }
}
