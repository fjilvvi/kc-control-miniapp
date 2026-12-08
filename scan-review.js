function escapeScanCell(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function renderScanReview(container, result, filename, onConfirm) {
  container.innerHTML = `
    <section class="section">
      <h3>Сверьте с оригиналом</h3>
      <p class="hint">Проверьте шапку, артикулы, количества и сроки. Пустые и сомнительные ячейки выделены.</p>
      <details class="section" open><summary>Фрагмент оригинала</summary>
        <img class="scan-original" alt="Исходная таблица на выбранной странице">
      </details>
      <div class="table-wrap section"><table class="table scan-grid"><tbody>
      ${result.rows.map((row, i) => `<tr><th scope="row">${i ? i : 'Шапка'}</th>${row.map((cell, j) => `
        <td><input aria-label="${i ? 'Строка ' + i : 'Заголовок'}, колонка ${j + 1}${cell.review ? ', проверьте по оригиналу' : ''}"
          ${cell.review ? 'class="scan-uncertain" title="Проверьте по оригиналу" placeholder="Проверьте"' : ''}
          value="${escapeScanCell(cell.value)}"></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <label class="field section"><span><input type="checkbox" id="scan-checked"> Я сверил таблицу со страницей ${result.page}</span></label>
      <div class="form-actions"><button class="btn primary" id="scan-next" type="button" disabled>Перейти к импорту</button></div>
    </section>`;
  container.querySelector('img').src = `data:image/png;base64,${result.image}`;
  const confirmed = container.querySelector('#scan-checked');
  const next = container.querySelector('#scan-next');
  confirmed.onchange = () => { next.disabled = !confirmed.checked; };
  container.querySelector('.scan-grid').oninput = () => {
    confirmed.checked = false;
    next.disabled = true;
  };
  next.onclick = () => {
    const quote = value => '"' + value.replaceAll('"', '""') + '"';
    const rows = [...container.querySelectorAll('tr')].map(row =>
      [...row.querySelectorAll('input')].map(input => quote(input.value)).join('\t'));
    const file = new File([rows.join('\n') + '\n'], `${filename} - стр. ${result.page} (OCR).tsv`,
      {type: 'text/tab-separated-values'});
    onConfirm(file);
  };
}
