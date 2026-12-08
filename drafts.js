/* Local drafts contain encrypted form fields, never uploaded files or a login token. */
const DRAFT_FIELDS = {
  inventory_check: ['line_id','actual_qty','expected_qty','expiry_date','verification_source','checked_by','checked_at','note'],
  task: ['title','priority','employee_id','due_at','incident_id'],
  communication: ['recipient','recipient_alias','incident_id','content','response','decision','next_action']
};
const DRAFT_TITLES = {inventory_check:'Проверка товара',task:'Задача',communication:'Замечание'};
const MAX_DRAFTS = 40;
const RECEIPT_LIFETIME = 7 * 86400 * 1000;

async function openDraftVault(session) {
  const prefix = `kc.drafts.v1.${session.namespace}.`;
  const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const base64 = value => btoa(String.fromCharCode(...new Uint8Array(value)));
  const key = await crypto.subtle.importKey('raw', bytes(session.key), 'AES-GCM', false, ['encrypt','decrypt']);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let writing = Promise.resolve();

  function localKeys() {
    return Object.keys(localStorage).filter(key => key.startsWith(prefix));
  }

  async function read(storageKey) {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!stored) return null;
    const clear = await crypto.subtle.decrypt(
      {name:'AES-GCM',iv:bytes(stored.iv),additionalData:encoder.encode(storageKey)}, key, bytes(stored.value)
    );
    return JSON.parse(decoder.decode(clear));
  }

  function serialize(operation) {
    const result = writing.then(operation);
    writing = result.catch(()=>{});
    return result;
  }

  const probe = prefix + 'probe';
  localStorage.setItem(probe, 'ok');
  localStorage.removeItem(probe);

  return {
    list: () => serialize(async()=>{
      const entries=[];
      let unreadable=0;
      for (const storageKey of localKeys()) {
        try {
          const record=await read(storageKey);
          if(!record)continue;
          if(record.status==='sent'&&Date.now()-record.updatedAt>RECEIPT_LIFETIME){
            localStorage.removeItem(storageKey);
          }else entries.push(record);
        }catch{unreadable++}
      }
      return {entries:entries.sort((a,b)=>b.updatedAt-a.updatedAt),unreadable};
    }),
    save: (record,{allowEditing=false}={}) => {
      const storageKey=prefix+record.id;
      const value=encoder.encode(JSON.stringify(record));
      if(value.length>24000)return Promise.reject(Error('Черновик слишком большой.'));
      return serialize(async()=>{
        const previous=await read(storageKey);
        if(previous?.status==='sent'&&record.status!=='sent')throw Error('Этот черновик уже принят сервером.');
        if(previous?.status==='pending'&&record.status==='editing'&&!allowEditing){
          throw Error('Сначала проверьте статус отправки черновика.');
        }
        if(!previous&&localKeys().length>=MAX_DRAFTS)throw Error('На устройстве уже 40 черновиков и квитанций.');
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const encrypted=await crypto.subtle.encrypt(
          {name:'AES-GCM',iv,additionalData:encoder.encode(storageKey)},key,value
        );
        localStorage.setItem(storageKey,JSON.stringify({iv:base64(iv),value:base64(encrypted)}));
      });
    },
    remove: id => serialize(async()=>{
      const storageKey=prefix+id;
      const record=await read(storageKey);
      if(record?.status==='pending')throw Error('Сначала проверьте статус отправки черновика.');
      localStorage.removeItem(storageKey);
    })
  };
}

function draftFormValues(action, form) {
  const entries = new FormData(form);
  return Object.fromEntries((DRAFT_FIELDS[action]||[])
    .filter(field=>typeof entries.get(field)==='string').map(field=>[field,entries.get(field)]));
}
