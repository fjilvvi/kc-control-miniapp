function renderReconciliation(model, escapeValue) {
  if (!model) return '';
  const labels = {
    stock: 'Остаток', reserves: 'Резервы по выгрузке',
    movements_in: 'Входящие перемещения', movements_out: 'Исходящие перемещения'
  };
  const statuses = {
    no_snapshot: 'Выгрузки для этой области пока нет',
    no_match: 'Позиция в выгрузке не найдена',
    needs_lot: 'Партия не сопоставлена однозначно',
    ambiguous: 'Несколько строк остатков для одной позиции',
    unit_mismatch: 'Единицы измерения расходятся',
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
    ${sources ? `<details data-reconciliation-list><summary>Сверка с выгрузками · ${escapeValue(model.scope)}</summary>${sources}</details>` : ''}
  </section>`;
}
