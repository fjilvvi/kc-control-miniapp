const publicKeyBase64 = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA3+9sc40dsEl6MEAD6pTPHEXlm5wRU86VQx9shPE2/6uVW7Efb6eits+rWoiyuGBo9dcgXd0NFDTWZ0v25RaFawsuwDvqCEEQ3XDf4fB6C2PT9RFnkrA5TMGspd64L6vIHqTC7xeQkgF/EnIBDkv1llX2wH+bcKeh71RCc97AgkBJkDIcvQ+yFW1WjD2vG3FACJ+wjWID8HPVx/+h8ct43qTnlA45LoH/PE+bm4IKr2TuoJ/xWuQQuWT9lUQQmiw2K3S+hzK6S+rXGZ8wiPPn/9GXYFB4Ysn4gi/yLgHa96HUy6qTUEeMkbS6mLFUDaDEN9c4FRPvdjkOlCnIM+IzQwIDAQAB';
const form = document.querySelector('#handoff');
const tokenField = document.querySelector('#token');
const result = document.querySelector('#result');
const ciphertextField = document.querySelector('#ciphertext');
const notice = document.querySelector('#notice');
const fromBase64 = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
form.addEventListener('submit', async event => {
  event.preventDefault();
  const token = tokenField.value.trim();
  if (!/^\d{6,15}:[A-Za-z0-9_-]{30,100}$/.test(token)) {
    notice.textContent = 'Проверьте формат токена BotFather.';
    return;
  }
  try {
    const key = await crypto.subtle.importKey('spki', fromBase64(publicKeyBase64), {name:'RSA-OAEP', hash:'SHA-256'}, false, ['encrypt']);
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({name:'RSA-OAEP'}, key, new TextEncoder().encode(token)));
    ciphertextField.value = 'KC1.' + btoa(String.fromCharCode(...encrypted));
    tokenField.value = '';
    result.classList.remove('hidden');
    notice.textContent = 'Готово. Токен очищен из поля. Скопируйте только зашифрованный текст.';
  } catch {
    notice.textContent = 'Шифрование не удалось. Откройте страницу в современном браузере через HTTPS.';
  }
});
document.querySelector('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(ciphertextField.value);
    notice.textContent = 'Зашифрованный текст скопирован.';
  } catch {
    ciphertextField.select();
    notice.textContent = 'Выделите и скопируйте зашифрованный текст вручную.';
  }
});
