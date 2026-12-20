/* LRU article chunks; global index stays in the worker. */
class KnowledgeLoader {
 constructor(){this.cache=new Map();}
 async get(chunk,signal){
  if(!/^chunks\/\d{4}\.json$/.test(chunk))throw new Error('Недопустимый раздел базы');
  if(this.cache.has(chunk)){const d=this.cache.get(chunk);this.cache.delete(chunk);this.cache.set(chunk,d);return d;}
  const r=await fetch('knowledge/'+chunk,{signal});if(!r.ok)throw new Error('Раздел справочника не найден: '+chunk);
  const d=await r.json();this.cache.set(chunk,d);while(this.cache.size>4)this.cache.delete(this.cache.keys().next().value);return d;
 }
 async articles(hits,signal){const result=[];for(const hit of hits){const batch=await this.get(hit.chunk,signal);const d=batch.find(x=>x.id===hit.id);if(!d)throw new Error('Индекс не соответствует базе знаний. Проверьте целостность сборки.');result.push({...d,confidence:hit.confidence,rank:hit.rank});}return result;}
 clear(){this.cache.clear();}
}
self.KnowledgeLoader=KnowledgeLoader;
