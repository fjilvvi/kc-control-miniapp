function recheckLocalDate(value) {
  const date = value ? new Date(value) : new Date(Date.now() + 30 * 60 * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function renderRecheckPanel(data, escapeValue) {
  const open = data.incident && !['resolved','closed_without_fix'].includes(data.incident.status);
  if (!open) return '';
  const line = Number(data.line.id);
  if (!data.recheck) {
    return `<div class="page-actions actions"><button class="btn back-button" type="button" data-recheck-schedule="${line}">Назначить повторную проверку</button></div>`;
  }
  const plan = data.recheck;
  const due = new Date(plan.due_at).toLocaleString('ru-RU', {dateStyle:'short',timeStyle:'short'});
  const finish = plan.evidence ? `<button class="btn primary back-button" type="button"
       data-recheck-confirm="${line}">Подтвердить устранение</button>` : '';
  return `<section class="recheck-panel">
    <strong>Повторная проверка</strong><p>${escapeValue(due)} · ${escapeValue(plan.assignee)}</p>
    <p class="hint">${escapeValue(plan.reason)}</p>
    <div class="actions page-actions">${finish}<button class="btn back-button" type="button"
      data-recheck-schedule="${line}">Изменить срок или исполнителя</button></div>
  </section>`;
}
