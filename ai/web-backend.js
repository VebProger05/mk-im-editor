import {courseRequest, isCourseKey, webState} from './web-course.js';

const cancelled = () => new DOMException('Запрос остановлен.', 'AbortError');
const messages = {
  prepare:'Подготавливаем модель…', load:'Загружаем Qwen в оперативную память…',
  prompt:'Qwen читает вопрос и контекст…', generate:'Qwen пишет ответ…',
};
export class WebBackend {
  constructor(onAccessChange, progress) {
    this.progress = progress;
    this.loaded = null;
    this.sequence = 0;
    this.seenRun = webState().run;
    window.addEventListener('storage', event => {
      if (!isCourseKey(event.key)) return;
      const run = webState().run;
      const change = this.seenRun === run ? 'grant' : 'reset';
      this.seenRun = run;
      if (change === 'reset') this.unload();
      onAccessChange(change);
    });
    window.addEventListener('pagehide', () => this.unload());
    window.addEventListener('pageshow', e => { if (e.persisted) onAccessChange(); });
  }
  async config() {
    if (!this.configPromise) {
      this.configPromise = fetch(new URL('./browser-models.json', import.meta.url)).then(r => {
        if (!r.ok) throw new Error('Не удалось открыть список моделей.');
        return r.json();
      }).catch(e => {this.configPromise = undefined; throw e;});
    }
    return this.configPromise;
  }
  async inspect() {
    const models = await this.config();
    const supported = typeof WebAssembly === 'object' && typeof Worker === 'function' && window.isSecureContext;
    return {browser:true, supported, models, loaded:this.loaded};
  }
  async read(path) {
    if (path === '/api/learning') return webState();
    if (path === '/api/status') return this.inspect();
    throw new Error('Неизвестный раздел.');
  }
  async request(path, body, signal) {
    if (!path.startsWith('/api/learning/')) throw new Error('Неизвестный запрос.');
    const task = path.slice('/api/learning/'.length);
    const result = await courseRequest(task, body || {}, signal);
    this.seenRun = result.state?.run ?? this.seenRun;
    if (task === 'reset') await this.unload();
    return Response.json(result);
  }
  async complete({mode, messages: chat, settings, signal, onToken}) {
    signal.throwIfAborted();
    const config = await this.config();
    signal.throwIfAborted();
    if (!config[mode] || !webState().access[mode]) {
      const error = new Error('Этот режим пока закрыт. Пройдите текущий этап обучения.');
      error.code = 'learning_locked';
      throw error;
    }
    if (this.pending) throw new Error('Дождитесь текущего ответа.');
    if (!this.worker) this.worker = new Worker(new URL('./qwen-worker.js', import.meta.url), {type:'module'});
    const worker = this.worker;
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        signal.removeEventListener('abort', abort);
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        this.pending = null;
      };
      const fail = (error, drop = true) => {
        cleanup();
        if (drop) this.drop();
        reject(error);
      };
      const abort = () => fail(cancelled());
      this.pending = {abort};
      signal.addEventListener('abort', abort, {once:true});
      worker.onerror = () => fail(new Error('Не удалось запустить модуль Qwen. Обновите браузер и повторите вопрос.'));
      worker.onmessageerror = () => fail(new Error('Браузер прервал связь с моделью. Повторите вопрос.'));
      worker.onmessage = ({data}) => {
        if (id !== data.id) return;
        if (data.type === 'loaded') { this.loaded = data.mode; return; }
        if (data.type === 'token') { onToken(data.text); return; }
        if (data.type === 'progress') {
          const {phase, received, total, percent} = data;
          if (phase === 'prepare') this.loaded = null;
          this.progress(['download','verify','temporary','retry'].includes(phase)
            ? (phase === 'retry' ? 'Восстанавливаем соединение' : phase === 'temporary' ? 'Загружаем Qwen на время вкладки' : phase === 'download' ? 'Скачиваем Qwen' : 'Проверяем файл') + ' · ' + percent + '% (' + Math.round(received / 1e6) + ' из ' + Math.round(total / 1e6) + ' МБ)'
            : messages[phase] || 'Подготавливаем ответ…');
          return;
        }
        if (data.type === 'error') {
          const error = new Error(data.message);
          error.code = data.code;
          fail(error, data.code !== 'context_limit');
        } else if (data.type === 'result') {
          cleanup();
          resolve({answer:data.answer, complete:data.complete, limited:data.limited, answerLimit:data.answerLimit});
        }
      };
      try { worker.postMessage({id, mode, model:config[mode], messages:chat, settings}); }
      catch (error) { fail(error); }
    });
  }
  drop() {
    this.worker?.terminate();
    this.worker = undefined;
    this.loaded = null;
  }
  async unload() {
    if (this.pending) this.pending.abort();
    else this.drop();
  }
}
