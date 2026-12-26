<?php
namespace galactic\universo\event;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;

class listener implements EventSubscriberInterface
{
    public function __construct(private \phpbb\template\template $template) {}

    public static function getSubscribedEvents(): array
    {
        return ['core.page_header_after' => 'header', 'core.memberlist_view_profile' => 'profile'];
    }

    public function header(): void
    {
        $this->template->assign_vars([
            'SITENAME' => 'Fórum do Universo',
            'S_GW_BRIDGE' => strlen(trim(getenv('GW_FORUM_KEY') ?: '')) >= 32,
        ]);
    }

    public function profile($event): void
    {
        $this->template->assign_var('GW_USER_ID', (int) $event['member']['user_id']);
    }
}
