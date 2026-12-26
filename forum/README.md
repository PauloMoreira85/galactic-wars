# Fórum do Universo · v2.8.2

O tema Galactic usa texto claro também nos links diretos para mensagens e no título da primeira mensagem não lida. A correção vale para tópicos antigos e novos e segue o procedimento de atualização abaixo. Não há alteração no tema claro nem no conteúdo das publicações.

Para testar offline, extraia o phpBB 3.3.17, aponte `GW_PHPBB_ROOT` para a pasta `phpBB3` que contém `styles/prosilver/theme` e rode `node scripts/test-forum-contrast.mjs` na raiz com o Chromium do Playwright ou `GW_CHROME=chrome`. O teste carrega apenas os estilos locais.

## Painel e editor simplificados

Nos temas Galactic e prosilver, abra o menu do nome de usuário e escolha **Minha conta**. Os atalhos para perfil, avatar, preferências, notificações e dados de acesso seguem os módulos disponíveis no phpBB. **Mais opções** reabre todas as abas, inclusive assinatura, rascunhos e favoritos. Nos formulários, os campos técnicos ficam em seções expansíveis. Controles de privacidade e avisos de erro permanecem visíveis.

No editor, um novo tópico pede título e mensagem. Uma resposta aproveita o título atual. Abra **Opções e anexos** para editá-lo, salvar rascunhos ou usar os controles disponíveis para aquele fórum. O botão de formatação continua na barra do texto. A lista de mensagens anteriores fica em **Consultar mensagens anteriores**. Nos próprios posts, **Mais** reúne as ações secundárias quando o phpBB permite exclusão e denúncia.

Administradores e moderadores conservam a interface completa. As permissões, os formulários, as preferências gravadas e os vínculos não mudam. Sem JavaScript, o phpBB continua exibindo a navegação e os campos originais.

### Atualização de uma instalação com a v2.8.0 ou v2.8.1 integrada

Na branch `codex/interface-orbital`, com o backup habitual em dia, a interface do fórum precisa apenas da atualização do serviço `forum` e do cache. Mantenha a chave já configurada.

```sh
cd /root/galactic-wars
git pull --ff-only
docker compose up -d --build --no-deps forum
docker compose exec -T -u www-data -w /var/www/html forum php /opt/configurar-forum.php --integrar
```

O configurador aguarda até 30 segundos em falhas transitórias. Uma recusa da chave gera um aviso imediato. A verificação atualiza o cache apenas após o jogo responder. Para exibir a versão e o histórico no Clássico, inclua `app` na reconstrução ou aguarde a próxima publicação do jogo. Não há migração nova na v2.8.1 nem na v2.8.2.

## O que o jogador encontra

No round Clássico, abra **Fórum do Universo** em **Comunidade** nos layouts Moderno e Compacto ou em **Comunicação** no layout Clássico. Os seis tópicos recentes vêm de áreas que o visitante pode listar e ler sem senha. O Fórum do Sistema continua separado. O RUR mantém o atalho externo.

* **Vincular conta existente** abre o phpBB. Entre nessa conta e confira os dois nomes antes de confirmar. Nunca há vínculo automático por e-mail ou apelido.
* **Criar perfil no fórum** abre o cadastro do phpBB. Aceite as regras, ajuste o nome sugerido e conclua o cadastro, inclusive a ativação por e-mail se exigida. Entre no fórum e escolha **Continuar o vínculo com o Galactic War**. Se já se passaram dez minutos, volte ao jogo e use **Vincular conta existente**.
* **Entrar pelo GW** abre uma sessão do perfil confirmado. Quem administra ou modera continua usando o login do phpBB. Se outro perfil estiver aberto, saia antes de trocar de conta.
* **Perfil vinculado → Desvincular perfil** encerra o acesso integrado e a identificação pública no próximo carregamento. A conta, as publicações e as sessões já abertas continuam no phpBB. Em aparelho compartilhado, saia dos dois serviços.

O perfil e os tópicos exibem apenas o nome do comandante e, quando houver, seu brasão de associado. O jogo não fornece e-mail, nome de login, raça, aliança ou coordenadas ao fórum. As senhas continuam separadas.

