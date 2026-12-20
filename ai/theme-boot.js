/* светлая тема Stepik по умолчанию, чтобы не было вспышки тёмного фона */
(function(){var s=null;try{s=JSON.parse(localStorage.getItem(MkPlatform.storageKey('html_editor_settings')))}catch(e){}
if(!(s&&s.stepik&&s.light===false))document.body.classList.add('light')})();
