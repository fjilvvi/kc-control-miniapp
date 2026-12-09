async function showTeam(){
  const box=document.querySelector('#team-members');
  showView('team');
  box.textContent='Загружаем сотрудников…';
  try{
    const data=await liveRequest('./api/team');
    const labels={linked:'Доступ активен',invited:'Приглашение выдано',unlinked:'Доступа нет'};
    box.innerHTML=data.members.map(member=>`<article class="item-card">
      <div class="item-head"><strong>${escapeHtml(member.alias)}</strong><span>${labels[member.access]}</span></div>
      <p>${escapeHtml(member.role)}</p>
      <div class="page-actions">
        ${member.access!=='linked'?`<button type="button" data-invite="${Number(member.id)}">${member.access==='invited'?'Новое приглашение':'Пригласить'}</button>`:''}
        ${member.access!=='unlinked'?`<button type="button" data-revoke="${Number(member.id)}">Закрыть доступ</button>`:''}
      </div>
      <p role="status" hidden></p>
      <div data-invite-result hidden></div></article>`).join('')
      ||'<div class="guide-card"><p>Добавьте сотрудника, чтобы создать приглашение.</p></div>';
    box.querySelectorAll('[data-invite],[data-revoke]').forEach(button=>{
      button.onclick=()=>changeTeamAccess(button);
    });
  }catch(error){box.textContent=error.message}
}

async function changeTeamAccess(button){
  const article=button.closest('article');
  const status=article.querySelector('[role=status]');
  const invite=button.hasAttribute('data-invite');
  if(!invite&&!window.confirm('Закрыть доступ сотрудника и отменить приглашение?'))return;
  button.disabled=true;
  try{
    const response=await liveRequest(invite?'./api/team/invite':'./api/team/revoke',{
      employee_id:Number(invite?button.dataset.invite:button.dataset.revoke)
    });
    if(!invite){
      await showTeam();
      return;
    }
    const result=article.querySelector('[data-invite-result]');
    result.innerHTML=`<label class="field"><span>Одноразовая ссылка действует 24 часа</span>
      <input type="text" readonly value="${escapeHtml(response.url)}"></label>
      <div class="page-actions"><button type="button">Скопировать ссылку</button>
      <button type="button" data-cancel-invite>Отменить приглашение</button></div>`;
    result.hidden=false;
    result.querySelector('button').onclick=async()=>{
      const input=result.querySelector('input');
      try{
        await navigator.clipboard.writeText(input.value);
        status.textContent='Ссылка скопирована. Отправьте её этому сотруднику в личном чате.';
      }catch{
        input.focus();
        input.select();
        status.textContent='Скопируйте выделенную ссылку.';
      }
      status.hidden=false;
    };
    const cancel=result.querySelector('[data-cancel-invite]');
    cancel.dataset.revoke=button.dataset.invite;
    cancel.onclick=()=>changeTeamAccess(cancel);
  }catch(error){
    status.hidden=false;
    status.textContent=error.message;
  }finally{button.disabled=false}
}

async function showStaffTasks(){
  const box=document.querySelector('#staff-tasks');
  box.textContent='Загружаем задачи…';
  try{
    const data=await liveRequest('./api/staff/tasks');
    document.querySelector('#staff-alias').textContent=data.alias;
    box.innerHTML=data.tasks.map(task=>`<article class="item-card">
      <div class="item-head"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(task.priority)}</span></div>
      ${task.due_at?`<p>Срок ${escapeHtml(new Date(task.due_at).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}))}</p>`:''}
      ${task.description?`<p>${escapeHtml(task.description)}</p>`:''}
      <form data-staff-task="${Number(task.id)}">
        <label class="field"><span>Результат</span><textarea rows="2" maxlength="1000" required placeholder="Что сделано"></textarea></label>
        <div class="page-actions"><button type="submit">Сохранить результат</button></div>
        <p role="status" hidden></p>
      </form></article>`).join('')||'<div class="guide-card"><p>Открытых задач пока нет.</p></div>';
    box.querySelectorAll('[data-staff-task]').forEach(form=>{
      form.onsubmit=async event=>{
        event.preventDefault();
        const status=form.querySelector('[role=status]');
        const button=form.querySelector('button');
        button.disabled=true;
        try{
          await liveRequest('./api/staff/complete',{task_id:Number(form.dataset.staffTask),result:form.querySelector('textarea').value});
          document.querySelector('#notice').textContent='Результат сохранён.';
          await showStaffTasks();
        }catch(error){
          status.hidden=false;
          status.textContent=error.message;
          button.disabled=false;
        }
      };
    });
  }catch(error){box.textContent=error.message}
}
