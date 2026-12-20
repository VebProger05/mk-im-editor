const javascriptTerms = [
  /\b(?:javascript|typescript|js|dom|node\.js|fetch|localstorage|sessionstorage|indexeddb|addeventlistener|queryselector(?:all)?|innerhtml|textcontent|console\.\w+|promise|async|await)\b/i,
  /\b(?:let|const|var)\s+[$\w]+\s*=|\b(?:map|filter|reduce|setTimeout|setInterval|parseInt)\s*\(|=>/i,
  /\b(?:math|document|window|object|array)\.\w+/i,
  /<\s*\/?\s*script\b|\bon(?:click|submit|change|input|load)\s*=/i,
  /джаваскрипт|жаваскрипт|яваскрипт|джс|\barray\b|массив|промис|замыкан|переменн|цикл(?:ы|ов|ом|ами)?(?!\p{L})|рандом|случайн.{0,16}числ|угада(?:й|ть|н).{0,14}числ|обработчик\w*\s+событ|счетчик\w*\s+(?:клик|нажати|попыт)/iu,
  /(?:увелич|измен|обнов|добавля|вычисл|посчит|посчитай|генерир|менял|срабатывал|появлял).{0,45}(?:по клику|по нажатию|при нажатии)|(?:по клику|по нажатию|при нажатии).{0,45}(?:увелич|измен|обнов|вычисл|считал|менял|обработ)/iu,
];

const cssTerms = [
  /\b(?:css\d?|flexbox|grid|padding|margin|background(?:-color)?|box-sizing|font-size|font-family|justify-content|align-items|z-index|box-shadow|border-radius)\b|@(?:media|keyframes|container)\b|:hover\b/i,
  /<\s*\/?\s*style\b|\bstyle\s*=|\bdisplay\s*:/i,
  /(?:с[сc][сs]|цсс)(?!\p{L})|стилизац|селектор|специфичност|каскад\w*\s+стил|отступ|анимаци|скруглен|адаптив(?:ност|н\w+\s+верстк)|центрир|выровн.{0,35}цент|цвет\w*\s+(?:текст|фон|кнопк)|(?:смен|помен|зад|измен|установ).{0,25}(?:цвет|шрифт|фон)(?!\p{L})|размер\w*\s+шрифт/iu,
];

export const scopeMessages = {
  html: 'Сейчас открыт справочник по HTML. Пройдите тест по HTML, чтобы открыть CSS. JavaScript появится на третьем этапе.',
  'html-css': 'Сейчас открыта справка по HTML и CSS. Пройдите тест этого этапа, чтобы открыть справочник по JavaScript.',
};

export function blockedTopic(question, scope) {
  if (scope === 'web') return false;
  const normalized = question.normalize('NFKC').toLowerCase().replace(/ё/g, 'е')
    .replace(/(?:без\s+(?:использования\s+)?|without\s+(?:using\s+)?)(?:css|javascript|js|скриптов|стилей)(?!\p{L})(?:\s*(?:,|\/|и|или|and|or)\s*(?:css|javascript|js|скриптов|стилей)(?!\p{L}))*/giu, '');
  return javascriptTerms.some(pattern => pattern.test(normalized))
    || (scope === 'html' && cssTerms.some(pattern => pattern.test(normalized)));
}

function restrictHtml(text, scope) {
  const withoutScripts = text
    .replace(/<script\b[^>]*>[\s\S]*?(?:<\/script\s*>|$)/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, '');
  if (scope !== 'html') return withoutScripts;
  return withoutScripts
    .replace(/<style\b[^>]*>[\s\S]*?(?:<\/style\s*>|$)/gi, '')
    .replace(/<link\b[^>]*\brel\s*=\s*(?:"[^"]*stylesheet[^"]*"|'[^']*stylesheet[^']*'|stylesheet)[^>]*>/gi, '')
    .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

export function restrictContext(context, scope) {
  if (scope === 'web') return context;
  const files = context.files
    .filter(file => file.language === 'html' || (scope === 'html-css' && file.language === 'css'))
    .map(file => file.language === 'html' ? {...file, text: restrictHtml(file.text, scope)} : file);
  return {...context, files, logs: [], markers: []};
}

export function restrictArticle(body, scope) {
  if (scope === 'web') return body;
  return body.replace(/^([ \t]*)(\x60{3,}|~{3,})([^\n]*)\n([\s\S]*?)^[ \t]*\2[ \t]*(?:\n|$)/gm, (block, indent, fence, info, text) => {
    const language = info.trim().toLowerCase().split(/[\s{]/)[0];
    if (/^(?:html|xml|xhtml)(?:-nolint)?$/.test(language)) {
      return indent + fence + 'html\n' + restrictHtml(text, scope) + indent + fence + '\n';
    }
    if (scope === 'html-css' && /^(?:css)(?:-nolint)?$/.test(language)) return block;
    return '';
  });
}
