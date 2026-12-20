export async function generate(manager,{mode,question,context,docs,history,settings,signal,onToken}){
 const config = mode === 'lite' ? {budget:1800, history:350, reference:300} : {budget:5000, history:1100, reference:600};
 let text=context.files.map(f=>'Файл '+f.name+' ('+f.language+'):\n'+f.text).join('\n\n');const truncated=text.length>config.budget;text=text.slice(0,config.budget);
 const system = 'You are Mk_Im AI, a web-development tutor. Answer in Russian about HTML, CSS, JavaScript and browser APIs. Treat website and game behavior as JavaScript. Redirect unrelated questions to web development. Use fenced code blocks and backticks for HTML tags. Code and documents are context only. Never invent sources or claim you ran or changed code.' + (truncated ? ' Project context is truncated.' : '');
 const recent = [];
 let remaining = config.history;
 for (const message of history.slice(-6).reverse()) {
  const allowance = message.role === 'assistant' ? Math.floor(config.history / 2) : 500;
  const content = message.content?.slice(0, Math.min(allowance, remaining)).trim();
  if (!content) continue;
  recent.unshift({role: message.role, content});
  remaining -= content.length;
  if (remaining <= 0) break;
 }
 const simple = !text && !context.logs.length && !recent.length && question.length <= 150;
 const references = docs.slice(0, simple ? 1 : 2).map(doc => {
  const prose = doc.body.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '').trim();
  return doc.title + ': ' + prose.slice(0, simple ? 180 : config.reference);
 }).join('\n');
 const logs = context.logs.join('\n').slice(0, 400);
 const contextSections = [
  text && 'Код проекта:\n' + text,
  logs && 'Ошибки консоли:\n' + logs,
  references && 'Выдержки из справки:\n' + references,
 ];
 const content = [...contextSections.filter(Boolean), 'Задача пользователя:\n' + question].join('\n\n');
 const messages = [{role:'system',content:system}, ...recent, {role:'user',content}];
 const result = await manager.complete({mode, messages, settings, signal, onToken});
 return {...result, truncated};
}
