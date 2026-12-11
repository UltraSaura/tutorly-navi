import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { teacherPortalRpc } from './portalApi';

type Notification = { id: string; event_type: string; title: string; body: string; href: string; created_at: string; read_at: string | null };
const key = (id?: string) => ['portal-notifications', id];

export function PortalNotifications() {
  const ui = useInterfaceTranslation();
  const { user } = useAuth();
  const client = useQueryClient();
  const notifications = useQuery({
    queryKey: key(user?.id), enabled: Boolean(user), refetchInterval: 30_000,
    queryFn: () => teacherPortalRpc<Notification[]>('notifications'),
  });
  const mark = useMutation({
    mutationFn: (id?: string) => teacherPortalRpc('' + (id ? 'notification_read' : 'notifications_read_all'), id ? { id } : {}),
    onSuccess: () => client.invalidateQueries({ queryKey: key(user?.id) }),
  });
  const items = notifications.data ?? [];
  const unread = items.filter(item => !item.read_at).length;

  return <details className="relative">
    <summary className="list-none">
      <Button type="button" variant="ghost" size="icon" aria-label={`${ui('Notifications')}${unread ? ` (${unread})` : ''}`} className="relative">
        <Bell className="h-5 w-5" />
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-[10px] leading-5 text-destructive-foreground">{unread > 99 ? '99+' : unread}</span>}
      </Button>
    </summary>
    <section aria-label={ui('Notifications')} className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-md border bg-popover p-3 text-popover-foreground shadow-lg">
      <header className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-semibold">{ui('Notifications')}</h2>
        <Button size="sm" variant="ghost" disabled={!unread || mark.isPending} onClick={() => mark.mutate(undefined)}>{ui('Mark all as read')}</Button>
      </header>
      {notifications.isLoading && <p role="status">{ui('Loading...')}</p>}
      {notifications.isError && <p role="alert">{ui('Notifications could not be loaded.')}</p>}
      {!notifications.isLoading && !notifications.isError && !items.length && <p className="text-sm text-muted-foreground">{ui('No notifications yet.')}</p>}
      <ul className="max-h-80 space-y-1 overflow-y-auto">
        {items.slice(0, 30).map(item => <li key={item.id} className="rounded p-2 text-sm hover:bg-muted">
          <div className="flex items-start gap-2"><span className={item.read_at ? 'mt-1 h-2 w-2 shrink-0 rounded-full bg-muted' : 'mt-1 h-2 w-2 shrink-0 rounded-full bg-primary'} />
            <div className="min-w-0 flex-1"><Link to={item.href} onClick={() => { if (!item.read_at) mark.mutate(item.id); }} className="font-medium hover:underline">{ui(item.title)}</Link>
              {item.body && <p className="text-muted-foreground">{ui(item.body)}</p>}
              <time className="text-xs text-muted-foreground">{new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.created_at))}</time>
            </div>
          </div>
        </li>)}
      </ul>
    </section>
  </details>;
}
