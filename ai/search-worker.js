importScripts('vendor/minisearch/dist/umd/index.js','search-core.js','knowledge-loader.js','vendor/acorn/dist/acorn.js','diagnostics.js');
let engine=null,loading=null;const loader=new KnowledgeLoader(),controllers=new Map();
async function ready(){if(engine)return engine;if(!loading)loading=(async()=>{const r=await fetch('knowledge/search-index.json');if(!r.ok)throw new Error('Поисковый индекс недоступен. Проверьте распаковку архива.');return engine=MiniSearch.loadJSON(await r.text(),MkSearch.options());})().catch(e=>{loading=null;throw e;});return loading;}
self.onmessage=async({data:d})=>{
 if(d.type==='cancel'){controllers.get(d.id)?.abort();return;}
 if(d.type==='release'){loader.clear();engine=null;loading=null;return;}
 const c=new AbortController();controllers.set(d.id,c);
 try{
  const ms = await ready();
  if (c.signal.aborted) return;
  const scope = d.scope ?? 'web';
  let docs = [];
  if (d.type === 'search') {
   docs = await loader.articles(MkSearch.search(ms, d.query, 6, scope), c.signal);
  }
  if (d.type === 'article') {
   const hit = ms.getStoredFields(d.articleId);
   if (!hit || !MkSearch.matchesScope(hit, scope)) throw new Error('Материал недоступен на текущем этапе.');
   docs = await loader.articles([{...hit, id: d.articleId}], c.signal);
  }
  if(!c.signal.aborted)postMessage({id:d.id,ok:true,docs,diagnostics:d.context?MkDiagnostics.scan(d.context.files,d.context.markers,d.context.logs):[]});
 }catch(e){if(e.name!=='AbortError')postMessage({id:d.id,ok:false,error:e.message||'Не удалось загрузить справочник. Возможно, недостаточно памяти.'});}
 finally{controllers.delete(d.id);}
};
