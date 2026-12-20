export class History {
 constructor(){this.db=null;this.fallback=new Map();this.warning='';}
 async open(){try{this.db=await new Promise((resolve,reject)=>{const r=indexedDB.open(MkPlatform.storageKey('mk-im-ai'),1);r.onupgradeneeded=()=>r.result.createObjectStore('chats',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(new Error('Хранилище занято другой вкладкой.'));});this.db.onversionchange=()=>{this.db.close();this.db=null;};}catch(e){this.warning='История недоступна: '+e.message+'. Чат сохранится только до закрытия страницы. Используйте экспорт.';}}
 async operation(mode,fn){return new Promise((resolve,reject)=>{let value;const tx=this.db.transaction('chats',mode);const req=fn(tx.objectStore('chats'));if(req)req.onsuccess=()=>{value=req.result;};tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Запись отменена'));});}
 async list() {
  const saved = this.db ? await this.operation('readonly', store=>store.getAll()) : [];
  const chats = new Map((saved || []).map(chat => [chat.id,chat]));
  for (const [id, chat] of this.fallback) chats.set(id, chat);
  return [...chats.values()];
 }
 async put(chat) {
  this.fallback.set(chat.id, structuredClone(chat));
  if (this.db) {
   await this.operation('readwrite', store=>store.put(chat));
   this.fallback.delete(chat.id);
  }
 }
 async delete(id){if(this.db)await this.operation('readwrite',s=>s.delete(id));this.fallback.delete(id);}
 async clear(){if(this.db)await this.operation('readwrite',s=>s.clear());this.fallback.clear();}
}
