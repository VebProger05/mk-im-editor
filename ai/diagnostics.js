(function(root){
function scan(files,markers=[],logs=[]){
 const out=[],names=new Set(files.map(f=>f.name));const add=(file,line,message,level='warning')=>out.push({file,line,message,level});
 for(const f of files){const text=f.text.slice(0,60000),line=i=>text.slice(0,i).split('\n').length;
  if(f.language==='html'){
   const html=text.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,m=>m.replace(/[^\n]/g,' '));
   for(const m of html.matchAll(/<img\b[^>]*>/gi))if(!/\balt\s*=/i.test(m[0]))add(f.name,line(m.index),'У изображения нет alt. Добавьте описание; для декоративного изображения — alt="".');
   const ids=new Set();for(const m of html.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gi)){if(ids.has(m[2]))add(f.name,line(m.index),'Повторяющийся id="'+m[2]+'". В документе id должен быть уникальным.');ids.add(m[2]);}
   if(/<html\b/i.test(html)&&!/<html\b[^>]*\blang\s*=/i.test(html))add(f.name,1,'У html не задан язык lang. Для русской страницы используйте lang="ru".');
   if(/<head\b/i.test(html)&&!/<meta\b[^>]*\bname\s*=\s*["']viewport["']/i.test(html))add(f.name,1,'Нет meta viewport: мобильный браузер может показать уменьшенную десктопную страницу.');
   if(/<head\b/i.test(html)&&!/<title\b/i.test(html))add(f.name,1,'Не найден title — заголовок вкладки и страницы в поисковой выдаче.');
   for(const m of text.matchAll(/<(?:script|link)\b[^>]*(?:src|href)\s*=\s*(["'])([^"']+)\1/gi)){
    const path=m[2].split(/[?#]/)[0];if(!path||/^(?:[a-z]+:|\/\/|\/|#|ai\/vendor\/)/i.test(path))continue;
    const parts=f.name.split('/').slice(0,-1);for(const x of path.split('/')){if(x==='..')parts.pop();else if(x!=='.')parts.push(x);}
    if(!names.has(parts.join('/')))add(f.name,line(m.index),'Файл «'+path+'» не найден в переданном контексте. Проверьте путь или выберите «Несколько файлов».','hint');
   }
  }
  if(f.language==='javascript'&&!f.partial&&root.acorn){
   try{const ast=root.acorn.parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});let count=0;const walk=n=>{if(!n||typeof n!=='object'||++count>20000)return;if(['IfStatement','WhileStatement'].includes(n.type)&&n.test?.type==='AssignmentExpression')add(f.name,n.loc.start.line,'Присваивание в условии. Если вы сравниваете значения, используйте ===.');if(n.type==='CallExpression'&&n.callee?.name==='eval')add(f.name,n.loc.start.line,'eval выполняет строку как код. Не передавайте непроверенные данные.');for(const [k,v] of Object.entries(n)){if(k==='loc')continue;if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);}};walk(ast);}
   catch(e){add(f.name,e.loc?.line||1,'Синтаксис JavaScript: '+e.message,'error');}
  }
  if(f.language==='css')for(const m of text.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/\b(?:width|height|margin|padding|top|left|gap|font-size)\s*:\s*(-?\d+(?:\.\d+)?)\s*[;}]/gi))if(Number(m[1])!==0)add(f.name,line(m.index),'У ненулевой длины не указана единица: например, 16px или 1rem.');
 }
 for(const m of markers)if(files.some(f=>f.name===m.file))add(m.file,m.line,'Monaco: '+m.message);
 for(const m of logs)add('Консоль',0,m,'error');
 const seen=new Set();return out.filter(x=>{const k=x.file+':'+x.line+':'+x.message;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,60);
}
root.MkDiagnostics={scan};
})(typeof self!=='undefined'?self:globalThis);
