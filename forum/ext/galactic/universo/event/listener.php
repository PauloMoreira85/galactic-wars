<?php
namespace galactic\universo\event;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;

class listener implements EventSubscriberInterface
{
    // Um contêiner phpBB ainda em cache pode passar apenas o template.
    public function __construct(
        private \phpbb\template\template $template,
        private ?\phpbb\auth\auth $auth = null
    ) {}

    public static function getSubscribedEvents(): array
    {
        return [
            'core.page_header_after' => 'header',
            'core.memberlist_view_profile' => 'profile',
            'core.ucp_display_module_before' => 'account',
        ];
    }

    public function header(): void
    {
        $this->template->assign_vars([
            'SITENAME' => 'Fórum do Universo',
            'S_GW_PLAYER' => $this->auth && !$this->auth->acl_get('a_') && !$this->auth->acl_getf_global('m_'),
            'S_GW_BRIDGE' => strlen(trim(getenv('GW_FORUM_KEY') ?: '')) >= 32,
        ]);
    }

    public function account($event): void
    {
        // A lista de módulos já passou pelas permissões e pela configuração do fórum.
        foreach ([
            ['profile', 'profile_info', 'Perfil', 'user'],
            ['profile', 'avatar', 'Avatar', 'image'],
            ['prefs', 'personal', 'Preferências', 'sliders'],
            ['notifications', 'notification_options', 'Notificações', 'bell-o'],
            ['profile', 'reg_details', 'E-mail e senha', 'lock'],
        ] as [$module, $mode, $label, $icon]) {
            if (!$event['module']->is_active('ucp_' . $module, $mode)) continue;
            $this->template->assign_block_vars('gw_account', [
                'URL' => append_sid('./ucp.php', 'i=ucp_' . $module . '&amp;mode=' . $mode),
                'LABEL' => $label, 'ICON' => $icon, 'MODE' => $mode,
            ]);
        }
    }

    public function profile($event): void
    {
        $this->template->assign_var('GW_USER_ID', (int) $event['member']['user_id']);
    }
}
