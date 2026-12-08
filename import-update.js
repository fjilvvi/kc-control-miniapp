function updateReviewCount(counts) {
  return counts.new_risks + counts.recurrences + counts.changed_risks;
}

function updateRollup(counts) {
  return [
    counts.new_risks ? `новые отклонения: ${counts.new_risks}` : '',
    counts.recurrences ? `повторились: ${counts.recurrences}` : '',
    counts.changed_risks ? `изменились с риском: ${counts.changed_risks}` : '',
    counts.missing_at_risk ? `не найдены с открытым отклонением: ${counts.missing_at_risk}` : ''
  ].filter(Boolean).join(' · ');
}

function renderUpdateDetails(data, escapeValue) {
  const reason = {first:'Это первая выгрузка для этой области.',
    different_fields:'Состав сопоставленных полей изменился. Сравнение строк недоступно.'};
  const events = {detected:'Новое отклонение', recurrence:'Появилось снова', seen_again:'Запись изменилась, риск сохраняется',
    missing:'Запись отсутствует в новой полной выгрузке'};
  const severity = {critical:'Критично',high:'Высокий риск',medium:'Средний риск',low:'Низкий риск'};
  const missing = data.counts.missing;
  const status = reason[data.comparison] || (!data.complete ? 'Выгрузка частичная. Отсутствие записей не оценивается.' : '');
  const cards = data.rows.map(item => `<article class="item-card update-item">
      <div class="item-head"><strong>${escapeValue(item.title || (item.incident_id ? 'Есть открытое отклонение' : 'Запись из прошлого снимка'))}</strong>
        ${item.severity ? `<span>${escapeValue(severity[item.severity] || item.severity)}</span>` : ''}</div>
      <p>${escapeValue(events[item.event])}${item.reference ? ` · ${escapeValue(item.reference)}` : ` · строка архива №${Number(item.row_id)}`}</p>
      ${item.incident_id ? `<button type="button" class="btn back-button" data-update-incident="${Number(item.incident_id)}">Открыть отклонение</button>` : ''}
    </article>`).join('');
  return `<p class="hint">Выгрузка №${Number(data.batch_id)} · ${escapeValue(data.scope==='all'?'Общая область':data.scope)}</p>
    ${status ? `<p class="hint">${escapeValue(status)}</p>` : ''}
    <div class="actions page-actions">
      <button type="button" class="btn" aria-pressed="${data.group==='review'}" data-update-group="review">Проверить · ${updateReviewCount(data.counts)}</button>
      ${missing===null?'':`<button type="button" class="btn" aria-pressed="${data.group==='missing'}" data-update-group="missing">Не найдены · ${missing}</button>`}
    </div>
    ${data.group==='missing'?'<p class="hint">Открытые отклонения показаны первыми. Отсутствие строки само по себе не подтверждает устранение.</p>':''}
    <div class="section">${cards||'<p class="hint">Записей в этой группе нет.</p>'}</div>
    <div class="actions page-actions">
      ${data.page>1?'<button type="button" class="btn" data-update-page="prev">← Назад</button>':''}
      ${data.page*data.page_size<data.total?'<button type="button" class="btn" data-update-page="next">Далее →</button>':''}
    </div>`;
}
