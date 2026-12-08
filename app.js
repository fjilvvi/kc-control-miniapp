const tg = window.Telegram?.WebApp;
const insideTelegram = Boolean(tg?.sendData && tg.platform !== 'unknown');
const pingOnly = new URLSearchParams(window.location.search).has('ping');
const actionSelect = document.querySelector('#action');
const fields = document.querySelector('#fields');
const submit = document.querySelector('#submit');
const notice = document.querySelector('#notice');
const form = document.querySelector('#entry');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const actions = pingOnly ? [['ping','Проверка подключения']] : [
  ['shift_start','Начать смену'],['incident','Новое нарушение'],['note','Быстрая заметка'],
  ['check','Результат проверки'],['inventory_check','Проверить товар'],['inventory_find','Найти товар'],['inventory_help','Как открыть список'],['task','Новая задача'],['task_assign','Назначить задачу'],['employee_add','Добавить сотрудника'],['communication','Передать замечание'],
  ['metric','Измерение'],['audit','Первичный аудит / уточнение'],['task_update','Изменить задачу'],
  ['incident_update','Изменить нарушение'],['reserve_review','Ревизия резервов'],
  ['zone_add','Добавить зону'],['zone_observe','Проверить зону'],
  ['shift_finish','Завершить смену'],['backup','Создать локальную копию'],
  ['import_help','Как загрузить выгрузку']
];
let schema = {metrics:[],checks:[]};
const actionInfo = {
  shift_start:['◷','Начало смены'],incident:['◇','Зафиксировать факт'],note:['✎','Записать за секунды'],
  check:['✓','Отметить результат'],inventory_check:['▤','База и факт'],inventory_find:['⌕','Название, бренд или №'],inventory_help:['⌕','Список придёт в чат'],
  task:['＋','Назначить и поставить срок'],task_assign:['↗','Выбрать исполнителя'],employee_add:['♙','Псевдоним и роль'],
  communication:['↗','Подготовить сообщение'],metric:['▥','Сохранить значение'],audit:['◫','Заполнить позже'],
  task_update:['✓','Статус и результат'],incident_update:['◇','Изменить статус'],reserve_review:['▦','Отметить состояние'],
  zone_add:['▧','Добавить участок'],zone_observe:['▧','Записать осмотр'],shift_finish:['◷','Подвести итоги'],
  backup:['▣','Копия на компьютере'],import_help:['⇩','Как отправить Excel']
};
const quickKeys=['incident','task','note','communication'];
let previousView='home';
const field = (name,label,kind='text',extra='') => `<label class="field"><span>${escapeHtml(label)}</span>${kind==='textarea'?`<textarea name="${name}" ${extra}></textarea>`:`<input name="${name}" type="${kind}" ${extra}>`}</label>`;
const choice = (name,label,items) => `<label class="field"><span>${escapeHtml(label)}</span><select name="${name}">${items.map(([value,text])=>`<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join('')}</select></label>`;
const severity = [['medium','Средняя'],['high','Высокая'],['critical','Критическая'],['low','Низкая']];
const origin = [['unknown','Неизвестно'],['before','До начала моей работы'],['during','В период моей работы']];
const certainty = [['unchecked','Не проверено'],['exact','Точно'],['estimate','Оценка'],['no_access','Нет доступа'],['not_applicable','Неприменимо']];
const statuses = [['unchecked','Не проверено'],['in_progress','В процессе'],['clear','Нарушений нет'],['violation','Выявлено нарушение'],['recheck','Повторная проверка'],['no_access','Нет доступа'],['not_applicable','Неприменимо']];
function render(){
  const action = actionSelect.value;
  submit.classList.remove('hidden');
  submit.textContent = 'Подтвердить';
  let html = '';
  if(action==='ping'){html='<p class="hint">Отправится только тестовый сигнал без рабочих данных.</p>';submit.textContent='Проверить Mini App'}
  if(action==='note') html = choice('category','Категория',[['observation','Наблюдение'],['problem','Проблема'],['idea','Идея'],['reminder','Напоминание'],['decision','Рабочее решение'],['proposal','Предложение руководству'],['personal','Личная заметка']])+field('text','Текст','textarea','required maxlength="2000"');
  if(action==='incident') html = choice('category','Категория',[['other','Другое'],['reserves','Резервы'],['movements_in','Входящие перемещения'],['movements_out','Исходящие перемещения'],['receipts','Приёмка'],['stock','Склад']])+field('description','Наблюдаемый факт','textarea','required maxlength="2000"')+`<div class="grid">${choice('severity','Критичность',severity)}${choice('origin','Происхождение',origin)}</div>`+`<div class="grid">${field('quantity','Количество','number','min="0" step="any"')}${field('unit','Единица измерения','text','placeholder="шт."')}</div>`;
  if(action==='task') html = field('title','Что нужно сделать','text','required maxlength="200"')+choice('priority','Приоритет',[['P2','P2 · ближайшие смены'],['P1','P1 · текущая смена'],['P0','P0 · срочно'],['P3','P3 · наблюдение']])+field('employee_id','ID сотрудника из /employees','number','min="1"')+field('due_at','Срок, если есть','datetime-local')+'<p class="hint">В чате /tasks позволяет назначить задачу кнопками, без ввода ID.</p>';
  if(action==='employee_add') html = '<p class="hint">Используйте рабочее обозначение и роль. Реальные имена вводите только при разрешении компании на передачу через Telegram.</p>'+field('alias','Псевдоним или имя','text','required maxlength="80"')+field('role','Роль','text','required maxlength="80" placeholder="Например: старший смены"');
  if(action==='task_assign') html = '<p class="hint">ID задачи — в /tasks, ID сотрудника — в /employees. В чате /tasks можно назначить кнопками.</p>'+field('task_id','ID задачи','number','min="1" required')+field('employee_id','ID сотрудника','number','min="1" required');
  if(action==='communication') html = choice('recipient','Кому',[['Старший смены','Старший смены'],['Мерчендайзер','Мерчендайзер'],['Универсал','Универсал'],['Специалист 1С','Специалист 1С'],['Другой ответственный','Другой ответственный']])+field('recipient_alias','Псевдоним конкретного сотрудника, если нужен','text','maxlength="80"')+field('incident_id','№ связанного отклонения','number','min="1"')+field('content','Что передано','textarea','required maxlength="2000"')+field('response','Полученный ответ','textarea','maxlength="1000"')+field('decision','Решение','textarea','maxlength="1000"')+field('next_action','Следующее действие');
  if(action==='check') html = choice('code','Пункт проверки',schema.checks)+choice('status','Результат',statuses)+field('note','Примечание','textarea','maxlength="1000"');
  if(action==='inventory_check') html = '<p class="hint">Нажмите «Ревизия» → «Найти товар». Бот пришлёт строку с внутренним ID. База и факт сохраняются со временем проверки.</p>'+`<div class="grid">${field('line_id','ID позиции из ответа бота','number','min="1" required')}${field('actual_qty','Факт','number','min="0" step="any" required')}</div>`+`<div class="grid">${field('expected_qty','База, если нужно исправить','number','step="any"')}${field('expiry_date','Срок годности','date')}</div>`+field('checked_at','Время проверки','datetime-local')+field('note','Наблюдение','textarea','maxlength="500"');
  if(action==='inventory_find'){html=field('query','Название, бренд или № из Excel','search','required maxlength="100" placeholder="Например: 7"')+'<p class="hint">Результаты придут сообщением от бота в этот чат.</p>';submit.textContent='Найти в ревизии'}
  if(action==='inventory_help'){html='<p class="hint">На вкладке «Ревизия» есть кнопки списка, непроверенных позиций, ошибок и поиска. Ответ придёт в чат бота. Для загрузки отправьте разрешённый Excel боту как документ и выберите «Ревизия товаров».</p>';submit.classList.add('hidden')}
  if(action==='metric') html = choice('code','Показатель',schema.metrics)+choice('certainty','Достоверность',certainty.filter(x=>x[0]!=='not_applicable'))+field('value','Значение','number','min="0" step="any"')+field('note','Источник и ограничение');
  if(action==='audit') html = `<p class="hint">Заполните только известные показатели. Остальные останутся «Не проверено».</p><label class="check"><input type="checkbox" name="correction"> Это уточнение ранее сохранённого аудита</label>`+schema.metrics.map(([code,label])=>`<div class="audit-row" data-code="${escapeHtml(code)}"><strong>${escapeHtml(label)}</strong><div class="grid">${choice('certainty_'+code,'Достоверность',certainty)}${field('value_'+code,'Значение','number','min="0" step="any"')}</div></div>`).join('');
  if(action==='task_update') html = field('id','№ задачи','number','min="1" required')+choice('status','Статус',[['in_progress','В работе'],['waiting','Ожидает решения'],['open','Открыта'],['done','Выполнена']])+field('result','Результат при завершении','textarea');
  if(action==='incident_update') html = field('id','№ нарушения','number','min="1" required')+choice('status','Статус',[['requires_check','Требуется проверка'],['confirmed','Подтверждено'],['transferred','Передано'],['in_progress','В работе'],['awaiting_decision','Ожидает решения'],['verify_fix','Подтвердить устранение'],['resolved','Устранено'],['closed_without_fix','Закрыто без устранения']])+field('result','Результат / основание','textarea')+field('resolved_by','Кто устранил','text','placeholder="Я / другой сотрудник / не установлено"');
  if(action==='reserve_review') html = `<p class="hint">Ключи можно посмотреть командой /reserves в чате бота при отдельном разрешении на номера резервов. Один ключ на строку.</p>`+field('keys','Ключи резервов','textarea','required')+choice('status','Результат',[['checked','Проверено'],['current','Актуален'],['problem','Проблема'],['sent_to_release','Передано на снятие'],['clarify','Требуется уточнение'],['resolved','Устранение подтверждено']])+choice('condition','Состояние товара',[['unknown','Не проверено'],['sealed','Целый / упакован'],['opened','Вскрыт'],['damaged','Повреждён'],['incomplete','Некомплект'],['missing','Отсутствует']])+field('note','Основание или результат','textarea');
  if(action==='zone_add') html = field('code','Идентификатор зоны','text','required')+field('name','Название зоны','text','required')+field('purpose','Назначение');
  if(action==='zone_observe') html = field('code','Идентификатор зоны','text','required')+choice('status','Состояние',[['unknown','Неизвестно'],['clear','Порядок'],['attention','Требует внимания'],['blocked','Заблокирована']])+field('note','Наблюдение','textarea');
  if(action==='shift_start'){html = '<p class="hint">Можно начинать без первичного аудита. Если смена уже активна, она продолжится. Аудит заполните позже, когда появятся проверенные факты.</p>';submit.textContent='Начать смену'}
  if(action==='shift_finish') html = field('note','Итоговая заметка','textarea','maxlength="1000"');
  if(action==='backup') html = '<p class="hint">Копия сохранится только на домашнем компьютере. База не отправляется через Telegram.</p>';
  if(action==='import_help'){html='<p class="hint">Отправьте разрешённый файл боту как документ. Бот покажет лист, колонки и предложенное сопоставление; импорт выполнится только после подтверждения. Требуется отдельное включение KC_TELEGRAM_ALLOW_FILES=1.</p>';submit.classList.add('hidden')}
  fields.innerHTML = html;
}
function payloadFor(action,data){
  const payload = {action,request_id:crypto.randomUUID()};
  for(const [key,value] of data.entries()) payload[key]=value;
  if(action==='audit'){
    payload.correction=data.has('correction');
    payload.items=schema.metrics.map(([code])=>({code,certainty:data.get('certainty_'+code),value:data.get('value_'+code)||null})).filter(item=>item.certainty!=='unchecked');
    for(const [code] of schema.metrics){delete payload['certainty_'+code];delete payload['value_'+code]}
    if(!payload.items.length) throw Error('Выберите хотя бы один показатель.');
    for(const item of payload.items) if(['exact','estimate'].includes(item.certainty)&&item.value===null) throw Error('Введите значение для каждого точного или приблизительного показателя.');
  }
  if(action==='reserve_review') payload.keys=String(data.get('keys')||'').split('\n').map(x=>x.trim()).filter(Boolean);
  if(action==='incident'&&payload.quantity) payload.quantity=Number(payload.quantity);
  if(action==='inventory_check'&&!payload.expected_qty) delete payload.expected_qty;
  if(action==='task'&&!payload.employee_id) delete payload.employee_id;
  if(action==='communication'&&payload.recipient_alias?.trim())payload.recipient=payload.recipient_alias.trim();
  delete payload.recipient_alias;
  if(action==='task_update'&&payload.status==='done'&&!String(payload.result||'').trim()) throw Error('Для завершения задачи укажите результат.');
  if(action==='incident_update'&&['resolved','closed_without_fix'].includes(payload.status)&&!String(payload.result||'').trim()) throw Error('Для закрытия нарушения укажите результат.');
  return payload;
}
function sendPayload(payload){
  try{
    if(submit.disabled)return;
    if(!insideTelegram) throw Error('Откройте эту форму кнопкой в личном чате бота.');
    const serialized=JSON.stringify(payload);
    if(new TextEncoder().encode(serialized).length>4096) throw Error('Форма длиннее лимита Telegram. Сократите текст.');
    submit.disabled=true;
    notice.textContent='Запрос отправляется боту. Ответ появится в личном чате.';
    tg.sendData(serialized);
  }catch(error){notice.textContent=error.message;notice.scrollIntoView({behavior:'smooth'});submit.disabled=false}
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  try{sendPayload(payloadFor(actionSelect.value,new FormData(form)))}
  catch(error){notice.textContent=error.message;notice.scrollIntoView({behavior:'smooth'})}
});
async function init(){
  if(insideTelegram){tg.ready();tg.expand()}
  actionSelect.innerHTML=actions.map(([key,title])=>`<option value="${key}">${escapeHtml(title)}</option>`).join('');
  const card=(key,kind)=>{const title=actions.find(([id])=>id===key)?.[1]||key;const [symbol,hint]=actionInfo[key]||['•','Открыть форму'];return kind==='quick'?`<button class="quick-card" type="button" data-action="${key}"><span class="symbol" aria-hidden="true">${symbol}</span><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(hint)}</small></span></button>`:`<button class="list-action" type="button" data-action="${key}"><span class="symbol" aria-hidden="true">${symbol}</span><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(hint)}</small></span><span class="arrow" aria-hidden="true">›</span></button>`};
  document.querySelector('#quick-actions').innerHTML=quickKeys.map(key=>card(key,'quick')).join('');
  document.querySelector('#action-list').innerHTML=actions.filter(([key])=>!quickKeys.includes(key)).map(([key])=>card(key,'quick')).join('');
  try{const response=await fetch('./schema.json');if(!response.ok)throw Error('Не удалось загрузить список проверок');schema=await response.json();render();notice.textContent=pingOnly?'Проверка связи с ботом. Рабочие данные не отправляются.':insideTelegram?'Готово к работе · записи сохраняются через бота на домашнем компьютере':'Предпросмотр. Для отправки откройте форму кнопкой в личном чате бота.';if(pingOnly){openAction('ping');document.querySelector('.bottom-nav').classList.add('hidden')}}
  catch(error){notice.textContent=error.message;submit.disabled=true}
}
actionSelect.addEventListener('change',render);
function showView(view){for(const id of ['home','inventory','form','guide'])document.querySelector(`#${id}-view`).classList.toggle('hidden',id!==view);document.querySelectorAll('.bottom-nav button').forEach(button=>button.classList.toggle('active',button.dataset.view===view));window.scrollTo({top:0,behavior:'instant'})}
function openAction(key){previousView=document.querySelector('#inventory-view').classList.contains('hidden')?'home':'inventory';actionSelect.value=key;render();document.querySelector('#action-title').textContent=actions.find(([id])=>id===key)?.[1]||'Действие';document.querySelector('#action-subtitle').textContent=actionInfo[key]?.[1]||'Проверьте данные перед отправкой.';showView('form')}
document.addEventListener('click',event=>{
  const command=event.target.closest('[data-send-action]');
  if(command){sendPayload({action:command.dataset.sendAction,request_id:crypto.randomUUID()});return}
  const action=event.target.closest('[data-action]');if(action)openAction(action.dataset.action)
});
document.querySelector('#back-home').addEventListener('click',()=>showView(previousView));
document.querySelectorAll('.bottom-nav button').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.view==='guide'||button.dataset.view==='inventory')showView(button.dataset.view);else{showView('home');if(button.dataset.view==='actions'){button.classList.add('active');document.querySelector('.bottom-nav button[data-view="home"]').classList.remove('active');document.querySelector('#action-list').scrollIntoView({behavior:'smooth'})}}}));
init();
