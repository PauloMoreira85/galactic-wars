// Os controles e as permissões vêm do phpBB. Sem JS o editor original continua disponível.
(() => {
  const links = document.querySelector('#nav-main .gw-links');
  const more = document.querySelector('#quick-links .dropdown-contents');
  if (links && more) {
    const trigger = document.querySelector('#quick-links > a span');
    if (trigger) trigger.textContent = 'Mais';
    const urls = new Set(Array.from(links.querySelectorAll('a'), a => a.href));
    more.querySelectorAll('a').forEach(a => {
      if (urls.has(a.href)) a.closest('li')?.remove();
    });
    const faq = document.querySelector('#nav-main > li > a[rel="help"]');
    if (faq) more.append(faq.parentElement);
    more.querySelectorAll('.separator').forEach(li => {
      if (!li.previousElementSibling || !li.nextElementSibling || li.previousElementSibling.matches('.separator')) li.remove();
    });
    const current = new URLSearchParams(location.search).get('search_id');
    if (current && document.body.classList.contains('section-search')) {
      for (const a of links.querySelectorAll('a')) {
        if (new URL(a.href).searchParams.get('search_id') === current) a.setAttribute('aria-current', 'page');
      }
    }
  }

  // O phpBB pode criar a conta inicial sem fuso e rejeita o formulário sem ele.
  const style = document.querySelector('#ucp #user_style');
  const timezone = document.querySelector('#ucp #timezone');
  if (style && timezone && !timezone.value) {
    const hint = document.createElement('p');
    hint.textContent = 'Para salvar o tema, selecione também o seu fuso horário abaixo.';
    style.after(hint);
    const updateHint = () => { hint.hidden = Boolean(timezone.value); };
    timezone.addEventListener('change', updateHint);
    document.getElementById('tz_date')?.addEventListener('change', () => setTimeout(updateHint, 0));
    window.addEventListener('load', updateHint);
  }

  const toolbar = document.getElementById('format-buttons');
  if (toolbar) {
    const extra = Array.from(toolbar.children).filter(el =>
      el.matches('button,select') && !el.matches('.bbcode-b,.bbcode-i,.bbcode-quote,.bbcode-img,.bbcode-url'));
    if (extra.length) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'button gw-toggle';
      toggle.setAttribute('aria-controls', 'gw-format');
      const panel = document.createElement('div');
      panel.id = 'gw-format';
      panel.append(...extra);
      toolbar.append(toggle, panel);
      const show = open => {
        if (!open && panel.contains(document.activeElement)) toggle.focus();
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? 'Menos opções' : 'Mais opções';
        panel.hidden = !open;
      };
      show(false);
      toggle.addEventListener('click', () => show(panel.hidden));
    }
  }

  function fold(element, title) {
    if (!element || element.querySelector('.error, [aria-invalid="true"]')) return;
    const details = document.createElement('details');
    details.className = 'gw-fold';
    const summary = document.createElement('summary');
    summary.textContent = title;
    element.before(details);
    details.append(summary, element);
  }
  fold(document.querySelector('#options-panel > .inner'), 'Opções avançadas da publicação');
  const message = document.querySelector('#postingbox #message-box');
  const smilies = document.querySelector('#postingbox #smiley-box');
  if (message && smilies && smilies.querySelector('img,.bbcode-status')) {
    const icons = document.querySelector('#postingbox input[name="icon"]')?.closest('dl');
    if (icons) smilies.prepend(icons);
    message.after(smilies);
    fold(smilies, icons ? 'Ícones, emoticons e ajuda' : 'Emoticons e ajuda');
    message.classList.add('gw-message');
  }
})();
