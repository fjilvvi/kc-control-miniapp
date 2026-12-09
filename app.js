const tg = window.Telegram?.WebApp;
const insideTelegram = Boolean(tg?.platform && tg.platform !== 'unknown');
const actionSelect = document.querySelector('#action');
const fields = document.querySelector('#fields');
const submit = document.querySelector('#submit');
const notice = document.querySelector('#notice');
const form = document.querySelector('#entry');
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let liveMode = false;
let staffMode = false;
let currentInventory = {sessionId:null,group:'attention',search:'',page:1};
let inventoryRequest = 0;
let visibleInventoryIds=[];
let pendingAction=null;
let draftVault=null;
let activeDraft=null;
let uploadPreview = null;
let reviewedScan = null;
const initData = tg?.initData || '';
async function liveRequest(path, body={}, signal){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':initData},body:JSON.stringify(body),cache:'no-store',signal});
  const data=await response.json();
  if(!response.ok){
    const error=Error(data.detail||data.error||'Нет связи с домашним компьютером');
    error.status=response.status;
    throw error;
  }
  return data;
}
const actions = [
  ['shift_start','Начать смену'],['incident','Новое нарушение'],['note','Быстрая заметка'],
  ['check','Результат проверки'],['inventory_check','Проверить товар'],['inventory_find','Найти товар'],['inventory_barcode','По штрихкоду'],['task','Новая задача'],['task_assign','Назначить задачу'],['employee_add','Добавить сотрудника'],['communication','Передать замечание'],
  ['metric','Измерение'],['audit','Первичный аудит / уточнение'],['task_update','Изменить задачу'],
  ['incident_update','Изменить нарушение'],['reserve_review','Ревизия резервов'],
  ['zone_add','Добавить зону'],['zone_observe','Проверить зону'],
  ['shift_finish','Завершить смену'],['backup','Создать локальную копию'],
  ['import_help','Загрузить ревизию'],['inventory_scan','Распознать скан'],['summary','Сводка и отчёты']
];
let schema = {metrics:[],checks:[]};
const actionInfo = {
  shift_start:['◷','Начало смены'],incident:['◇','Зафиксировать факт'],note:['✎','Записать за секунды'],
  check:['✓','Отметить результат'],inventory_check:['▤','База и факт'],inventory_find:['⌕','Название, бренд или №'],inventory_barcode:['▥','Камера или ручной ввод'],
  task:['＋','Назначить и поставить срок'],task_assign:['↗','Выбрать исполнителя'],employee_add:['♙','Псевдоним и роль'],
  communication:['↗','Подготовить сообщение'],metric:['▥','Сохранить значение'],audit:['◫','Заполнить позже'],
  task_update:['✓','Статус и результат'],incident_update:['◇','Изменить статус'],reserve_review:['▦','Отметить состояние'],
  zone_add:['▧','Добавить участок'],zone_observe:['▧','Записать осмотр'],shift_finish:['◷','Подвести итоги'],
  backup:['▣','Копия на компьютере'],import_help:['⇩','Выбрать файл'],inventory_scan:['⇩','Фото или скан списка ревизии'],summary:['▥','Смена и итоги недели']
};
const quickKeys=['incident','task','note','communication'];
let previousView='home';
const field = (name,label,kind='text',extra='') => `<label class="field"><span>${escapeHtml(label)}</span>${kind==='textarea'?`<textarea name="${name}" ${extra}></textarea>`:`<input name="${name}" type="${kind}" ${extra}>`}</label>`;
const choice = (name,label,items) => `<label class="field"><span>${escapeHtml(label)}</span><select name="${name}">${items.map(([value,text])=>`<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join('')}</select></label>`;
const directoryActions=new Set(['task','task_assign','task_update','incident_update','communication','zone_observe','inventory_schedule_recheck']);
let directories={employees:[],tasks:[],incidents:[],zones:[]};
let reserveChoices=[];
const directoryChoice=(name,label,items,optional=false)=>{
  return choice(name,label,[['',optional?'— Не указано —':'Выберите'],...items]);
};
const employeeChoices=()=>directories.employees.map(item=>[item.id,`${item.alias} · ${item.role}`]);
const recordChoices=items=>items.map(item=>[item.id,`№${item.id} · ${item.title}`]);
const severity = [['medium','Средняя'],['high','Высокая'],['critical','Критическая'],['low','Низкая']];
const origin = [['unknown','Неизвестно'],['before','До начала моей работы'],['during','В период моей работы']];
const certainty = [['unchecked','Не проверено'],['exact','Точно'],['estimate','Оценка'],['no_access','Нет доступа'],['not_applicable','Неприменимо']];
const statuses = [['unchecked','Не проверено'],['in_progress','В процессе'],['clear','Нарушений нет'],['violation','Выявлено нарушение'],['recheck','Повторная проверка'],['no_access','Нет доступа'],['not_applicable','Неприменимо']];
function render(){
  const action = actionSelect.value;
  submit.classList.remove('hidden');
  submit.textContent = 'Подтвердить';
  let html = '';
  if(action==='note') html = choice('category','Категория',[['observation','Наблюдение'],['problem','Проблема'],['idea','Идея'],['reminder','Напоминание'],['decision','Рабочее решение'],['proposal','Предложение руководству'],['personal','Личная заметка']])+field('text','Текст','textarea','required maxlength="2000"');
  if(action==='incident') html = choice('category','Категория',[['other','Другое'],['reserves','Резервы'],['movements_in','Входящие перемещения'],['movements_out','Исходящие перемещения'],['receipts','Приёмка'],['stock','Склад']])+field('description','Наблюдаемый факт','textarea','required maxlength="2000"')+`<div class="grid">${choice('severity','Критичность',severity)}${choice('origin','Происхождение',origin)}</div>`+`<div class="grid">${field('quantity','Количество','number','min="0" step="any"')}${field('unit','Единица измерения','text','placeholder="шт."')}</div>`;
  if(action==='task') html = field('title','Что нужно сделать','text','required maxlength="200"')+choice('priority','Приоритет',[['P2','P2 · ближайшие смены'],['P1','P1 · текущая смена'],['P0','P0 · срочно'],['P3','P3 · наблюдение']])+directoryChoice('employee_id','Исполнитель',employeeChoices(),true)+field('due_at','Срок, если есть','datetime-local');
  if(action==='employee_add') html = '<p class="hint">Используйте рабочее обозначение и роль. Реальные имена вводите только при разрешении компании на передачу через Telegram.</p>'+field('alias','Псевдоним или имя','text','required maxlength="80"')+field('role','Роль','text','required maxlength="80" placeholder="Например: старший смены"');
  if(action==='task_assign') html = directoryChoice('task_id','Задача',recordChoices(directories.tasks))+directoryChoice('employee_id','Исполнитель',employeeChoices());
  if(action==='communication') html = choice('recipient','Кому',[['Старший смены','Старший смены'],['Мерчендайзер','Мерчендайзер'],['Универсал','Универсал'],['Специалист 1С','Специалист 1С'],['Другой ответственный','Другой ответственный']])+field('recipient_alias','Псевдоним конкретного сотрудника, если нужен','text','maxlength="80"')+directoryChoice('incident_id','Связанное отклонение',recordChoices(directories.incidents),true)+field('content','Что передано','textarea','required maxlength="2000"')+field('response','Полученный ответ','textarea','maxlength="1000"')+field('decision','Решение','textarea','maxlength="1000"')+field('next_action','Следующее действие');
  if(action==='check') html = choice('code','Пункт проверки',schema.checks)+choice('status','Результат',statuses)+field('note','Примечание','textarea','maxlength="1000"');
  if(action==='inventory_schedule_recheck'){
    html=field('due_at','Дата и время','datetime-local','required')
      +choice('employee_id','Кто проверит',[['','Я'],...employeeChoices()]);
    submit.textContent='Назначить проверку';
  }
  if(action==='inventory_confirm_recheck'){
    html='<p class="hint">Эта отметка закроет отклонение и сохранит ссылку на последний физический пересчёт.</p>'
      +field('note','Примечание, если нужно','textarea','maxlength="500"');
    submit.textContent='Устранение подтверждено';
  }
  if(action==='inventory_check') html = `<p class="hint">Выберите позицию в списке или введите её номер. Укажите результат физической проверки.</p>`+`<div class="grid">${field('line_id','ID позиции','number','min="1" required')}${field('actual_qty','Факт','number','min="0" step="any" required')}</div>`+`<div class="grid">${field('expected_qty','База, если нужно исправить','number','step="any"')}${field('expiry_date','Срок годности','date')}</div>`+choice('verification_source','Откуда результат',[['self','Проверил лично'],['staff_report','Сообщил сотрудник'],['unspecified','Не уточнено']])+field('checked_by','Кто сообщил, если не вы','text','maxlength="80"')+field('checked_at','Время проверки','datetime-local')+field('note','Наблюдение','textarea','maxlength="500"');
  if(action==='inventory_bind_barcode'){
    html='<p class="hint">Сверьте код на упаковке выбранной позиции.</p>'+field('code','Штрихкод','text','required maxlength="100" autocomplete="off"');
    submit.textContent='Сохранить штрихкод';
  }
  if(action==='inventory_barcode'){
    html=field('code','Штрихкод или артикул','text','required maxlength="100" autocomplete="off"')
      +'<div class="page-actions"><button type="button" id="start-barcode-camera">Открыть камеру</button><button type="button" id="stop-barcode-camera" hidden>Остановить камеру</button></div>'
      +'<video id="barcode-video" autoplay playsinline muted hidden></video><p class="hint" id="barcode-status" role="status"></p>';
    submit.textContent='Найти по коду';
  }
  if(action==='inventory_find'){html=field('query','Название, бренд или № из Excel','search','required maxlength="100" placeholder="Например: 7"')+`<p class="hint">Результаты появятся во вкладке «Ревизия».</p>`;submit.textContent='Найти в ревизии'}
  if(action==='metric') html = choice('code','Показатель',schema.metrics)+choice('certainty','Достоверность',certainty.filter(x=>x[0]!=='not_applicable'))+field('value','Значение','number','min="0" step="any"')+field('note','Источник и ограничение');
  if(action==='audit') html = `<p class="hint">Заполните только известные показатели. Остальные останутся «Не проверено».</p><label class="check"><input type="checkbox" name="correction"> Это уточнение ранее сохранённого аудита</label>`+schema.metrics.map(([code,label])=>`<div class="audit-row" data-code="${escapeHtml(code)}"><strong>${escapeHtml(label)}</strong><div class="grid">${choice('certainty_'+code,'Достоверность',certainty)}${field('value_'+code,'Значение','number','min="0" step="any"')}</div></div>`).join('');
  if(action==='task_update') html = directoryChoice('id','Задача',recordChoices(directories.tasks))+choice('status','Статус',[['in_progress','В работе'],['waiting','Ожидает решения'],['open','Открыта'],['done','Выполнена']])+field('result','Результат при завершении','textarea');
  if(action==='incident_update') html = directoryChoice('id','Отклонение',recordChoices(directories.incidents))+choice('status','Статус',[['requires_check','Требуется проверка'],['confirmed','Подтверждено'],['transferred','Передано'],['in_progress','В работе'],['awaiting_decision','Ожидает решения'],['verify_fix','Подтвердить устранение'],['resolved','Устранено'],['closed_without_fix','Закрыто без устранения']])+field('result','Результат / основание','textarea')+field('resolved_by','Кто устранил','text','placeholder="Я / другой сотрудник / не установлено"');
  if(action==='reserve_review') html = `<label class="field"><span>Резервы</span><select name="keys" multiple required>${reserveChoices.map(item=>`<option value="${escapeHtml(item.key)}">${escapeHtml(item.key)} · ${escapeHtml(item.group)}</option>`).join('')}</select></label>`+choice('status','Результат',[['checked','Проверено'],['current','Актуален'],['problem','Проблема'],['sent_to_release','Передано на снятие'],['clarify','Требуется уточнение'],['resolved','Устранение подтверждено']])+choice('condition','Состояние товара',[['unknown','Не проверено'],['sealed','Целый / упакован'],['opened','Вскрыт'],['damaged','Повреждён'],['incomplete','Некомплект'],['missing','Отсутствует']])+field('note','Основание или результат','textarea');
  if(action==='zone_add') html = field('code','Идентификатор зоны','text','required')+field('name','Название зоны','text','required')+field('purpose','Назначение');
  if(action==='zone_observe') html = directoryChoice('code','Зона',directories.zones.map(zone=>[zone.code,zone.name]))+choice('status','Состояние',[['unknown','Неизвестно'],['clear','Порядок'],['attention','Требует внимания'],['blocked','Заблокирована']])+field('note','Наблюдение','textarea');
  if(action==='shift_start'){html = '<p class="hint">Можно начинать без первичного аудита. Если смена уже активна, она продолжится. Аудит заполните позже, когда появятся проверенные факты.</p>';submit.textContent='Начать смену'}
  if(action==='shift_finish') html = field('note','Итоговая заметка','textarea','maxlength="1000"');
  if(action==='backup') html = '<p class="hint">Копия сохранится только на домашнем компьютере. База не отправляется через Telegram.</p>';
  if(action==='import_help'){
    html=(reviewedScan
      ? `<p class="hint">Проверенный скан · ${escapeHtml(reviewedScan.name)}</p>`
      : field('file','Файл ревизии','file','accept=".xlsx,.xls,.csv,.tsv,.json,.pdf" required'))
      +'<div id="upload-preview"></div>';
    submit.textContent='Проверить файл';
  }
  if(action==='inventory_scan'){
    html='<p class="hint">PDF, PNG или JPEG до 12 МБ. Используйте ровный снимок таблицы с видимой сеткой.</p>'
      +field('file','Скан списка ревизии','file','accept=".pdf,.png,.jpeg,.jpg" required')
      +'<div id="scan-page" hidden>'+field('page','Страница PDF','number','min="1" max="30" value="1" required')+'</div>'
      +'<div id="scan-review"></div>';
    submit.textContent='Распознать';
  }
  if(action==='summary'){
    html=choice('kind','Период',[['status','Сейчас'],['report','Последняя смена'],['week','Неделя']])+'<pre id="summary-result" class="summary-result hidden"></pre>';
    submit.textContent='Показать';
  }
  fields.innerHTML = html;
  if(action==='inventory_barcode'){
    document.querySelector('#start-barcode-camera').onclick=startBarcodeCamera;
    document.querySelector('#stop-barcode-camera').onclick=stopBarcodeCamera;
  }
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
  if(action==='reserve_review') payload.keys=data.getAll('keys');
  if(action==='incident'&&payload.quantity) payload.quantity=Number(payload.quantity);
  if(action==='inventory_schedule_recheck')payload.due_at=new Date(payload.due_at).toISOString();
  if(action==='inventory_check'&&!payload.expected_qty) delete payload.expected_qty;
  if(action==='task'){
    if(!payload.employee_id)delete payload.employee_id;
    if(payload.due_at)payload.due_at=new Date(payload.due_at).toISOString();
  }
  if((action==='task_assign'&&!payload.task_id)||(['task_update','incident_update'].includes(action)&&!payload.id)||
     (action==='zone_observe'&&!payload.code))throw Error('Выберите запись из списка.');
  if(action==='task_assign'&&!payload.employee_id)throw Error('Выберите исполнителя.');
  if(action==='communication'&&payload.recipient_alias?.trim())payload.recipient=payload.recipient_alias.trim();
  delete payload.recipient_alias;
  if(action==='task_update'&&payload.status==='done'&&!String(payload.result||'').trim()) throw Error('Для завершения задачи укажите результат.');
  if(action==='incident_update'&&['resolved','closed_without_fix'].includes(payload.status)&&!String(payload.result||'').trim()) throw Error('Для закрытия нарушения укажите результат.');
  return payload;
}
const inventoryStatus={unchecked:'Не проверено',match:'Совпало',shortage:'Недостача',surplus:'Излишек',needs_data:'Нет базы'};
const incidentStatus={detected:'Выявлено',requires_check:'Требуется проверка',confirmed:'Подтверждено',
  transferred:'Передано',in_progress:'В работе',awaiting_decision:'Ожидает решения',
  verify_fix:'Подтвердить устранение',resolved:'Устранено',closed_without_fix:'Закрыто без устранения'};
const matchScopes=new Map();
let latestMatchImport=null;
function renderInventoryShortcuts(session){
  const imported=latestMatchImport?.sessionId===session.id?latestMatchImport.counts:null;
  const auto=imported?.automatic||0;
  const confirmed=imported?.confirmed||0;
  const review=imported?Object.values(imported).reduce((total,count)=>total+count,0)-auto-confirmed:0;
  const result=imported?`<p>При импорте автоматически сопоставлено ${auto} · по сохранённой связи ${confirmed} · уточнить ${review}</p>`:'';
  return `<div class="guide-card">${result}<div class="page-actions">
    <button type="button" data-send-action="inventory_product_match">Уточнить товары</button>
    ${session.pending_issue_count?`<button type="button" data-send-action="inventory_import_issues">Исправить строки · ${Number(session.pending_issue_count)}</button>`:''}
    </div></div>`;
}
async function showMatchQueue(requestId,box,page){
  const sessionId=currentInventory.sessionId;
  const selected=matchScopes.get(sessionId)||'';
  const data=await liveRequest('./api/inventory/product-matches',{session_id:sessionId,scope:selected,page});
  if(requestId!==inventoryRequest)return;
  visibleInventoryIds=data.lines.map(line=>line.id);
  for(const id of visibleInventoryIds)comparisonScopes.set(id,selected);
  const heading=`<div class="live-summary"><strong>Уточнить товары</strong><span>${escapeHtml(data.session.title)}</span></div>`;
  const options=data.options?.length?`<label class="field"><span>Склад для сверки</span><select data-match-scope>
    <option value="">Выберите склад</option>${data.options.map(scope=>`<option value="${escapeHtml(scope)}"${scope===selected?' selected':''}>${escapeHtml(scope)}</option>`).join('')}
    </select></label>`:'';
  if(!data.batch_id){
    box.innerHTML=heading+options+`<div class="guide-card"><p>${data.options?.length&&!selected?'Выберите склад из списка.':'Для сверки загрузите остатки с указанием склада.'}</p></div>`;
  }else{
    const cards=data.lines.map(line=>`<article class="item-card">
      <strong>${escapeHtml(line.label||line.product_key)}</strong>
      <p>Строка ${Number(line.source_row)}${line.batch_code?' · партия '+escapeHtml(line.batch_code):''}</p>
      <p>${escapeHtml(productMatchStatus[line.match_status])}</p>
      <div class="page-actions"><button type="button" data-detail-id="${Number(line.id)}">Сверить позицию</button></div></article>`).join('');
    box.innerHTML=heading+options+`<div class="guide-card"><p>Автоматически ${Number(data.counts.automatic||0)} · подтверждено ${Number(data.counts.confirmed||0)} · уточнить ${Number(data.total)}</p></div>`
      +(cards||'<div class="guide-card"><p>Все позиции сопоставлены с остатками.</p></div>')
      +`<div class="page-actions">${page>1?'<button type="button" data-page="prev">← Назад</button>':''}${page*20<data.total?'<button type="button" data-page="next">Далее →</button>':''}</div>`;
  }
  const picker=box.querySelector('[data-match-scope]');
  if(picker)picker.onchange=()=>{matchScopes.set(sessionId,picker.value);showInventory('product_match','',1)};
}

async function showInventory(group='all',search='',page=1){
  if(!liveMode)return;
  currentInventory={...currentInventory,group,search,page};
  const requestId=++inventoryRequest;
  const box=document.querySelector('#inventory-live');
  box.innerHTML='<p class="hint">Загружаем позиции…</p>';
  try{
    if(group==='product_match'&&currentInventory.sessionId){
      await showMatchQueue(requestId,box,page);
      return;
    }
    if(group==='import_issues'&&currentInventory.sessionId){
      const data=await liveRequest('./api/inventory/import-issues',{session_id:currentInventory.sessionId,page});
      if(requestId!==inventoryRequest)return;
      renderInventoryImportIssues(box,data,
        (id,changes)=>liveRequest('./api/inventory/correct-import-row',{issue_id:id,changes}),
        nextPage=>showInventory('import_issues','',nextPage));
      return;
    }
    const data=await liveRequest('./api/inventory',{session_id:currentInventory.sessionId,group,search,page});
    if(requestId!==inventoryRequest)return;
    if(!data.session){box.innerHTML='<div class="guide-card"><strong>Списка пока нет</strong><p>Загрузите Excel кнопкой ниже.</p></div>';return}
    visibleInventoryIds=data.lines.map(line=>line.id);
    const summary=`<div class="live-summary"><strong>${escapeHtml(data.session.title)}</strong><span>Найдено: ${data.total} · страница ${data.page}</span></div>`;
    const cards=data.lines.map(line=>`<article class="item-card"><div class="item-head"><strong>${line.list_number?'№'+escapeHtml(line.list_number)+' · ':''}${escapeHtml(line.product_key)}${line.batch_code?' · '+escapeHtml(line.batch_code):''}</strong><span>${escapeHtml(inventoryStatus[line.status]||line.status)}</span></div><p>${line.brand?'Бренд: '+escapeHtml(line.brand)+' · ':''}База: ${line.expected_qty===null?'?':escapeHtml(line.expected_qty)} · Факт из файла: ${line.source_actual_qty==null?'?':escapeHtml(line.source_actual_qty)}${line.checked_at?' · Проверено: '+escapeHtml(line.actual_qty):''}</p>${line.risk_reason?`<p class="item-note"><strong>Почему проверить:</strong> ${escapeHtml(line.risk_reason)}</p>`:''}${line.note?`<p class="item-note">${escapeHtml(line.note)}</p>`:''}<div class="page-actions"><button type="button" data-detail-id="${Number(line.id)}">Карточка и история</button><button type="button" data-check-id="${Number(line.id)}" data-expected="${line.expected_qty===null?'':escapeHtml(line.expected_qty)}">Проверить</button></div></article>`).join('');
    const pages=`<div class="page-actions">${page>1?'<button type="button" data-page="prev">← Назад</button>':''}${page*20<data.total?'<button type="button" data-page="next">Далее →</button>':''}</div>`;
    box.innerHTML=summary+renderInventoryShortcuts(data.session)+(cards||'<div class="guide-card"><strong>Позиций нет</strong><p>Выберите другой фильтр или поиск.</p></div>')+pages;
  }catch(error){
    if(requestId===inventoryRequest)box.innerHTML=`<div class="guide-card"><strong>Нет связи</strong><p>${escapeHtml(error.message)}</p></div>`;
  }
}
const comparisonScopes=new Map();
async function showInventoryDetail(lineId, matchSearch=''){
  if(!liveMode)return;
  const requestId=++inventoryRequest;
  const box=document.querySelector('#inventory-live');
  box.innerHTML='<p class="hint">Загружаем карточку…</p>';
  try{
    const data=await liveRequest('./api/inventory/detail',{line_id:lineId,scope:comparisonScopes.get(lineId)||'',match_search:matchSearch});
    if(requestId!==inventoryRequest)return;
    const line=data.line;
    const sources={self:'Проверил лично',staff_report:'Сообщил сотрудник',unspecified:'Источник не указан'};
    const checks=data.checks.map(item=>`<div class="guide-card"><strong>${escapeHtml(inventoryStatus[item.status]||item.status)} · факт ${escapeHtml(item.actual_qty)}</strong><p>${escapeHtml(sources[item.verification_source]||sources.unspecified)}${item.checked_by?' · '+escapeHtml(item.checked_by):''}. Проверено: ${escapeHtml(item.checked_at)} · записано: ${escapeHtml(item.recorded_at)}${item.note?' · '+escapeHtml(item.note):''}</p></div>`).join('');
    const currentIndex=visibleInventoryIds.indexOf(line.id);
    const next=currentIndex>=0?visibleInventoryIds[currentIndex+1]:null;
    const baseDate=line.expected_source?.startsWith('stock:')?data.session.stock_imported_at:
      line.expected_source==='file'?data.session.imported_at:null;
    const baseSource=baseDate?` · база от ${escapeHtml(new Date(baseDate).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}))}`:
      line.expected_source==='manual'?' · база уточнена вручную':line.expected_source==='corrected_file'?' · исправленная строка файла':'';
    const canLink=data.incident&&!['resolved','closed_without_fix'].includes(data.incident.status);
    const matchButton=line.expected_qty!=null&&line.expected_qty>=0
      ? `<button type="button" data-check-id="${Number(line.id)}" data-expected="${Number(line.expected_qty)}" data-match>Совпало</button>`:'';
    const barcodeButton=line.barcode?'':`<button type="button" data-bind-barcode="${Number(line.id)}">Указать штрихкод</button>`;
    const linked=canLink?`<button type="button" data-incident-task="${Number(data.incident.id)}" data-task-title="${escapeHtml(('Разобрать расхождение · '+(line.label||line.product_key)).slice(0,200))}">Создать задачу</button>
      <button type="button" data-incident-communication="${Number(data.incident.id)}">Передать замечание</button>`:'';
    box.innerHTML=`<button type="button" class="back-button" data-back-list>← К списку</button><article class="item-card"><div class="item-head"><strong>${line.list_number?'№'+escapeHtml(line.list_number)+' · ':''}${escapeHtml(line.product_key)}${line.batch_code?' · '+escapeHtml(line.batch_code):''}</strong><span>${escapeHtml(inventoryStatus[line.status]||line.status)}</span></div><p>${line.label&&line.label!==line.product_key?escapeHtml(line.label)+' · ':''}${line.barcode?'Штрихкод: '+escapeHtml(line.barcode)+' · ':''}Зона: ${escapeHtml(line.zone||'не указана')}</p><p>База: ${line.expected_qty==null?'неизвестна':escapeHtml(line.expected_qty)}${baseSource} · Факт из файла: ${line.source_actual_qty==null?'не указан':escapeHtml(line.source_actual_qty)}${line.checked_at?' · Последняя проверка: '+escapeHtml(line.actual_qty):''}</p><p>Источник: импорт ${escapeHtml(data.session.imported_at)}, строка ${escapeHtml(line.source_row)}</p>${line.expiry_date?`<p>Срок годности: ${escapeHtml(line.expiry_date)}</p>`:''}${line.risk_reason?`<p class="item-note">Почему проверить: ${escapeHtml(line.risk_reason)}</p>`:''}${data.incident?`<p>Отклонение №${Number(data.incident.id)}: ${escapeHtml(incidentStatus[data.incident.status]||data.incident.status)}. ${data.tasks.length?'Связанные задачи: '+data.tasks.map(task=>'№'+Number(task.id)+' ('+escapeHtml(task.status)+')').join(', '):''}</p>`:''}<div class="page-actions">${matchButton}<button type="button" data-check-id="${Number(line.id)}" data-expected="${line.expected_qty==null?'':escapeHtml(line.expected_qty)}">Внести факт</button>${barcodeButton}${linked}${next?`<button type="button" data-detail-id="${Number(next)}">Следующая позиция</button>`:''}</div></article>${renderRecheckPanel(data,escapeHtml)}${renderReconciliation(data.reconciliation,escapeHtml,matchSearch)}<div class="section-head"><h2>История проверок</h2></div>${checks||'<div class="guide-card"><p>Пока нет подтверждённых физических проверок. Значение из файла показано отдельно.</p></div>'}`;
    const searchForm=box.querySelector('[data-product-search]');
    if(searchForm)searchForm.onsubmit=event=>{
      event.preventDefault();
      showInventoryDetail(lineId,searchForm.elements.query.value.trim());
    };
    const saveMatch=async rowId=>{
      const notice=box.querySelector('[data-product-notice]');
      const buttons=[...box.querySelectorAll('[data-confirm-product],[data-forget-product]')];
      buttons.forEach(button=>button.disabled=true);
      try{
        await liveRequest('./api/inventory/product-match',{line_id:lineId,row_id:rowId,
          previous:data.reconciliation.match?.saved_product_id??null,scope:comparisonScopes.get(lineId)||''});
        if(requestId===inventoryRequest)await showInventoryDetail(lineId);
      }catch(error){
        if(requestId===inventoryRequest){
          notice.hidden=false;
          notice.textContent=error.message;
          buttons.forEach(button=>button.disabled=false);
        }
      }
    };
    box.querySelectorAll('[data-confirm-product]').forEach(button=>{
      button.onclick=()=>saveMatch(Number(button.dataset.confirmProduct));
    });
    const forget=box.querySelector('[data-forget-product]');
    if(forget)forget.onclick=()=>{if(window.confirm('Удалить связь для следующих сверок этого склада?'))saveMatch(null)};
    const schedule=box.querySelector('[data-recheck-schedule]');
    if(schedule)schedule.onclick=()=>openAction('inventory_schedule_recheck',null,{
      line_id:lineId,due_at:recheckLocalDate(data.recheck?.due_at),employee_id:data.recheck?.assignee_id||''
    });
    const confirm=box.querySelector('[data-recheck-confirm]');
    if(confirm)confirm.onclick=()=>openAction('inventory_confirm_recheck',null,{
      line_id:lineId,recheck_id:data.recheck.id,check_id:data.recheck.evidence.check_id
    });
    const scopeSelect=box.querySelector('[data-reconciliation-scope]');
    if(scopeSelect)scopeSelect.onchange=()=>{
      comparisonScopes.set(lineId,scopeSelect.value);
      showInventoryDetail(lineId);
    };
  }catch(error){
    if(requestId===inventoryRequest)box.innerHTML=`<div class="guide-card"><strong>Не удалось открыть карточку</strong><p>${escapeHtml(error.message)}</p><button type="button" data-back-list>К списку</button></div>`;
  }
}
const sessionSelect=document.querySelector('#inventory-session');
sessionSelect.addEventListener('change',()=>{
  currentInventory.sessionId=Number(sessionSelect.value);
  showInventory('all','',1);
});

async function loadInventoryState(state=null, preferAttention=false){
  try{
    state ||= await liveRequest('./api/state');
    const item=state.inventory.find(session=>session.id===currentInventory.sessionId)||state.inventory[0];
    currentInventory.sessionId=item?.id||null;
    if(preferAttention&&item?.counts.attention)currentInventory.group='attention';
    sessionSelect.innerHTML=state.inventory.map(session=>
      `<option value="${Number(session.id)}">№${Number(session.id)} · ${escapeHtml(session.title)} · строк: ${Number(session.total)}</option>`
    ).join('');
    sessionSelect.closest('label').hidden=state.inventory.length===0;
    sessionSelect.value=item?.id||'';
    const latest=state.inventory[0];
    document.querySelector('#inventory-home-count').textContent=latest
      ? `${latest.total} позиций · требуют внимания ${latest.counts.attention||0}`
      : 'Списков пока нет';
    await showInventory(currentInventory.group,currentInventory.search,currentInventory.page);
    notice.textContent='Данные подключены. Действия сохраняются без выхода из Mini App.';
    return item;
  }catch(error){notice.textContent=error.message}
}
async function uploadRequest(path, body){
  const response=await fetch(path,{method:'POST',headers:{'X-Telegram-Init-Data':initData},body,cache:'no-store'});
  const data=await response.json();
  if(!response.ok)throw Error(data.detail||'Не удалось прочитать файл');
  return data;
}

async function recognizeInventoryScan(){
  const file=form.elements.namedItem('file')?.files?.[0];
  const review=document.querySelector('#scan-review');
  const page=form.elements.namedItem('page');
  if(!file||!review||!page)return;
  const body=new FormData();
  body.append('file',file);
  body.append('page',page.value);
  const input=form.elements.namedItem('file');
  input.disabled=page.disabled=true;
  review.replaceChildren();
  notice.textContent='Распознаём таблицу на домашнем компьютере…';
  try{
    const result=await uploadRequest('./api/inventory/scan',body);
    if(!review.isConnected)return;
    page.max=result.page_count;
    notice.textContent=`Страница ${result.page} из ${result.page_count} · ${result.rows.length-1} строк данных`;
    renderScanReview(review,result,file.name,prepareReviewedScan);
  }finally{input.disabled=page.disabled=false}
}

async function prepareReviewedScan(file){
  await openAction('import_help');
  reviewedScan=file;
  render();
  submit.disabled=true;
  try{await importFile()}
  catch(error){notice.textContent=error.message}
  finally{submit.disabled=false}
}

async function importFile(sheetName='',headerRow=0,scopeValue=''){
  const selected=reviewedScan||form.elements.namedItem('file')?.files?.[0];
  if(!selected)throw Error('Выберите файл ревизии');
  if(!uploadPreview){
    const data=new FormData();data.append('file',selected);data.append('sheet_name',sheetName);data.append('header_row',headerRow);
    const previewBox=document.querySelector('#upload-preview');
    const preview=await uploadRequest('./api/inventory/preview',data);
    if(!previewBox?.isConnected||selected!==(reviewedScan||form.elements.namedItem('file')?.files?.[0]))return;
    uploadPreview={...preview,sourceFile:selected};
    previewBox.innerHTML=`<div class="guide-card"><strong>Предпросмотр: около ${preview.estimated_rows} строк</strong><p>${preview.mapping_source==='previous_inventory'?'Подставлены колонки из предыдущей ревизии. Проверьте перед сохранением.':'Проверьте лист, строку заголовков и колонки.'}</p></div>${choice('scope','Область склада',[['','Не указана'],...(preview.scopes||[]).map(scope=>[scope,scope])])}${choice('sheet_name','Лист',preview.sheets.map(x=>[x,x]))}${field('header_row','Строка заголовков','number',`min="1" max="100" value="${preview.header_row}"`)}${Object.entries(inventoryImportFields).map(([key,label])=>choice('map_'+key,label,[['','— нет —'],...preview.headers.map(x=>[x,x])])).join('')}<div id="import-row-review" aria-live="polite"></div>`;
    form.elements.namedItem('sheet_name').value=preview.sheet_name;
    if(scopeValue)form.elements.namedItem('scope').value=scopeValue;
    for(const [key,value] of Object.entries(preview.mapping)){
      const select=form.elements.namedItem('map_'+key);if(select)select.value=value;
    }
    submit.textContent='Создать ревизию';
    notice.textContent='Проверьте соответствие колонок и подтвердите импорт.';
    return;
  }
  const data=new FormData(form);
  if(selected!==uploadPreview.sourceFile){
    uploadPreview=null;throw Error('Файл изменился. Проверьте его заново.');
  }
  if(data.get('sheet_name')!==uploadPreview.sheet_name||Number(data.get('header_row'))!==uploadPreview.header_row){
    const sheet=String(data.get('sheet_name')||'');const row=Number(data.get('header_row')||0);
    uploadPreview=null;return importFile(sheet,row,String(data.get('scope')||''));
  }
  const mapping={};
  for(const [key,value] of data.entries())if(key.startsWith('map_')&&value)mapping[key.slice(4)]=value;
  const result=await liveRequest('./api/inventory/import',{token:uploadPreview.token,mapping,
    header_row:Number(data.get('header_row')),sheet_name:data.get('sheet_name'),scope:data.get('scope')||'',
    accept_partial:uploadPreview.reviewKey||''});
  if(result.review_required){
    uploadPreview.reviewKey=result.review_key;
    document.querySelector('#import-row-review').innerHTML=`<div class="guide-card"><strong>Готовы ${Number(result.rows)} · на исправление ${Number(result.issue_count)}</strong>
      ${result.issues.map(issue=>`<p>Строка ${Number(issue.row)} · ${escapeHtml(issue.error)}</p>`).join('')}
      <p>Подтвердите частичный импорт, чтобы сохранить готовые позиции и открыть очередь исправлений.</p></div>`;
    submit.textContent=result.rows?'Сохранить корректные строки':'Открыть очередь исправлений';
    notice.textContent='Выберите частичный импорт или уточните соответствие колонок.';
    return;
  }
  uploadPreview=null;
  reviewedScan=null;
  latestMatchImport=Object.keys(result.match_counts||{}).length?{sessionId:result.session_id,counts:result.match_counts}:null;
  currentInventory={sessionId:result.session_id,group:'all',search:'',page:1};
  if(result.issue_count)currentInventory.group='import_issues';
  render();showView('inventory');const item=await loadInventoryState(null,!result.issue_count);
  const review=item?.counts?.attention||0;
  notice.textContent=result.duplicate?'Список уже загружен.':`Ревизия создана: ${result.rows} позиций. На исправление: ${result.issue_count||0}. Сначала проверить: ${review}. Замечаний к файлу: ${result.warning_count||0}.`;
}
const operationGroups={
  deliveries:[['all','Все'],['overdue','Просрочены'],['upcoming','Ожидаются'],['attention','Проверить даты'],['received','Приняты'],['unknown','Неизвестно']],
  movements:[['all','Все'],['attention','Проверить'],['unknown','Нет данных'],['filled','Реквизиты есть']]
};
const movementFieldNames={sender:'отправитель',receiver:'получатель',comment:'комментарий'};
let operationsRequest=0;

function operationsCard(kind,item){
  const labels=Object.fromEntries(operationGroups[kind]);
  const date=kind==='deliveries'?item.supply_date:item.date;
  const lines=kind==='deliveries'
    ? [item.date_conflict?'В строках накладной указаны разные даты.':null]
    : [['Пустые поля',item.missing],['Колонки отсутствуют',item.unknown],['Значения расходятся',item.conflicting]]
      .filter(([,values])=>values.length).map(([label,values])=>label+': '+values.map(key=>movementFieldNames[key]).join(', '));
  return `<article class="item-card"><div class="item-head"><strong>${escapeHtml(item.reference)}</strong>
    <span>${escapeHtml(labels[item.group])}</span></div>
    <p>${date?escapeHtml(date.split('-').reverse().join('.')):'Дата не указана'} · позиций: ${Number(item.line_count)}</p>
    ${lines.filter(Boolean).map(line=>`<p class="item-note">${escapeHtml(line)}</p>`).join('')}</article>`;
}

async function showOperations(kind,group='all',page=1){
  const requestId=++operationsRequest;
  const box=document.querySelector('#operations-list');
  const controls=document.querySelector('#operations-filters');
  document.querySelector('#operations-title').textContent=kind==='deliveries'?'Поставки':'Исходящие перемещения';
  box.textContent='Загружаем документы…';
  controls.replaceChildren();
  showView('operations');
  try{
    const data=await liveRequest('./api/operations',{kind,group,page});
    if(requestId!==operationsRequest)return;
    if(!data.batch){
      box.innerHTML='<div class="guide-card"><strong>Выгрузки пока нет</strong><p>Загрузите разрешённую выгрузку этого типа на домашнем компьютере.</p></div>';
      return;
    }
    const total=Object.values(data.counts).reduce((sum,count)=>sum+count,0);
    for(const [key,label] of operationGroups[kind]){
      const button=document.createElement('button');
      button.type='button';
      button.textContent=`${label} · ${key==='all'?total:data.counts[key]||0}`;
      button.setAttribute('aria-pressed',String(key===group));
      button.onclick=()=>showOperations(kind,key);
      controls.append(button);
    }
    const cards=data.rows.map(item=>operationsCard(kind,item)).join('');
    const imported=new Date(data.batch.imported_at).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
    box.innerHTML=`<p class="hint">Выгрузка №${Number(data.batch.id)} · ${escapeHtml(imported)} · ${data.batch.complete?'полная':'частичная'}</p>`
      +(cards||'<div class="guide-card">В этой группе нет записей.</div>')
      +`<div class="page-actions">${page>1?'<button type="button" data-operations-page="prev">← Назад</button>':''}
        ${page*20<data.total?'<button type="button" data-operations-page="next">Далее →</button>':''}</div>`;
    box.querySelectorAll('[data-operations-page]').forEach(button=>{
      button.onclick=()=>showOperations(kind,group,page+(button.dataset.operationsPage==='next'?1:-1));
    });
  }catch(error){if(requestId===operationsRequest)box.textContent=error.message}
}

let cameraGeneration=0;
let cameraControls=null;
let barcodeModule=null;

function stopBarcodeCamera(){
  cameraGeneration++;
  cameraControls?.stop();
  cameraControls=null;
  const video=document.querySelector('#barcode-video');
  video?.srcObject?.getTracks().forEach(track=>track.stop());
  if(video){video.srcObject=null;video.hidden=true}
  const cameraButton=document.querySelector('#start-barcode-camera');
  if(cameraButton)cameraButton.disabled=false;
  const stopButton=document.querySelector('#stop-barcode-camera');
  if(stopButton)stopButton.hidden=true;
}

async function startBarcodeCamera(){
  const video=document.querySelector('#barcode-video');
  const status=document.querySelector('#barcode-status');
  const start=document.querySelector('#start-barcode-camera');
  if(!navigator.mediaDevices?.getUserMedia){
    status.textContent='Камера здесь недоступна. Введите код или используйте внешний сканер.';
    return;
  }
  const generation=++cameraGeneration;
  start.disabled=true;
  document.querySelector('#stop-barcode-camera').hidden=false;
  status.textContent='Запрашиваем доступ к камере…';
  try{
    barcodeModule ||= new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='./zxing-browser.min.js?v=0.2.1';
      script.onload=resolve;
      script.onerror=()=>{script.remove();barcodeModule=null;reject(Error('Не удалось загрузить сканер.'))};
      document.head.append(script);
    });
    await barcodeModule;
    if(generation!==cameraGeneration)return;
    const reader=new window.ZXingBrowser.BrowserMultiFormatReader();
    video.hidden=false;
    const controls=await reader.decodeFromConstraints(
      {audio:false,video:{facingMode:{ideal:'environment'}}},video,(result,error,scan)=>{
        if(generation!==cameraGeneration){scan.stop();return}
        if(!result)return;
        scan.stop();
        form.elements.namedItem('code').value=result.getText().slice(0,100);
        stopBarcodeCamera();
        form.requestSubmit();
      }
    );
    if(generation!==cameraGeneration){controls.stop();return}
    cameraControls=controls;
    status.textContent='Наведите камеру на штрихкод.';
  }catch(error){
    if(generation!==cameraGeneration)return;
    stopBarcodeCamera();
    status.textContent='Камеру открыть не удалось. Введите код вручную или используйте внешний сканер.';
  }
}

async function lookupBarcode(code){
  if(!currentInventory.sessionId)throw Error('Сначала загрузите список ревизии.');
  const result=await liveRequest('./api/inventory/lookup',{session_id:currentInventory.sessionId,code});
  visibleInventoryIds=result.lines.map(line=>line.id);
  showView('inventory');
  if(result.total===1){await showInventoryDetail(result.lines[0].id);return}
  const box=document.querySelector('#inventory-live');
  box.innerHTML=result.total===0
    ? '<div class="guide-card">В этом списке код не найден. Выберите другой список или проверьте колонку штрихкодов.</div>'
    : `<p class="hint">Найдено: ${result.total}. Выберите нужную партию.</p>`+result.lines.map(line=>
        `<article class="item-card"><strong>${escapeHtml(line.label||line.product_key)}</strong>
          <p>Партия ${escapeHtml(line.batch_code||'не указана')} · годен до ${escapeHtml(line.expiry_date||'—')} · ${escapeHtml(line.zone||'зона не указана')}</p>
          <button type="button" class="back-button" data-detail-id="${Number(line.id)}">Открыть позицию</button></article>`
      ).join('');
}

let updateRequest=0;

async function showUpdatesIndex(){
  const requestId=++updateRequest;
  const box=document.querySelector('#update-list');
  box.textContent='Загружаем последние выгрузки…';
  showView('updates');
  try{
    const data=await liveRequest('./api/import-updates');
    if(requestId!==updateRequest)return;
    box.innerHTML=data.rows.map(item=>{
      const note=updateRollup(item.counts) || (item.counts.missing ? `Не найдены: ${item.counts.missing}` : 'Новых проверок по правилам нет');
      const date=new Date(item.imported_at).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
      return `<article class="item-card"><div class="item-head"><strong>${escapeHtml(item.title)}</strong><span>№${Number(item.batch_id)}</span></div>
        <p>${escapeHtml(date)} · ${escapeHtml(item.scope==='all'?'Общая область':item.scope)}</p><p>${escapeHtml(note)}</p>
        <button type="button" class="back-button" data-update-batch="${Number(item.batch_id)}">Открыть изменения</button></article>`;
    }).join('')||'<div class="guide-card">Выгрузок пока нет.</div>';
    for(const button of box.querySelectorAll('[data-update-batch]')){
      button.onclick=()=>showUpdateDetails(Number(button.dataset.updateBatch));
    }
  }catch(error){if(requestId===updateRequest)box.textContent=error.message}
}

async function showUpdateDetails(id,group='review',page=1){
  const requestId=++updateRequest;
  const box=document.querySelector('#update-list');
  box.textContent='Собираем изменения…';
  try{
    const data=await liveRequest(`./api/import-updates/${id}`,{group,page});
    if(requestId!==updateRequest)return;
    box.innerHTML=`<button type="button" class="back-button" data-updates-index>← К выгрузкам</button>
      <h3>${escapeHtml(data.title)}</h3>`+renderUpdateDetails(data,escapeHtml);
    box.querySelector('[data-updates-index]').onclick=showUpdatesIndex;
    for(const button of box.querySelectorAll('[data-update-group]')){
      button.onclick=()=>showUpdateDetails(id,button.dataset.updateGroup);
    }
    for(const button of box.querySelectorAll('[data-update-page]')){
      button.onclick=()=>showUpdateDetails(id,group,page+(button.dataset.updatePage==='next'?1:-1));
    }
    for(const button of box.querySelectorAll('[data-update-incident]')){
      button.onclick=()=>openAction('incident_update',null,{id:Number(button.dataset.updateIncident)});
    }
  }catch(error){if(requestId===updateRequest)box.textContent=error.message}
}

async function showToday(){
  const box=document.querySelector('#today-list');
  box.textContent='Собираем очередь…';
  showView('today');
  try{
    const data=await liveRequest('./api/today');
    const actions={task:'Открыть задачу',inventory:'Проверить товар',inventory_recheck:'Открыть повторную проверку',incident:'Открыть отклонение',deliveries:'Открыть поставки',movements:'Открыть перемещения',import_updates:'Посмотреть изменения'};
    box.innerHTML=data.rows.map((item,index)=>
      `<article class="item-card"><div class="item-head"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.priority)}</span></div>
        <p>${escapeHtml(item.reason)}</p><button class="back-button" type="button" data-today-item="${index}">${actions[item.kind]}</button></article>`
    ).join('')||'<div class="guide-card">Срочных задач и проверок по доступным данным нет.</div>';
    for(const button of box.querySelectorAll('[data-today-item]')){
      const item=data.rows[Number(button.dataset.todayItem)];
      button.onclick=()=>{
        if(item.kind==='inventory'||item.kind==='inventory_recheck'){showView('inventory');showInventoryDetail(item.id)}
        else if(item.kind==='task'){openAction('task_update',null,{id:item.id})}
        else if(item.kind==='incident'){openAction('incident_update',null,{id:item.id})}
        else if(item.kind==='import_updates'){showUpdatesIndex()}
        else showOperations(item.kind,item.group);
      };
    }
  }catch(error){box.textContent=error.message}
}

function draftStatus(message){
  document.querySelector('#local-draft-status').textContent=message;
}

function lockDraftForm(locked){
  fields.querySelectorAll('input,select,textarea').forEach(input=>{input.disabled=locked});
  submit.textContent=locked?'Проверить отправку':'Подтвердить';
}

function editingDraft(action){
  if(activeDraft?.action===action&&activeDraft.status==='editing')return activeDraft;
  return {id:crypto.randomUUID(),action,status:'editing'};
}

function captureDraft(event){
  const action=actionSelect.value;
  if(!draftVault||submit.disabled||!DRAFT_FIELDS[action]?.includes(event.target.name)||activeDraft?.status==='pending')return;
  const record={...editingDraft(action),fields:draftFormValues(action,form),updatedAt:Date.now()};
  if(action==='inventory_check'&&event.target.name==='actual_qty'){
    record.observedAt=record.fields.actual_qty?new Date().toISOString():null;
  }
  activeDraft=record;
  draftVault.save(record).then(()=>{
    if(activeDraft===record)draftStatus('Черновик сохранён на устройстве.');
  }).catch(error=>{
    if(activeDraft===record)draftStatus('Не удалось сохранить черновик. '+error.message);
  });
}

form.addEventListener('input',captureDraft);
form.addEventListener('change',captureDraft);

function statusRequest(requestIds){
  return liveRequest('./api/drafts/status',{request_ids:requestIds},AbortSignal.timeout(8000));
}

async function saveDraftReceipt(record){
  const receipt={id:record.id,action:record.action,requestId:record.requestId,status:'sent',updatedAt:Date.now()};
  if(activeDraft?.id===record.id)activeDraft=null;
  try{await draftVault.save(receipt)}
  catch{draftStatus('Сервер принял запись. Статус черновика обновится после повторной сверки.');return}
  draftStatus('Принято сервером.');
}

async function transmitDraft(record,payload){
  if(record.status==='pending'){
    const response=await statusRequest([record.requestId]);
    const remote=response.statuses[record.requestId];
    if(remote==='done'){
      await saveDraftReceipt(record);
      return {message:'Запись уже принята сервером.'};
    }
    if(remote!=='missing')throw Error('Сервер ещё не подтвердил результат. Проверьте статус позже.');
    payload=record.payload;
  }else{
    record={...record,payload,requestId:payload.request_id,status:'pending',updatedAt:Date.now()};
    if(activeDraft?.id===record.id){activeDraft=record;lockDraftForm(true)}
    try{await draftVault.save(record)}
    catch(error){draftStatus('Черновик сохранён только в открытой форме. '+error.message)}
  }
  try{
    const result=await liveRequest('./api/action',payload,AbortSignal.timeout(15000));
    await saveDraftReceipt(record);
    return result;
  }catch(error){
    if([400,403,413].includes(error.status)){
      const editable={id:record.id,action:record.action,fields:record.fields,observedAt:record.observedAt,
        status:'editing',updatedAt:Date.now()};
      if(activeDraft?.id===record.id){activeDraft=editable;lockDraftForm(false)}
      try{await draftVault.save(editable,{allowEditing:true})}catch{}
    }else{
      draftStatus('Отправка не подтверждена. Проверьте статус в разделе «Черновики».');
      if(!error.status)throw Error('Связь прервалась. Проверьте статус запроса перед повтором.');
    }
    throw error;
  }
}

async function sendPayload(payload){
  const {request_id,...fieldsForRetry}=payload;
  const signature=JSON.stringify(fieldsForRetry);
  const generation=actionGeneration;
  let result;
  if(draftVault&&DRAFT_FIELDS[payload.action]){
    if(activeDraft?.status==='pending'){
      result=await transmitDraft(activeDraft,activeDraft.payload);
    }else{
      const record={...editingDraft(payload.action),fields:draftFormValues(payload.action,form),updatedAt:Date.now()};
      if(payload.action==='inventory_check'&&!payload.checked_at){
        payload.checked_at=record.observedAt||new Date().toISOString();
      }
      activeDraft=record;
      result=await transmitDraft(record,payload);
    }
  }else{
    if(pendingAction?.signature===signature)payload.request_id=pendingAction.requestId;
    pendingAction={signature,requestId:payload.request_id};
    result=await liveRequest('./api/action',payload);
    pendingAction=null;
  }
  if(generation!==actionGeneration||document.querySelector('#form-view').classList.contains('hidden'))return;
  if(['inventory_check','inventory_bind_barcode','inventory_schedule_recheck','inventory_confirm_recheck'].includes(payload.action)){
    showView('inventory');
    await showInventoryDetail(Number(payload.line_id));
  }
  if(payload.action==='task'&&payload.incident_id)await showToday();
  if(payload.action==='employee_add'&&previousView==='team')await showTeam();
  notice.textContent=result.message;
  if(draftVault&&DRAFT_FIELDS[payload.action]){
    lockDraftForm(false);
    submit.classList.add('hidden');
  }
  if(payload.action==='communication'){
    const copy=document.createElement('button');
    copy.type='button';
    copy.className='back-button';
    copy.textContent='Скопировать текст';
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(payload.content);notice.textContent='Текст скопирован.'}
      catch{notice.textContent='Выделите и скопируйте текст в форме.'}
    };
    fields.querySelector('[data-copy-draft]')?.remove();
    copy.dataset.copyDraft='';
    fields.append(copy);
  }
}
let draftViewGeneration=0;
async function showDrafts(){
  const generation=++draftViewGeneration;
  const list=document.querySelector('#draft-list');
  showView('drafts');
  if(!draftVault){list.textContent='Хранилище черновиков недоступно в этом сеансе.';return}
  list.textContent='Проверяем черновики…';
  try{
    const data=await draftVault.list();
    const waiting=data.entries.filter(record=>record.status==='pending');
    let remote={};
    if(waiting.length){
      try{remote=(await statusRequest(waiting.map(entry=>entry.requestId))).statuses}catch{}
    }
    if(generation!==draftViewGeneration)return;
    list.innerHTML=data.unreadable?'<p class="hint">Часть черновиков пока не удалось открыть.</p>':'';
    for(const entry of data.entries){
      const state=remote[entry.requestId];
      if(entry.status==='pending'&&state==='done'){
        await saveDraftReceipt(entry);
        entry.status='sent';
        delete entry.fields;
      }
      const detail=entry.fields?.title||entry.fields?.content||(
        entry.fields?.line_id?`Позиция №${entry.fields.line_id}`:''
      );
      const description=entry.status==='sent'?'Принято сервером':entry.status==='editing'?'Черновик на устройстве':
        state==='missing'?'Сервер пока не получил запрос':state==='processing'?'Сервер проверяет результат':'Статус отправки пока неизвестен';
      const card=document.createElement('article');
      card.className='item-card';
      card.innerHTML=`<div class="item-head"><strong>${escapeHtml(DRAFT_TITLES[entry.action]||'Запись')}</strong>
        <span>${escapeHtml(description)}</span></div>
        ${detail?`<p>${escapeHtml(detail.slice(0,120))}</p>`:''}
        <p class="hint">${escapeHtml(new Date(entry.updatedAt).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}))}</p>
        <div class="page-actions"></div>`;
      const actions=card.querySelector('.page-actions');
      const button=(label,action)=>{
        const element=document.createElement('button');
        element.type='button';
        element.textContent=label;
        element.onclick=async()=>{
          element.disabled=true;
          try{await action()}catch(error){notice.textContent=error.message}
          finally{element.disabled=false}
        };
        actions.append(element);
      };
      if(entry.status==='editing')button('Продолжить',async()=>{
        await openAction(entry.action,null,entry.fields||{},{resumeDraft:true});
        activeDraft=entry;
        draftStatus('Черновик восстановлен.');
      });
      if(entry.status==='pending'&&state==='missing')button('Повторить отправку',async()=>{
        const result=await transmitDraft(entry,entry.payload);
        notice.textContent=result.message;
        await showDrafts();
      });
      if(entry.status==='editing'||entry.status==='sent')button('Убрать',async()=>{
        await draftVault.remove(entry.id);
        await showDrafts();
      });
      list.append(card);
    }
    if(!data.entries.length&&!data.unreadable)list.innerHTML='<div class="guide-card">Черновиков пока нет.</div>';
  }catch(error){if(generation===draftViewGeneration)list.textContent=error.message}
}
form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!liveMode||submit.disabled||submit.classList.contains('hidden'))return;
  submit.disabled=true;
  (async()=>{
    try{
      const action=actionSelect.value;
      if(activeDraft?.status==='pending'){
        await sendPayload(activeDraft.payload);
        return;
      }
      if(action==='inventory_find'){
        showView('inventory');await showInventory('all',String(new FormData(form).get('query')||'').trim(),1);
      }else if(action==='inventory_barcode')await lookupBarcode(String(new FormData(form).get('code')||'').trim());
      else if(action==='import_help')await importFile();
      else if(action==='inventory_scan')await recognizeInventoryScan();
      else if(action==='summary'){
        const data=await liveRequest('./api/summary',{kind:new FormData(form).get('kind')});
        const result=document.querySelector('#summary-result');
        result.textContent=data.text;
        result.classList.remove('hidden');
      }else await sendPayload(payloadFor(action,new FormData(form)));
    }catch(error){notice.textContent=error.message;notice.scrollIntoView({behavior:'smooth'})}
    finally{submit.disabled=false}
  })();
});
form.addEventListener('change',event=>{
  if(actionSelect.value==='inventory_scan'&&['page','file'].includes(event.target.name)){
    document.querySelector('#scan-review')?.replaceChildren();
    if(event.target.name==='file'){
      const input=form.elements.namedItem('page');
      input.value=1;
      input.max=30;
      document.querySelector('#scan-page').hidden=!/\.pdf$/i.test(event.target.files[0]?.name||'');
    }
  }
  if(actionSelect.value==='import_help'&&event.target.name==='file'&&uploadPreview){
    uploadPreview=null;
    document.querySelector('#upload-preview')?.replaceChildren();
    submit.textContent='Проверить файл';
  }else if(actionSelect.value==='import_help'&&uploadPreview?.reviewKey){
    uploadPreview.reviewKey=null;
    document.querySelector('#import-row-review')?.replaceChildren();
    submit.textContent='Проверить строки';
  }
});
async function init(){
  if(insideTelegram){tg.ready();tg.expand()}
  actionSelect.innerHTML=actions.map(([key,title])=>`<option value="${key}">${escapeHtml(title)}</option>`).join('');
  const card=(key,kind)=>{const title=actions.find(([id])=>id===key)?.[1]||key;const [symbol,hint]=actionInfo[key]||['•','Открыть форму'];return kind==='quick'?`<button class="quick-card" type="button" data-action="${key}"><span class="symbol" aria-hidden="true">${symbol}</span><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(hint)}</small></span></button>`:`<button class="list-action" type="button" data-action="${key}"><span class="symbol" aria-hidden="true">${symbol}</span><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(hint)}</small></span><span class="arrow" aria-hidden="true">›</span></button>`};
  document.querySelector('#quick-actions').innerHTML=quickKeys.map(key=>card(key,'quick')).join('');
  document.querySelector('#action-list').innerHTML=actions.filter(([key])=>!quickKeys.includes(key)).map(([key])=>card(key,'quick')).join('');
  await connectMiniApp();
}

async function connectMiniApp(){
  const gate=document.querySelector('#connection-view');
  const retry=document.querySelector('#retry-connection');
  if(retry.disabled)return;
  retry.disabled=true;
  notice.textContent='Подключаем домашний компьютер…';
  try{
    const options={cache:'no-store',signal:AbortSignal.timeout(8000)};
    const health=await fetch('./api/health',options);
    if(!health.ok||(await health.json()).live!==true){
      throw Error('Это старый адрес KC Control. Закройте окно, отправьте боту /start и нажмите «Открыть KC Control» в новом сообщении.');
    }
    if(!initData)throw Error('Закройте это окно и откройте KC Control синей кнопкой меню Telegram.');
    const access=await liveRequest('./api/access',{},options.signal);
    if(access.role==='staff'){
      staffMode=true;
      gate.classList.add('hidden');
      notice.textContent='';
      showView('staff');
      await showStaffTasks();
      return;
    }
    document.querySelector('[data-open-team]').hidden=!access.team;
    const state=await liveRequest('./api/state');
    const response=await fetch('./schema.json',options);
    if(!response.ok)throw Error('Не удалось загрузить список проверок');
    schema=await response.json();
    liveMode=true;
    try {
      draftVault=await openDraftVault(await liveRequest('./api/drafts/session',{},AbortSignal.timeout(6000)));
    }catch{draftVault=null}
    gate.classList.add('hidden');
    document.querySelector('.bottom-nav').classList.remove('hidden');
    showView('home');
    await loadInventoryState(state);
  }catch(error){
    notice.textContent=error.name==='TimeoutError'||error instanceof TypeError
      ? 'Нет связи с домашним компьютером. Проверьте подключение к частной сети.'
      : error.message;
  }finally{retry.disabled=false}
}
document.querySelector('#retry-connection').addEventListener('click',connectMiniApp);
actionSelect.addEventListener('change',render);
function showView(view){if(view!=='form')stopBarcodeCamera();for(const id of ['home','inventory','form','guide','operations','today','updates','drafts','team','staff'])document.querySelector(`#${id}-view`).classList.toggle('hidden',id!==view);document.querySelectorAll('.bottom-nav button').forEach(button=>button.classList.toggle('active',button.dataset.view===view));window.scrollTo({top:0,behavior:'instant'})}
let actionGeneration=0;
async function openAction(key,line=null,preset={},options={}){
  stopBarcodeCamera();
  activeDraft=null;
  draftStatus(DRAFT_FIELDS[key]&&!draftVault?'Черновики в этом сеансе недоступны.':'');
  const generation=++actionGeneration;
  previousView=['inventory','today','operations','updates','drafts','team'].find(view=>!document.querySelector(`#${view}-view`).classList.contains('hidden'))||'home';
  if(key==='import_help'){uploadPreview=null;reviewedScan=null;}
  const contextualTitles={inventory_bind_barcode:'Указать штрихкод',
    inventory_schedule_recheck:'Повторная проверка',inventory_confirm_recheck:'Подтверждение устранения'};
  if(contextualTitles[key]&&!Array.from(actionSelect.options).some(option=>option.value===key)){
    actionSelect.add(new Option(contextualTitles[key],key));
  }
  actionSelect.value=key;
  document.querySelector('#action-title').textContent=actionSelect.selectedOptions[0]?.textContent||'Действие';
  document.querySelector('#action-subtitle').textContent=actionInfo[key]?.[1]||'Проверьте данные перед сохранением.';
  showView('form');
  if(directoryActions.has(key)||key==='reserve_review'){
    fields.textContent='Загружаем список…';
    submit.disabled=true;
    try{
      if(key==='reserve_review'){
        const result=await liveRequest('./api/reserves');
        if(generation!==actionGeneration)return;
        reserveChoices=result.rows;
      }else{
        const result=await liveRequest('./api/directory',{},AbortSignal.timeout(6000));
        if(generation!==actionGeneration)return;
        directories=result;
      }
    }catch(error){
      if(generation!==actionGeneration)return;
      if(!options.resumeDraft){fields.textContent=error.message;return}
    }
  }
  submit.disabled=false;
  render();
  if(line&&key==='inventory_check'){
    form.elements.namedItem('line_id').value=line.dataset.checkId;
    form.elements.namedItem('expected_qty').placeholder=line.dataset.expected;
    if(line.hasAttribute('data-match'))form.elements.namedItem('actual_qty').value=line.dataset.expected;
  }
  for(const [name,value] of Object.entries(preset)){
    const field=form.elements.namedItem(name);
    if(field){
      if(field.tagName==='SELECT'&&value&&!Array.from(field.options).some(option=>option.value===String(value))){
        field.add(new Option('Запись №'+Number(value),value));
      }
      field.value=value;
    }
    else{
      const input=document.createElement('input');
      input.type='hidden';input.name=name;input.value=value;
      fields.append(input);
    }
  }
  if(key==='task'&&preset.incident_id){
    const context=document.createElement('p');
    context.className='hint';context.textContent=`Связь с отклонением №${preset.incident_id}`;
    fields.prepend(context);
  }
}
document.addEventListener('click',event=>{
  if(event.target.closest('[data-open-team]')&&liveMode){showTeam();return}
  if(event.target.closest('[data-team-home]')&&liveMode){showView('home');return}
  if(event.target.closest('[data-staff-refresh]')&&staffMode){showStaffTasks();return}
  if(event.target.closest('[data-open-drafts]')&&liveMode){showDrafts();return}
  if(event.target.closest('[data-open-updates]')&&liveMode){showUpdatesIndex();return}
  if(event.target.closest('[data-open-today]')&&liveMode){showToday();return}
  const bindBarcode=event.target.closest('[data-bind-barcode]');
  if(bindBarcode){openAction('inventory_bind_barcode',null,{line_id:bindBarcode.dataset.bindBarcode});return}
  const linkedTask=event.target.closest('[data-incident-task]');
  if(linkedTask){openAction('task',null,{incident_id:linkedTask.dataset.incidentTask,title:linkedTask.dataset.taskTitle,priority:'P1'});return}
  const communication=event.target.closest('[data-incident-communication]');
  if(communication){openAction('communication',null,{incident_id:communication.dataset.incidentCommunication});return}
  const detail=event.target.closest('[data-detail-id]');if(detail){showInventoryDetail(Number(detail.dataset.detailId));return}
  if(event.target.closest('[data-back-list]')){showInventory(currentInventory.group,currentInventory.search,currentInventory.page);return}
  if(event.target.closest('[data-issues-back]')){showInventory('all','',1);return}
  const check=event.target.closest('[data-check-id]');if(check){openAction('inventory_check',check);return}
  const paging=event.target.closest('[data-page]');if(paging){showInventory(currentInventory.group,currentInventory.search,currentInventory.page+(paging.dataset.page==='next'?1:-1));return}
  const command=event.target.closest('[data-send-action]');
  if(command&&liveMode){const groups={inventory_list:'all',inventory_attention:'attention',inventory_pending:'pending',inventory_errors:'error',inventory_product_match:'product_match',inventory_import_issues:'import_issues'};showView('inventory');showInventory(groups[command.dataset.sendAction]||'all','',1);return}
  const operation=event.target.closest('[data-operation]');
  if(operation&&liveMode){showOperations(operation.dataset.operation);return;}
  const action=event.target.closest('[data-action]');if(action&&liveMode)openAction(action.dataset.action)
});
document.querySelector('#back-home').addEventListener('click',()=>showView(previousView));
document.querySelectorAll('.bottom-nav button').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.view==='guide'||button.dataset.view==='inventory')showView(button.dataset.view);else{showView('home');if(button.dataset.view==='actions'){button.classList.add('active');document.querySelector('.bottom-nav button[data-view="home"]').classList.remove('active');document.querySelector('#action-list').scrollIntoView({behavior:'smooth'})}}}));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBarcodeCamera()});
init();