O sino mostra novas respostas a tópicos de sua autoria, citações identificadas pelo phpBB e menções a @seu_nome nas áreas públicas. A consulta ocorre ao voltar à página e a cada 90 segundos enquanto ela estiver visível. **Marcar como lidos** avança os avisos exibidos no jogo, até 20 por vez. A leitura no phpBB é independente.

## Ativação com a v2.7.0 já instalada

Verifique o backup do banco do Clássico, do banco do phpBB e do volume do fórum. Na raiz do repositório atualizado na branch `codex/interface-orbital`, configure uma única entrada `GW_FORUM_KEY` no arquivo privado `.env`. Use um segredo aleatório exclusivo de 32 bytes em hexadecimal. O Compose o entrega apenas a `app` e `forum`. Este exemplo acrescenta a chave somente se a variável ainda não existir. Se ela já estiver vazia, preencha-a no arquivo antes de prosseguir.

```sh
cd /root/galactic-wars
git pull --ff-only
if [ -f .env ] && ! grep -Eq '^[[:space:]]*(export[[:space:]]+)?GW_FORUM_KEY[[:space:]]*=' .env; then
  chave=$(openssl rand -hex 32) && printf '\nGW_FORUM_KEY=%s\n' "$chave" >> .env
  unset chave
fi
```

Para publicar, reconstrua os dois serviços. O Clássico aplica a migração que cria a tabela de vínculos vazia. Aguarde a inicialização antes da verificação.

```sh
docker compose up -d --build --no-deps app forum
docker compose exec -T -u www-data -w /var/www/html forum php /opt/configurar-forum.php --integrar
```

`--integrar` confere a extensão, a chave e a leitura da tabela pelo Clássico. Em caso de sucesso, atualiza o cache de estilos e templates do phpBB. Não muda temas individuais nem vincula contas. Não é preciso repetir `--aplicar` com a extensão já habilitada. Confira a lista de discussões dentro do jogo. Se o serviço ainda estiver inicializando, repita a verificação depois. Se falhar novamente, verifique os logs de `app` e `forum` sem divulgar a chave.

Sem a chave, o jogo oferece a visita direta ao fórum. Para desabilitar a integração, remova a variável dos dois serviços e recrie apenas esses serviços. Os vínculos ficam preservados no banco. O código de passagem vale por 60 segundos e é usado uma vez. A confirmação pendente expira em dez minutos. As duas autorizações ficam em memória na instância única do Clássico e expiram também quando o serviço reinicia.

## Tema e atalhos da v2.7.0

O estilo Galactic herda os templates do prosilver. A extensão `galactic/universo` fornece os atalhos e o editor nos dois estilos. Os formulários, as pesquisas, as mensagens, os controles da moderação e as permissões continuam sob o controle do phpBB. Sem JavaScript, os controles originais do editor ficam disponíveis.

### Primeira ativação do tema

Na raiz do repositório atualizado, com o phpBB já instalado e o serviço `forum-db` em execução, confira se há backup do banco e do volume do fórum. A reconstrução abaixo reinicia apenas o serviço web do fórum e atualiza os arquivos visuais. Quem já usa Galactic pode ver o CSS novo nessa etapa.

```sh
docker compose up -d --build --no-deps forum
```

Consulte o estado atual, as opções de avatar e os estilos antes da ativação. O comando sem argumentos só exibe a prévia.

```sh
docker compose exec -T -u www-data -w /var/www/html forum php /opt/configurar-forum.php
```

Após conferir, ative o tema, os atalhos e os limites de upload.

```sh
docker compose exec -T -u www-data -w /var/www/html forum php /opt/configurar-forum.php --aplicar
```

O configurador exige o prosilver ativo e mantém o estilo gravado nas contas existentes. O único registro de usuário atualizado é o de visitante. O padrão para novas contas passa a ser Galactic. Para mudar, use **nome do usuário → Tema do fórum → Meu estilo** e clique em **Enviar**. Se o fuso horário estiver vazio, escolha o seu antes de salvar. Se o fórum obrigava todos a usar o mesmo tema, a ativação volta a respeitar as preferências individuais.

