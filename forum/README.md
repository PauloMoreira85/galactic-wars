# Fórum do Universo · v2.7.0

O estilo Galactic herda os templates do prosilver. A extensão `galactic/universo` fornece os atalhos e o editor nos dois estilos. Os formulários, as pesquisas, as mensagens, os controles da moderação e as permissões continuam sob o controle do phpBB. Sem JavaScript, os controles originais do editor ficam disponíveis.

## Publicação separada do jogo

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

A versão e o histórico exibidos dentro do jogo acompanham a próxima publicação normal do cliente. O serviço do jogo, o RUR e o banco do jogo não participam da ativação do fórum.

## Teste de integração local

Use uma instalação descartável do phpBB 3.3.17 com o prosilver, a categoria e o primeiro tópico de exemplo (fórum 2, tópico 1). Crie a conta de administrador no tema claro antes de ativar Galactic. O teste substitui o avatar dessa conta, troca o tema e volta ao claro. Não publica mensagens.

Disponibilize os arquivos como no Dockerfile e no entrypoint. Faça a prévia, aplique a configuração apenas na cópia de teste e repita a prévia. Com as dependências do projeto e o Chromium do Playwright instalados, defina `GW_FORUM_TEST_USER` e `GW_FORUM_TEST_PASSWORD` no ambiente da sessão local. Para utilizar o Chrome instalado, defina também `GW_CHROME=chrome`.

```sh
GW_FORUM_FIXTURE=1 GW_FORUM_TEST_URL=http://127.0.0.1:18937/ node scripts/test-forum.mjs
```

O teste restringe a navegação ao servidor local indicado. Use `GW_CAPTURE` para salvar prévias em uma pasta fora do repositório.
