/* Public-API completion adapter for the original Emmet engine.
   Avoids emmet-monaco-es 5.3.1's private Monaco tokenization dependencies. */
window.MkInstallEmmet=function(monaco,zoneInfo){
 const engine=window.emmetMonaco;if(!engine)throw new Error('Локальный движок Emmet отсутствует.');
 function abbreviation(line,css){
  if(css){const m=line.match(/[a-zA-Z][\w:!#.%+\-/]*$/);return m?{text:m[0],start:m.index}:null;}
  if(line.lastIndexOf('<')>line.lastIndexOf('>'))return null;
  let start=0,square=0,curly=0,quote='';
  for(let i=0;i<line.length;i++){
   const c=line[i];if(quote){if(c===quote&&line[i-1]!=='\\')quote='';continue;}
   if(square&&(c==='"'||c==="'")){quote=c;continue;}
   if(c==='[')square++;else if(c===']')square=Math.max(0,square-1);else if(c==='{')curly++;else if(c==='}')curly=Math.max(0,curly-1);else if(/\s/.test(c)&&!square&&!curly)start=i+1;
  }
  const text=line.slice(start);return text&&/^[\w!#.([@]/.test(text)&&!text.includes('<')?{text,start}:null;
 }
 const disposables=[];
 for(const language of ['html','css'])disposables.push(monaco.languages.registerCompletionItemProvider(language,{
  triggerCharacters:['!','.','#','>','+','*',':','-',')',']','0','1','2','3','4','5','6','7','8','9'],
  provideCompletionItems(model,pos){
   const zone=zoneInfo(model,pos).z;if(zone==='js')return {suggestions:[]};const css=zone==='css'||language==='css';const line=model.getLineContent(pos.lineNumber).slice(0,pos.column-1);const abbr=abbreviation(line,css);if(!abbr)return {suggestions:[]};
   try{
    const insertText=engine.expandAbbreviation(abbr.text,{type:css?'stylesheet':'markup',syntax:css?'css':'html',options:{'output.indent':' '.repeat(model.getOptions().tabSize),'output.field':(index,placeholder)=>'${'+index+(placeholder?':'+placeholder:'')+'}'}});
    if(!insertText||insertText===abbr.text)return {suggestions:[]};
    return {suggestions:[{label:abbr.text,detail:'Emmet · '+(css?'CSS':'HTML'),kind:monaco.languages.CompletionItemKind.Snippet,sortText:'0-emmet',filterText:abbr.text,insertText,insertTextRules:monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,range:{startLineNumber:pos.lineNumber,endLineNumber:pos.lineNumber,startColumn:abbr.start+1,endColumn:pos.column},documentation:{value:'```'+(css?'css':'html')+'\n'+insertText.replace(/\$\{\d+(?::([^}]*))?\}/g,'$1')+'\n```'}}]};
   }catch{return {suggestions:[]};}
  }
 }));
 return ()=>disposables.forEach(d=>d.dispose());
};