O limite de envio passa a 524.288 bytes, com largura e altura de até 512 px. Em **nome do usuário → Meu avatar**, escolha uma imagem e envie. Nos tópicos, confira a proporção e a largura máxima de 150 px em tela grande e 48 px em celular. Para verificar a ativação, repita a prévia, confira a página em janela anônima e use uma conta antiga com tema claro.

O tema pode ser instalado separadamente. A integração com o Clássico requer também o procedimento da v2.8.0 acima.

## Teste de integração local

Use uma instalação descartável do phpBB 3.3.17 com o prosilver, a categoria e o primeiro tópico de exemplo (fórum 2, tópico 1). Crie a conta de administrador no tema claro antes de ativar Galactic. O teste substitui o avatar dessa conta, troca o tema e volta ao claro. Não publica mensagens.

Disponibilize os arquivos como no Dockerfile e no entrypoint. Faça a prévia, aplique a configuração apenas na cópia de teste e repita a prévia. Com as dependências do projeto e o Chromium do Playwright instalados, defina `GW_FORUM_TEST_USER` e `GW_FORUM_TEST_PASSWORD` no ambiente da sessão local. Para utilizar o Chrome instalado, defina também `GW_CHROME=chrome`.

```sh
GW_FORUM_FIXTURE=1 GW_FORUM_TEST_URL=http://127.0.0.1:18937/ node scripts/test-forum.mjs
```

O teste restringe a navegação ao servidor local indicado. Use `GW_CAPTURE` para salvar prévias em uma pasta fora do repositório.

### Fluxos da v2.8.0

Execute `node scripts/test-forum-ui.mjs` na raiz para testar os três layouts com dados simulados em telas de 320 a 1.280 px.

Para `node scripts/test-forum-integration.mjs`, use **somente um laboratório descartável**. Esse teste cadastra perfis, publica uma resposta e cria vínculos temporários. Configure o phpBB de teste em `http://127.0.0.1:18937/` com a extensão ativa. Na cópia local use cadastro imediato e sem CAPTCHA, sem envio de e-mail e sem verificação de DNS. Prepare o administrador Comando e o usuário comum Piloto com a senha de teste. O tópico público 1 deve se chamar “Boas-vindas ao Clássico”, de Piloto, com a primeira postagem 1.

1. Nos dois processos defina uma `GW_FORUM_KEY` de teste e `GW_GAME_INTERNAL=http://127.0.0.1:18938/api/universe/internal`. Somente no phpBB local, use `GW_TEST_ORIGIN=http://127.0.0.1:18938` para autorizar HTTP local.
2. No processo Node, use `GW_FORUM_INTERNAL=http://127.0.0.1:18937/gw.php`, `GW_FORUM_FIXTURE=1`, `GW_FORUM_TEST_PASSWORD` e `DATABASE_URL=file:./lab280.db`. Prepare esse banco SQLite descartável com as migrações, gere o cliente Prisma e compile o servidor. O teste sobe sua própria API na porta 18938.
3. Para verificar também o comando de integração, defina `GW_FORUM_TEST_ROOT` com a raiz da cópia do phpBB. Opcionalmente indique o executável em `GW_FORUM_TEST_PHP` e o caminho absoluto do configurador em `GW_FORUM_TEST_CONFIG` (por padrão, `../configurar-forum.php`).
4. Rode o teste e descarte a cópia local e os segredos fictícios. Nunca use as variáveis de teste no servidor público.

### Testes da v2.8.1

No mesmo laboratório isolado, permita que Piloto crie tópicos sem moderação prévia e use intervalo de publicação zero apenas nessa cópia. Execute os testes na ordem abaixo. O primeiro gera uma resposta de Comando usada no teste do avatar e verifica a recuperação após um erro transitório e a recusa de chave inválida quando o configurador local está habilitado.

```sh
node scripts/test-forum-integration.mjs
node scripts/test-forum.mjs
node scripts/test-forum-player.mjs
```

O último teste usa Piloto, cria tópicos fictícios e confere atalhos, anexos, respostas e formulários nos dois temas. Também verifica a navegação nativa sem JavaScript. Para validar a moderação, defina `GW_FORUM_TEST_MODERATOR` com o usuário de um moderador global fictício sem privilégios administrativos e com a senha de teste. Para conferir o novo painel manualmente use uma conta de jogador comum.
