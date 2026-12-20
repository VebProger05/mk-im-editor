/* Isolated editor adapter. Only a confirmed diff dialog invokes apply(). */
(() => {
 const api={
  ready:()=>typeof editor!=='undefined'&&!!editor,
  editor:()=>editor,
  monaco:()=>window.monaco,
  snapshot(){
   if(!api.ready()||!editor.getModel())return null;
   const m=editor.getModel(),r=editor.getSelection();
   return {name:P.active,uri:m.uri.toString(),version:m.getVersionId(),language:m.getLanguageId(),text:m.getValue(),selected:m.getValueInRange(r),start:m.getOffsetAt(r.getStartPosition()),end:m.getOffsetAt(r.getEndPosition())};
  },
  files:()=>api.ready()?P.files.map(f=>({name:f.name,language:f.model.getLanguageId(),text:f.model.getValue()})):[],
  markers:()=>api.ready()?monaco.editor.getModelMarkers({}).filter(x=>x.severity>=4).map(x=>({file:P.files.find(f=>f.model.uri.toString()===x.resource.toString())?.name||'',line:x.startLineNumber,message:x.message})).slice(0,40):[],
  logs:()=>[...document.querySelectorAll('#log .l-error,#log .l-warn')].slice(-20).map(e=>e.textContent.slice(0,1000)),
  validName:n=>!!n&&n.length<=120&&!/[\\:*?"<>|\x00-\x1f]/.test(n)&&!n.includes('..')&&!n.startsWith('/')&&!find(n),
  apply(snapshot,text,newName=null){
   if(!api.ready())throw new Error('Редактор ещё не готов.');
   if(newName!==null){if(!api.validName(newName))throw new Error('Недопустимое имя или файл уже существует.');addFile(newName,text);activate(newName);run();return;}
   const f=find(snapshot.name);
   if(!f||f.model.uri.toString()!==snapshot.uri||f.model.getVersionId()!==snapshot.version||f.model.getValue()!==snapshot.text)throw new Error('Файл изменился после открытия сравнения. Закройте окно и сформируйте изменения заново.');
   activate(snapshot.name);const was=RENAME;RENAME=false;
   try{editor.pushUndoStop();editor.executeEdits('mk-im-ai',[{range:f.model.getFullModelRange(),text}]);editor.pushUndoStop();}finally{RENAME=was;}
   persist();run();
  },
  download:(name,text,type='text/plain')=>saveBlob(name,new Blob([text],{type}))
 };
 Object.defineProperty(window,'MkEditor',{value:Object.freeze(api)});
})();
