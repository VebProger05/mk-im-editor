const webIntent = [
  /\b(?:html5?|css3?|javascript|js|typescript|dom|fetch|api|json|react|vue|bootstrap|tailwind|browser|web\s?(?:site|page|app))\b/i,
  /\b[\w-]+\.(?:html?|css|m?js|tsx?)\b|<\/?[a-z][a-z\d-]*(?=[\s/>])|\b(?:let|const|var)\s+[\w$]+\s*=/i,
  /веб[- ]?(?:разработ|страниц|технолог|сайт|приложен)|браузер|фронтенд|верстк|сайт|интерфейс|виджет|кнопк|скрипт|разметк/iu,
  /(?:напиши|покажи|сгенерируй|измени|добавь|исправь|разбери).{0,24}код(?!\p{L})|\b(?:write|show|fix|generate)\b.{0,24}\b(?:code|widget|script)\b/iu,
];

const unrelatedRequests = [
  /(?:какая|какую|скажи|узнай|покажи|сообщи).{0,55}(?:погод[ауе]|прогноз погоды)|погод[ауе].{0,55}(?:сегодня|завтра|сейчас|на выходных|на неделю|в моем городе)|^(?:погода|прогноз погоды)(?=\s|[?.!]|$)/iu,
  /\b(?:what(?:'s| is) the weather|weather (?:forecast|today|tomorrow)|how cold is it|what time is it)\b|^weather[?.!]*$/i,
  /(?:какая|какой|сколько).{0,30}(?:температура|градусов).{0,24}(?:на улице|за окном)|который час|сколько (?:сейчас )?времени(?: сейчас)?[?.!]*$|какое сегодня число|какой сегодня день недели/iu,
  /как (?:приготовить|испечь|сварить|пожарить)|(?:дай|напиши|подскажи).{0,16}рецепт|^рецепт(?=\s|[?.!]|$)|\bhow (?:do (?:i|you)|to) (?:cook|bake)\b/iu,
  /(?:кто|какая команда).{0,22}(?:выиграл|победил).{0,40}(?:матч|кубок|турнир|чемпионат|футбол)|(?:счет|результат) .{0,20}(?:матч|футбол)|\bwho won\b.{0,30}\b(?:match|game|cup|league)\b/iu,
  /(?:какие|покажи|расскажи).{0,25}новост.{0,30}(?:сегодня|за сегодня|в мире)|(?:сколько стоит|какой курс).{0,25}(?:доллар|евро|биткоин)|(?:расскажи|придумай).{0,20}анекдот|кто написал (?:роман|книгу|стихотворение)|(?:составь|напиши).{0,32}(?:план тренировок|поздравление с днем рождения)/iu,
];

const shortFollowUp = /^(?:да|давай|продолжай|еще|подробнее|объясни подробнее|можно проще|почему|а почему|а (?:для телефона|на телефоне)|(?:а\s+)?(?:покажи\s+)?(?:еще\s+)?пример(?:\s+кода)?|show (?:an? |another )?example|more details|continue)[?.!]*$/iu;
const revisionRequest = /^(?:добавь|допиши|доработай|исправь|измени|убери|замени|теперь|а теперь|а можно|и еще|пусть|сделай (?:так[,\s]+)?чтобы|add|also|now|make it|change)(?=[\s,.!?]|$)/iu;

export function questionScope(question, {previousQuestion = ''} = {}) {
  const text = question.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  // A failed keyword match is inconclusive. Only overt requests outside web development are redirected.
  const offTopic = unrelatedRequests.some(pattern => pattern.test(text)) && !webIntent.some(pattern => pattern.test(text));
  const short = Boolean(previousQuestion) && shortFollowUp.test(text);
  const followUp = !offTopic && Boolean(previousQuestion) && (short || revisionRequest.test(text));

  return {
    offTopic,
    followUp,
    query: followUp && short ? question + ' ' + previousQuestion : question,
  };
}
