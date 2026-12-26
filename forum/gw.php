<?php
// Ponto de entrada independente da conta do phpBB. Nunca recebe a senha ou o JWT do jogo.
define('IN_PHPBB', true);
$phpbb_root_path = './';
$phpEx = 'php';
$key = getenv('GW_FORUM_KEY') ?: '';
$service = $_SERVER['HTTP_X_GW_FORUM'] ?? null;
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$input = $service !== null ? json_decode(file_get_contents('php://input'), true) : null;
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
if (strlen(trim($key)) < 32) {
    http_response_code(404);
    exit;
}
if ($service !== null && ($method !== 'POST' || !hash_equals($key, $service))) {
    http_response_code(403);
    exit;
}
require './common.php';
if (!$phpbb_container->get('ext.manager')->is_enabled('galactic/universo')) {
    http_response_code(503);
    exit;
}

function gw_json(array $data): void
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function gw_api(array $data): array
{
    global $key;
    $url = getenv('GW_GAME_INTERNAL') ?: 'http://app:3001/api/universe/internal';
    $context = stream_context_create(['http' => [
        'method' => 'POST', 'timeout' => $data['action'] === 'profiles' ? 1 : 4, 'follow_location' => 0, 'max_redirects' => 0,
        'header' => "Content-Type: application/json\r\nX-GW-Forum: " . $key . "\r\nConnection: close",
        'content' => json_encode($data),
    ]]);
    $raw = @file_get_contents($url, false, $context);
    $response = $raw !== false ? json_decode($raw, true) : null;
    if (!is_array($response)) {
        // Um jogo em manutenção não impede a leitura de tópicos ou perfis do phpBB.
        if ($data['action'] === 'profiles') return ['profiles' => []];
        if (str_contains($http_response_header[0] ?? '', ' 409 ')) {
            gw_error('Uma dessas contas já tem vínculo. Confira os dois perfis antes de continuar.');
        }
        gw_error('A autorização expirou ou o jogo está indisponível. Volte ao jogo e tente novamente.');
    }
    return $response;
}

function gw_error(string $message): void
{
    http_response_code(400);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Fórum do Universo</title><body style="background:#101c2c;color:white;font:17px system-ui;padding:5%">
        <h1>Fórum do Universo</h1><p>' . htmlspecialchars($message, ENT_QUOTES) . '</p>
        <a style="color:#70e3dd" href="./index.php">Abrir o fórum</a> ·
        <a style="color:#70e3dd" href="https://galacticwar.com.br/jogar">Voltar ao jogo</a></body></html>';
    exit;
}

function gw_account(int $id, int $registered): ?array
{
    global $db;
    if ($id <= ANONYMOUS || $registered <= 0) return null;
    $result = $db->sql_query('SELECT * FROM ' . USERS_TABLE . ' WHERE user_id = ' . $id .
        ' AND user_regdate = ' . $registered . ' AND user_type IN (' . USER_NORMAL . ',' . USER_FOUNDER . ')');
    $row = $db->sql_fetchrow($result);
    $db->sql_freeresult($result);
    return $row ?: null;
}

