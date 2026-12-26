(() => {
  // O nome sugerido serve só para preencher o formulário. A confirmação é feita no servidor.
  const candidate = document.cookie.split('; ').find(c => c.startsWith('gw_candidate='));
  if (candidate) {
    const prompt = document.getElementById('gw-pending');
    if (prompt) prompt.hidden = false;
    const input = document.querySelector('#register #username');
    if (input && !input.value) {
      try { input.value = decodeURIComponent(candidate.slice(13).replace(/\+/g, ' ')); } catch { /* Nome manual */ }
    }
  }

  const labels = Array.from(document.querySelectorAll('.gw-commander[data-gw-id]'));
  const ids = [...new Set(labels.map(el => Number(el.dataset.gwId)))];
  const tiers = new Map([['onix', 'Ônix'], ['platina', 'Platina'], ['ouro', 'Ouro'], ['prata', 'Prata'], ['bronze', 'Bronze']]);
  async function load(batch) {
    const response = await fetch('./gw.php?profiles=' + batch.join(','), {cache:'no-store'});
    if (!response.ok) return;
    const { profiles } = await response.json();
    for (const {forumId, commander, crest: icon} of profiles) {
      for (const label of labels.filter(el => Number(el.dataset.gwId) === forumId)) {
        label.textContent = commander;
        label.title = 'Comandante do Clássico';
        const tier = tiers.get(icon);
        if (tier) {
          const crest = document.createElement('img');
          crest.src = 'https://galacticwar.com.br/art/ui/escudos/' + icon + '.svg';
          crest.alt = crest.title = 'Brasão de ' + tier;
          crest.referrerPolicy = 'no-referrer';
          crest.width = 24;
          crest.height = 20;
          label.append(crest);
        }
        label.hidden = false;
      }
    }
  }
  for (let i = 0; i < ids.length; i += 80) load(ids.slice(i, i + 80)).catch(() => {});
})();
