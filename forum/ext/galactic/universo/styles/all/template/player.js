// Camada opcional para jogadores. Todos os links e campos pertencem ao phpBB.
(() => {
  function fold(nodes, title) {
    if (!nodes.length) return;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    details.className = 'gw-fold gw-secondary';
    summary.textContent = title;
    nodes[0].before(details);
    details.append(summary, ...nodes);
    details.addEventListener('invalid', () => { details.open = true; }, true);
  }

  function account() {
    const shortcuts = document.getElementById('gw-account');
    const title = document.querySelector('h2.ucp-title');
    const tabs = document.getElementById('tabs');
    const menu = document.getElementById('cp-menu');
    const active = document.querySelector('#navigation #active-subsection a');
    if (!shortcuts || !title || !menu || !tabs || !active) return;
    const mode = new URL(active.href).searchParams.get('mode');
    const selected = [...shortcuts.querySelectorAll('a')].find(a => a.dataset.mode === mode);
    if (selected) selected.setAttribute('aria-current', 'page');
    title.textContent = 'Minha conta';
    title.after(shortcuts);
    shortcuts.hidden = false;
    // O cálculo de largura das abas nativas falha quando o painel começa fechado.
    tabs.setAttribute('data-skip-responsive', 'true');
    if (mode === 'front') {
      const welcome = document.querySelector('#cp-main > .panel .inner > p:first-child');
      if (welcome && !welcome.querySelector('a') && !welcome.className) {
        welcome.textContent = 'Escolha o que quer atualizar. Em Mais opções você encontra assinatura, favoritos e rascunhos.';
      }
    }
    const toggle = shortcuts.querySelector('button');
    function show(expanded) {
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.lastChild.textContent = expanded ? 'Menos opções' : 'Mais opções';
      tabs.hidden = menu.hidden = !expanded;
      document.getElementById('cp-main').classList.toggle('gw-wide', !expanded);
      if (expanded) window.dispatchEvent(new Event('resize'));
    }
    toggle.addEventListener('click', () => show(menu.hidden));
    // Páginas secundárias continuam com a navegação completa aberta.
    show(!selected && mode !== 'front');

    const form = document.querySelector('#cp-main form#ucp');
    if (!form || form.querySelector('.error, [aria-invalid="true"]')) return;
    const save = form.querySelector('.submit-buttons [name="submit"]');
    if (save && selected) save.value = 'Salvar alterações';
    function groupFields(selector, label) {
      const rows = [...new Set(Array.from(form.querySelectorAll(selector), el => el.closest('dl')))]
        .filter(row => row && !row.querySelector('[required],[aria-required="true"]') &&
          !row.querySelector('dt')?.textContent.includes('*'));
      fold(rows, label);
    }
    if (mode === 'personal') {
      const style = form.querySelector('#user_style')?.closest('dl');
      if (style) style.parentElement.prepend(style);
      groupFields('#dateoptions, [name="notifymethod"]', 'Opções avançadas de data e avisos');
    } else if (mode === 'profile_info') {
      groupFields('#jabber, [name="pf_phpbb_website"], [name="pf_phpbb_facebook"], [name="pf_phpbb_twitter"], [name="pf_phpbb_skype"], [name="pf_phpbb_youtube"]', 'Sites e redes sociais');
    } else if (mode === 'view') {
      groupFields('fieldset dl select', 'Ordem e período de tópicos e mensagens');
    }
  }

  function editor() {
    const form = document.querySelector('.section-posting #postform');
    if (!form) return;
    const mode = new URL(form.action).searchParams.get('mode');
    if (!['post', 'reply', 'quote'].includes(mode)) return;
    const reply = mode !== 'post';
    const message = form.querySelector('#message');
    const subject = form.querySelector('#subject');
    const post = form.querySelector('.submit-buttons input[name="post"]');
    if (!post || !message || !subject) return;
    post.value = reply ? 'Enviar resposta' : 'Publicar tópico';
    const hint = reply ? 'Escreva sua resposta' : 'Escreva a primeira mensagem do tópico';
    message.setAttribute('aria-label', hint);
    message.placeholder = hint + '…';
    if (!reply) subject.placeholder = 'Título do tópico';
    const review = form.querySelector('#review');
    const history = form.querySelector('#topicreview');
    if (review && history && !location.hash) fold([review, history], 'Consultar mensagens anteriores');

    // Reutiliza os controles de envio, anexos e enquete. Nenhum campo é desativado.
    const options = form.querySelector('#options-panel');
    if (!options) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button gw-compose-toggle';
    const panels = [...form.querySelectorAll('#tabs, #options-panel, #attach-panel, #poll-panel')];
    form.querySelector('#tabs')?.setAttribute('data-skip-responsive', 'true');
    button.setAttribute('aria-controls', panels.map(panel => panel.id).join(' '));
    const labels = ['Opções'];
    if (form.querySelector('#attach-panel')) labels.push('anexos');
    if (form.querySelector('#poll-panel')) labels.push('enquete');
    const label = labels.length === 3 ? 'Opções, anexos e enquete' : labels.join(' e ');
    const subjectRow = subject.closest('dl');
    if (reply && subject.value.trim() && subjectRow) subjectRow.classList.add('gw-extra');
    for (const el of [...panels, ...form.querySelectorAll('.submit-buttons [name="load"], .submit-buttons [name="save"]')]) {
      el.classList.add('gw-extra');
    }
    const advanced = options.querySelector('details.gw-fold');
    if (advanced) {
      advanced.open = true;
      advanced.querySelector('summary').hidden = true;
    }
    const actions = post.closest('.submit-buttons');
    actions.classList.add('gw-send');
    actions.prepend(button);
    function show(expanded) {
      button.textContent = expanded ? 'Menos opções' : label;
      button.setAttribute('aria-expanded', String(expanded));
      form.classList.toggle('gw-simple-post', !expanded);
      if (expanded) window.dispatchEvent(new Event('resize'));
    }
    button.addEventListener('click', () => show(form.classList.contains('gw-simple-post')));
    form.addEventListener('invalid', () => show(true), true);
    // Erros, prévias e uploads nunca ficam encobertos pelo modo simples.
    const hasExtras = form.querySelector('.error, [aria-invalid="true"], #preview, .attach-row[data-attach-id], #tabs[data-show-panel]:not([data-show-panel="options-panel"])');
    show(!!hasExtras || !!form.querySelector('#poll_title')?.value || !!location.hash);
    form.addEventListener('drop', () => show(true));
    form.querySelector('#fileupload')?.addEventListener('change', () => show(true));
  }

  function postActions() {
    for (const list of document.querySelectorAll('.section-viewtopic .postbody .post-buttons')) {
      const extras = [...list.querySelectorAll('a[href*="mode=soft_delete"], a[href*="mode=delete"], a[href*="/report"]')];
      // Nos posts dos outros jogadores, Denunciar continua ao lado de Citar.
      if (list.querySelector('.responsive-menu')) continue;
      list.setAttribute('data-skip-responsive', 'true');
      if (extras.length < 2) continue;
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button';
      item.append(button);
      list.append(item);
      function show(expanded) {
        button.textContent = expanded ? 'Menos' : 'Mais';
        button.setAttribute('aria-expanded', String(expanded));
        for (const link of extras) link.closest('li').hidden = !expanded;
      }
      show(false);
      button.addEventListener('click', () => show(button.getAttribute('aria-expanded') === 'false'));
    }
  }

  function start() {
    document.body.classList.add('gw-player');
    const control = document.querySelector('#username_logged_in .dropdown-contents a[href*="ucp.php"]:not([href*="mode="]):not([href*="i="]) span');
    if (control) control.textContent = 'Minha conta';
    const stats = document.querySelectorAll('.section-index #page-body > .stat-block');
    if (stats.length) fold(stats, 'Quem está online e estatísticas');
    postActions();
    account();
    editor();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