function gw_text(string $s): string
{
    return html_entity_decode($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

// Mesmo para contas vinculadas, a fonte de discussões é apenas o que o visitante
// pode listar e ler. Não há leitura de mensagens privadas ou fóruns com senha.
function gw_digest(array $data): void
{
    global $auth, $config, $db;
    $profile = gw_account((int) ($data['forumId'] ?? 0), (int) ($data['registeredAt'] ?? 0));
    $out = ['topics' => [], 'notices' => [], 'profile' => $profile ? gw_text($profile['username']) : null,
        'scanned' => max(0, (int) $data['after'])];
    if ($config['board_disable']) gw_json($out);
    $guest = $db->sql_fetchrow($db->sql_query('SELECT * FROM ' . USERS_TABLE . ' WHERE user_id = ' . ANONYMOUS));
    $auth->acl($guest);
    $allowed = [];
    $result = $db->sql_query('SELECT forum_id, forum_password, forum_type FROM ' . FORUMS_TABLE);
    while ($f = $db->sql_fetchrow($result)) {
        $id = (int) $f['forum_id'];
        if (!$f['forum_password'] && $f['forum_type'] == FORUM_POST && $auth->acl_get('f_list', $id) && $auth->acl_get('f_read', $id)) {
            $allowed[] = $id;
        }
    }
    $db->sql_freeresult($result);
    if (!$allowed) gw_json($out);
    $where = ' FROM ' . TOPICS_TABLE . ' t JOIN ' . POSTS_TABLE . ' p ON p.topic_id = t.topic_id AND p.forum_id = t.forum_id
        JOIN ' . USERS_TABLE . ' u ON u.user_id = p.poster_id WHERE ' . $db->sql_in_set('t.forum_id', $allowed) .
        ' AND t.topic_visibility = ' . ITEM_APPROVED . ' AND p.post_visibility = ' . ITEM_APPROVED .
        ' AND t.topic_status <> ' . ITEM_MOVED;
    $fields = 'SELECT t.topic_title, p.post_id, p.post_time, p.post_username, u.username';
    $format = static fn($row) => ['post' => (int) $row['post_id'], 'at' => (int) $row['post_time'],
        'title' => gw_text($row['topic_title']), 'author' => gw_text($row['post_username'] ?: $row['username'])];
    $result = $db->sql_query_limit($fields . $where . ' AND t.topic_last_post_id = p.post_id ORDER BY p.post_id DESC', 6);
    while ($row = $db->sql_fetchrow($result)) $out['topics'][] = $format($row);
    $db->sql_freeresult($result);
    if (!$profile) gw_json($out);

    $id = (int) $profile['user_id'];
    $after = max(0, (int) $data['after']);
    $mention = '~(?<![\pL\pN_])@' . preg_quote($out['profile'], '~') . '(?![\pL\pN_])~iu';
    $result = $db->sql_query_limit($fields . ', p.post_text, t.topic_poster' . $where .
        ' AND p.post_id > ' . $after . ' AND p.poster_id <> ' . $id . ' ORDER BY p.post_id ASC', 250);
    while ($row = $db->sql_fetchrow($result)) {
        $text = $row['post_text'];
        $reason = null;
        if (preg_match($mention, gw_text(strip_tags($text)))) $reason = 'mention';
        elseif (preg_match('~<QUOTE\b[^>]*\buser_id="' . $id . '"~i', $text)) $reason = 'quote';
        elseif ((int) $row['topic_poster'] === $id) $reason = 'reply';
        if ($reason) $out['notices'][] = $format($row) + ['reason' => $reason];
        if (!$out['notices']) $out['scanned'] = (int) $row['post_id'];
        if (count($out['notices']) >= 20) break;
    }
    $db->sql_freeresult($result);
    gw_json($out);
}

if ($service !== null) {
    if (($input['action'] ?? '') !== 'digest') { http_response_code(400); exit; }
    gw_digest($input);
}

$user->session_begin();
$auth->acl($user->data);
$user->setup();
if ($config['board_disable']) gw_error('O fórum está em manutenção.');
if ($method === 'GET' && $request->is_set('profiles')) {
    $ids = array_unique(array_map('intval', explode(',', $request->variable('profiles', ''))));
    $ids = array_values(array_filter($ids, static fn($id) => $id > ANONYMOUS));
    if (!$ids || count($ids) > 80) gw_json(['profiles' => []]);
    $rows = gw_api(['action' => 'profiles', 'ids' => $ids])['profiles'] ?? [];
    $profiles = [];
    $active = [];
    $result = $db->sql_query('SELECT user_id, user_regdate FROM ' . USERS_TABLE . ' WHERE ' .
        $db->sql_in_set('user_id', $ids) . ' AND user_type IN (' . USER_NORMAL . ',' . USER_FOUNDER . ')');
    while ($userRow = $db->sql_fetchrow($result)) $active[(int) $userRow['user_id']] = (int) $userRow['user_regdate'];
    $db->sql_freeresult($result);
    foreach ($rows as $row) {
        if (($active[$row['forumId']] ?? null) === $row['registeredAt']) {
            unset($row['registeredAt']);
            $profiles[] = $row;
        }
    }
    gw_json(['profiles' => $profiles]);
}

function gw_cookie(string $name, string $value, bool $private = true): void
{
    $local = getenv('GW_TEST_ORIGIN') === 'http://127.0.0.1:18938';
    setcookie($name, $value, ['expires' => $value !== '' ? time() + 600 : time() - 3600,
        'path' => '/', 'httponly' => $private, 'secure' => !$local, 'samesite' => 'Lax']);
}

if ($method === 'POST' && $request->is_set_post('ticket')) {
    $origins = ['https://galacticwar.com.br', 'https://www.galacticwar.com.br'];
    if (getenv('GW_TEST_ORIGIN') === 'http://127.0.0.1:18938') $origins[] = getenv('GW_TEST_ORIGIN');
    if (!in_array($origin, $origins, true)) gw_error('Abra o fórum pelo menu do jogo.');
    $pass = gw_api(['action' => 'exchange', 'ticket' => $request->variable('ticket', '')]);
    if ($pass['intent'] === 'open') {
        $account = gw_account($pass['forumId'], $pass['registeredAt']);
        if (!$account) gw_error('O perfil não está ativo. Confira o vínculo no jogo.');
        $id = (int) $account['user_id'];
        if ($user->data['is_registered'] && (int) $user->data['user_id'] !== $id) {
            gw_error('Há outro usuário conectado ao fórum. Saia dessa conta antes de continuar.');
        }
        $post = (int) $pass['post'];
        $target = $post ? 'viewtopic.php?p=' . $post . '#p' . $post : 'index.php';
        if (!$user->data['is_registered']) {
            $permissions = new \phpbb\auth\auth();
            $permissions->acl($account);
            if ($account['user_type'] == USER_FOUNDER || $permissions->acl_get('a_') || $permissions->acl_getf_global('m_')) {
                // Um login do jogo nunca concede acesso administrativo ou de moderação.
                redirect(append_sid('./ucp.php', 'mode=login&amp;redirect=' . urlencode($target)));
            }
            if (!$user->session_create($id, false, false, (bool) $account['user_allow_viewonline']) ||
                (int) $user->data['user_id'] !== $id) gw_error('Entre diretamente no fórum.');
        }
        redirect(append_sid('./' . $target));
    }
    if ($pass['intent'] === 'register' && $user->data['is_registered']) {
        gw_error('Já existe uma sessão do fórum neste aparelho. Escolha vincular ou saia da conta antes de se cadastrar.');
    }
    gw_cookie('gw_pending', $pass['pending']);
    gw_cookie('gw_candidate', $pass['commander'], false);
    // O formulário oficial preserva termos, CAPTCHA, unicidade e ativação por e-mail.
    if ($pass['intent'] === 'register') redirect(append_sid('./ucp.php', 'mode=register'));
    redirect(append_sid('./gw.php'));
}

$pending = $request->variable('gw_pending', '', false, \phpbb\request\request_interface::COOKIE);
if (!$pending) gw_error('Abra Fórum do Universo no menu do Clássico para iniciar o vínculo.');
if (!$user->data['is_registered']) {
    login_box('gw.php');
    exit;
}
$form = 'gw_link_' . $user->data['user_id'] . '_' . $pending;
if ($method === 'POST' && $request->is_set_post('decision')) {
    if (!check_form_key($form)) gw_error('A confirmação expirou. Reabra o vínculo pelo jogo.');
    gw_cookie('gw_pending', '');
    gw_cookie('gw_candidate', '', false);
    if ($request->variable('decision', '') === 'yes') {
        $latest = $db->sql_fetchfield('latest', false, $db->sql_query('SELECT MAX(post_id) AS latest FROM ' . POSTS_TABLE));
        gw_api(['action' => 'confirm', 'ticket' => $pending, 'forumId' => (int) $user->data['user_id'],
            'registeredAt' => (int) $user->data['user_regdate'], 'latest' => (int) $latest]);
    }
    redirect(append_sid('./index.php'));
}
$info = gw_api(['action' => 'inspect', 'ticket' => $pending]);
add_form_key($form);
page_header('Vincular ao Galactic War');
$template->assign_vars(['GW_NAME' => htmlspecialchars($info['commander'], ENT_QUOTES, 'UTF-8'),
    'GW_FORUM_NAME' => $user->data['username'], 'U_GW_LINK' => append_sid('./gw.php')]);
$template->set_filenames(['body' => '@galactic_universo/link.html']);
page_footer();
