import {Wllama} from './vendor/wllama/index.js';
import {getWeights} from './browser-weights.js';

let engine, activeModel, activeThreads;
const wasm = {};
for (const name of ['single-thread', 'multi-thread']) {
  wasm[name + '/wllama.wasm'] = new URL('./vendor/wllama/' + name + '/wllama.wasm', import.meta.url).href;
}
function chatPrompt(messages) {
  const clean = text => String(text).replace(/<\|im_(start|end)\|>/g, '[$1]');
  return messages.map(m => '<|im_start|>' + m.role + '\n' + clean(m.content) + '<|im_end|>\n').join('') + '<|im_start|>assistant\n';
}
self.onmessage = async ({data}) => {
  const {id, model, mode, messages, settings} = data;
  const emit = (type, value) => self.postMessage({id, type, ...value});
  let lastPhase, lastPercent = -1;
  const report = (phase, received=0, total=0) => {
    const percent = total ? Math.floor(100 * received / total) : -1;
    if (phase !== lastPhase || percent !== lastPercent) {
      emit('progress', {phase, percent, received, total});
      lastPhase = phase;
      lastPercent = percent;
    }
  };
  try {
    const threads = self.crossOriginIsolated ? Math.min(8, Math.max(1, settings.threads || 1)) : 1;
    if (activeModel !== mode || activeThreads !== threads) {
      if (engine) await engine.exit();
      engine = undefined;
      activeModel = undefined;
      report('prepare');
      const weights = await getWeights(model, report);
      report('load');
      engine = new Wllama(wasm, {suppressNativeLog:true});
      await engine.loadModel([weights], {n_ctx:model.context, n_batch:128, n_threads:threads});
      activeModel = mode;
      activeThreads = threads;
      emit('loaded', {mode});
    }
    report('prompt');
    const prompt = chatPrompt(messages);
    const used = (await engine.tokenize(prompt, true)).length;
    const answerLimit = Math.min(settings.maxTokens || 512, model.context - used - 8);
    if (answerLimit < 16) {
      emit('error', {code:'context_limit', message:'Сократите вопрос или выберите меньше файлов проекта.'});
      return;
    }
    let count = 0;
    const answer = await engine.createCompletion(prompt, {nPredict:answerLimit, useCache:true,
      sampling:{temp:settings.temperature ?? 0.2, top_k:40, top_p:0.9, penalty_repeat:1.05},
      onNewToken(_token, _bytes, text) {
        count++;
        if (count === 1) report('generate');
        emit('token', {text});
      }});
    if (!answer.trim()) throw new Error('Модель вернула пустой ответ. Попробуйте сформулировать вопрос иначе.');
    emit('result', {answer, answerLimit, limited:count >= answerLimit, complete:true});
  } catch (error) {
    const raw = String(error?.message || error);
    const message = /memory|allocation|bounds|Array buffer|alloc/i.test(raw)
      ? 'Браузеру не хватило оперативной памяти. Закройте лишние вкладки или выберите Qwen 0.5B.'
      : /fetch|network|failed to load/i.test(raw)
      ? 'Не удалось загрузить модель по сети. Проверьте интернет и доступ к Hugging Face, затем повторите вопрос.'
      : /[а-яё]/i.test(raw) ? raw : 'Не удалось запустить Qwen в этом браузере. Попробуйте обновлённый браузер на компьютере. ' + raw.slice(0,140);
    emit('error', {message});
  }
};
