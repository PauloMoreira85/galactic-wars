<?php
// Rodar no serviço forum, na raiz da instalação. Sem --aplicar, apenas consulta.
if (PHP_SAPI !== 'cli') {
    exit(1);
}
$apply = array_slice($argv, 1) === ['--aplicar'];
if ((!$apply && $argc !== 1) || !is_file('config.php') || !filesize('config.php') ||
    !is_file('styles/galactic/style.cfg') || !is_file('ext/galactic/universo/composer.json')) {
    fwrite(STDERR, "Confira a instalação, o tema e a extensão. O único argumento permitido é --aplicar.\n");
    exit(1);
}
define('IN_PHPBB', true);
$phpbb_root_path = './';
$phpEx = 'php';
require './common.php';

$ext = 'galactic/universo';
$manager = $phpbb_container->get('ext.manager');
$styles = [];
$result = $db->sql_query('SELECT * FROM ' . STYLES_TABLE);
while ($row = $db->sql_fetchrow($result)) {
    if (strcasecmp($row['style_name'], 'Galactic') === 0 && $row['style_path'] !== 'galactic') {
        throw new RuntimeException('O nome Galactic pertence a outro estilo.');
    }
    $styles[$row['style_path']] = $row;
}
$db->sql_freeresult($result);
$parent = $styles['prosilver'] ?? null;
$theme = $styles['galactic'] ?? null;
if (!$parent || !$parent['style_active'] || ($theme && $theme['style_parent_id'] != $parent['style_id'])) {
    throw new RuntimeException('Confira se prosilver está ativo e é o estilo pai de Galactic.');
}
$result = $db->sql_query('SELECT user_style FROM ' . USERS_TABLE . ' WHERE user_id = ' . ANONYMOUS);
$guest = $db->sql_fetchfield('user_style');
$db->sql_freeresult($result);
if (!$guest) {
    throw new RuntimeException('Conta de visitante não encontrada.');
}
$settings = [
    'allow_avatar' => 1, 'allow_avatar_upload' => 1,
    'avatar_max_width' => 512, 'avatar_max_height' => 512, 'avatar_filesize' => 524288,
    'override_user_style' => 0,
];
printf("Galactic para visitantes (atual #%d) e novos cadastros (atual #%d). Contas existentes preservadas.\n",
    $guest, $config['default_style']);
printf("Extensão %s. Estilo %s.\n", $manager->is_enabled($ext) ? 'ativa' : 'será ativada',
    !$theme ? 'será instalado' : ($theme['style_active'] ? 'ativo' : 'será reativado'));
foreach ($settings as $key => $value) {
    printf("%s  %s → %s\n", $key, $config[$key], $value);
}
if (!$apply) {
    exit("Somente prévia. Use --aplicar para confirmar.\n");
}

// A extensão só contém recursos visuais, sem migrações ou permissões novas.
$manager->enable($ext);
if (!$manager->is_enabled($ext)) {
    throw new RuntimeException('Não foi possível habilitar os atalhos do fórum.');
}
$db->sql_transaction('begin');
try {
    if (!$theme) {
        $fields = [
            'style_name' => 'Galactic', 'style_path' => 'galactic', 'style_active' => 1,
            'style_parent_id' => (int) $parent['style_id'], 'style_parent_tree' => 'prosilver',
            'style_copyright' => '© Galactic War', 'bbcode_bitfield' => $parent['bbcode_bitfield'],
        ];
        $db->sql_query('INSERT INTO ' . STYLES_TABLE . ' ' . $db->sql_build_array('INSERT', $fields));
        $id = (int) $db->sql_nextid();
    } else {
        $id = (int) $theme['style_id'];
        $db->sql_query('UPDATE ' . STYLES_TABLE . ' SET style_active = 1 WHERE style_id = ' . $id);
    }
    $settings['default_style'] = $id;
    foreach ($settings as $key => $value) {
        $config->set($key, (string) $value);
    }
    $db->sql_query('UPDATE ' . USERS_TABLE . ' SET user_style = ' . $id . ' WHERE user_id = ' . ANONYMOUS);
    $config->increment('assets_version', 1);
    $db->sql_transaction('commit');
} catch (Throwable $e) {
    $db->sql_transaction('rollback');
    throw $e;
}
$cache->purge();
echo "Galactic ativo. Avatares de até 512 × 512 px e 512 KB.\n";
