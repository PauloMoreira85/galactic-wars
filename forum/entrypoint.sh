#!/bin/bash
set -e
cd /var/www/html
# Na 1ª vez (volume vazio), popula o webroot com o phpBB baixado na imagem.
if [ ! -f /var/www/html/index.php ] && [ ! -f /var/www/html/config.php ]; then
  cp -a /opt/phpbb/. /var/www/html/
fi
# Garante o pacote pt_br no webroot, inclusive em forum JA instalado (volume antigo).
if [ -d /opt/phpbb/language/pt_br ] && [ ! -d /var/www/html/language/pt_br ]; then
  cp -a /opt/phpbb/language/pt_br /var/www/html/language/pt_br
fi
if [ ! -d styles/prosilver/theme/pt_br ]; then
  cp -a /opt/phpbb/styles/prosilver/theme/pt_br styles/prosilver/theme/
fi
# Atualiza também instalações anteriores sem substituir o phpBB, o estilo claro
# ou as demais extensões do volume. As URLs de imagens do phpBB usam o tema ativo.
mkdir -p styles/galactic/theme ext/galactic/universo
cp -a /opt/phpbb/styles/galactic/. styles/galactic/
cp -a /opt/phpbb/ext/galactic/universo/. ext/galactic/universo/
cp -a /opt/phpbb/gw.php ./gw.php
for asset in images en pt_br bidi.css plupload.css tweaks.css; do
  if [ -e "styles/prosilver/theme/$asset" ]; then
    cp -a "styles/prosilver/theme/$asset" styles/galactic/theme/
  fi
done
chown -R www-data:www-data /var/www/html
exec apache2-foreground
