const inventoryImportFields = {
  list_number:'№',product_id:'Товар / артикул',barcode:'Штрихкод',batch_code:'Партия / серия',
  label:'Наименование',brand:'Бренд',quantity:'База',actual_qty:'Факт',source_variance:'Отклонение',
  minor_damage:'Незначительная порча',major_damage:'Значительная порча',unit:'Единица',
  expiry_date:'Срок годности (ДД.ММ.ГГГГ)',zone:'Зона'
};

function renderInventoryImportIssues(box, data, saveIssue, refreshIssues){
  const issues=data.issues.map(issue=>`<article class="item-card">
    <strong>Строка ${Number(issue.source_row)} · ${escapeHtml(issue.values.label||issue.values.product_id||'Без названия')}</strong>
    <p>${escapeHtml(issue.error)}</p>
    <details><summary>Исправить строку</summary>
      <form data-import-issue="${Number(issue.id)}">
        ${Object.entries(inventoryImportFields).filter(([key])=>key in issue.values).map(([key,label])=>
          `<label class="field"><span>${escapeHtml(label)}</span>
            <input name="${key}" maxlength="1000" value="${escapeHtml(issue.values[key])}" ${key==='product_id'?'required':''}>
            ${issue.overflow_fields.includes(key)?'<small>В исходном файле значение длиннее. Уточните его.</small>':''}
          </label>`).join('')}
        <div class="page-actions"><button type="submit">Добавить в ревизию</button></div>
        <p data-row-notice role="status" hidden></p>
      </form>
    </details></article>`).join('');
  box.innerHTML=`<button type="button" class="back-button" data-issues-back>← К списку ревизии</button>
    <div class="live-summary"><strong>Строки импорта на исправление</strong><span>Осталось ${Number(data.total)}</span></div>
    ${issues||'<div class="guide-card"><p>Все строки разобраны.</p></div>'}
    <div class="page-actions">${data.page>1?'<button type="button" data-page="prev">← Назад</button>':''}
      ${10*data.page<data.total?'<button type="button" data-page="next">Далее →</button>':''}</div>`;
  box.querySelectorAll('[data-import-issue]').forEach(form=>{
    const issue=data.issues.find(item=>item.id===Number(form.dataset.importIssue));
    form.onsubmit=async event=>{
      event.preventDefault();
      const notice=form.querySelector('[data-row-notice]');
      const button=form.querySelector('button');
      const changes=Object.fromEntries([...new FormData(form)].filter(([key,value])=>
        issue.values[key]!==value||issue.overflow_fields.includes(key)));
      button.disabled=true;
      try{
        await saveIssue(issue.id,changes);
        if(form.isConnected)refreshIssues(Math.min(data.page,Math.max(1,Math.ceil((data.total-1)/10))));
      }catch(error){
        if(!form.isConnected)return;
        notice.hidden=false;
        notice.textContent=error.message;
        button.disabled=false;
      }
    };
  });
}
