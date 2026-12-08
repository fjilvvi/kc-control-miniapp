const productMatchStatus={
  automatic:'Сопоставлено по артикулу или штрихкоду',
  confirmed:'Сохранённая связь',
  suggested:'Совпадает название, нужно подтвердить',
  ambiguous:'Найдено несколько совпадений или конфликт кодов',
  unmatched:'Товар в остатках не найден',
  stale:'Сохранённый артикул отсутствует в свежих остатках',
  needs_lot:'Партия не сопоставлена однозначно',
  unit_mismatch:'Единицы измерения расходятся',
  unit_unknown:'В остатках не указана единица измерения',
  quantity_unknown:'Количество в остатках не указано',
  code_conflict:'Артикул или штрихкод противоречит исходной строке'
};

function renderProductMatch(match, escapeValue, search) {
  if (!match?.batch_id) return '';
  const candidates = match.candidates.map(item => `<div class="reconciliation-source">
    <strong>${escapeValue(item.label)}</strong>
    <span>${escapeValue(item.product_id)}${item.brand?' · '+escapeValue(item.brand):''}${item.unit?' · '+escapeValue(item.unit):''}</span>
    ${item.row_id
      ? `<div class="page-actions"><button type="button" data-confirm-product="${Number(item.row_id)}">Подтвердить товар</button></div>`
      : `<small>${escapeValue(productMatchStatus[item.status]||'Требуется проверка')}</small>`}
    </div>`).join('');
  const needsReview = !['automatic','confirmed'].includes(match.status);
  return `<div class="guide-card"><strong>${escapeValue(productMatchStatus[match.status])}</strong>
    ${match.product_id?`<p>Артикул в остатках ${escapeValue(match.product_id)}</p>`:''}
    ${candidates}
    ${needsReview?`<form data-product-search><label class="field"><span>Поиск в остатках этого склада</span>
      <input type="search" name="query" maxlength="160" required value="${escapeValue(search)}" placeholder="Артикул или название"></label>
      <div class="page-actions"><button type="submit">Найти товар</button></div></form>`:''}
    ${search&&!candidates?`<p>По запросу «${escapeValue(search)}» ничего не найдено.</p>`:''}
    ${match.saved_product_id?`<div class="page-actions"><button type="button" data-forget-product>Удалить сохранённую связь</button></div>`:''}
    ${needsReview||match.saved_product_id?`<p class="hint">Связь применяется в сверке и следующих загрузках этого склада. Учётное количество в уже загруженном списке сохраняется.</p>`:''}
    <p data-product-notice role="status" hidden></p></div>`;
}

function renderReconciliation(model, escapeValue, search='') {
  if (!model) return '';
  const labels = {
    stock: 'Остаток', reserves: 'Резервы по выгрузке',
    movements_in: 'Входящие перемещения', movements_out: 'Исходящие перемещения'
  };
  const statuses = {
    no_snapshot: 'Выгрузки для этой области пока нет',
    no_match: 'Позиция в выгрузке не найдена',
    needs_lot: 'Партия не сопоставлена однозначно',
    ambiguous: 'Несколько строк или конфликт кодов',
    suggested: 'Нужно подтвердить товар',
    unit_mismatch: 'Единицы измерения расходятся',
    unit_unknown: 'В выгрузке не указана единица измерения',
    quantity_unknown: 'Количества нельзя надёжно суммировать'
  };
  const options = model.options?.length
    ? `<label class="field reconciliation-picker"><span>Область для этой сверки</span><select data-reconciliation-scope>
        <option value="">Выберите склад</option>${model.options.map(scope =>
          `<option value="${escapeValue(scope)}"${scope === model.scope ? ' selected' : ''}>${escapeValue(scope)}</option>`).join('')}
       </select></label>`
    : '';
  const sources = model.sources.map(source => {
    let value = statuses[source.status] || '';
    if (source.status === 'matched') {
      value = source.kind.startsWith('movements_')
        ? `Документов: ${source.document_count} · строк: ${source.line_count}`
        : `${source.quantity} ${source.unit_unconfirmed ? '· ед. в выгрузке не указана' : source.unit}`;
    }
    const date = source.imported_at
      ? new Date(source.imported_at).toLocaleString('ru-RU', {dateStyle:'short',timeStyle:'short'})
      : '';
    return `<div class="reconciliation-source"><strong>${escapeValue(labels[source.kind])}</strong>
      <span>${escapeValue(value)}${source.unknown_lot ? ` · строк без партии: ${source.unknown_lot}` : ''}</span>
      ${date ? `<small>Загружено ${escapeValue(date)} · ${source.complete ? 'полная' : 'частичная'} выгрузка</small>` : ''}</div>`;
  }).join('');
  return `<section class="reconciliation">
    ${model.hint ? `<p class="hint">${escapeValue(model.hint)}</p>` : ''}
    ${options}
    ${sources ? `<details data-reconciliation-list${model.match?.batch_id?' open':''}><summary>Сверка с выгрузками · ${escapeValue(model.scope)}</summary>${renderProductMatch(model.match,escapeValue,search)}${sources}</details>` : ''}
  </section>`;
}
