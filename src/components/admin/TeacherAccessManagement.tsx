import { useCallback, useEffect, useMemo, useState } from 'react';
import { GraduationCap, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';

type TeacherAccessAccount = {
  user_id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  user_type: string | null;
  approval_status: string | null;
  teacher_enabled: boolean;
  class_count: number;
};

export function TeacherAccessManagement() {
  const ui = useInterfaceTranslation();
  const queryClient = useQueryClient();
  const [accounts, setAccounts] = useState<TeacherAccessAccount[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const { data, error } = await supabase.rpc('admin_list_teacher_access');
    if (error) {
      console.error('Unable to load teacher access accounts:', error);
      setLoadError(true);
      setLoading(false);
      return;
    }
    setAccounts((data ?? []) as TeacherAccessAccount[]);
    setLoading(false);
  }, []);

  useEffect(() => { void loadAccounts(); }, [loadAccounts]);

  const filteredAccounts = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return accounts;
    return accounts.filter(account =>
      [account.email, account.first_name, account.last_name, account.user_type]
        .some(value => value?.toLocaleLowerCase().includes(needle))
    );
  }, [accounts, query]);

  const setTeacherAccess = async (account: TeacherAccessAccount) => {
    const enabled = !account.teacher_enabled;
    setBusyUserId(account.user_id);
    const { error } = await supabase.rpc('admin_set_teacher_access', {
      _target_user: account.user_id,
      _enabled: enabled,
    });
    if (error) {
      console.error('Unable to change teacher access:', error);
      toast.error(ui('Could not update teacher access. Check your admin permission and try again.'));
      setBusyUserId(null);
      return;
    }
    setAccounts(previous => previous.map(item => item.user_id === account.user_id
      ? { ...item, teacher_enabled: enabled }
      : item));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['teacher-auth'] }),
      queryClient.invalidateQueries({ queryKey: ['user-roles'] }),
    ]);
    toast.success(enabled ? ui('Teacher access granted') : ui('Teacher access revoked'));
    setBusyUserId(null);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary"><GraduationCap className="h-5 w-5" /></div>
          <div>
            <CardTitle>{ui('Teacher access')}</CardTitle>
            <CardDescription className="mt-1">
              {ui('Grant or revoke access to the teacher portal. Revoking access keeps the teacher profile, classes, and homework records.')}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative max-w-lg">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={ui('Search accounts by name or email')}
            aria-label={ui('Search accounts by name or email')}
            className="pl-9"
          />
        </div>

        {loading ? <p className="py-6 text-sm text-muted-foreground">{ui('Loading accounts...')}</p> : loadError ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 p-4 text-sm">
            <span>{ui('Could not load teacher access. You need administrator user-management access.')}</span>
            <Button type="button" variant="outline" onClick={() => void loadAccounts()}>{ui('Retry')}</Button>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">{ui('No matching accounts.')}</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">{ui('Account')}</th>
                  <th className="px-4 py-3 font-medium">{ui('Approval')}</th>
                  <th className="px-4 py-3 font-medium">{ui('Classes')}</th>
                  <th className="px-4 py-3 text-right font-medium">{ui('Access')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredAccounts.map(account => {
                  const name = [account.first_name, account.last_name].filter(Boolean).join(' ');
                  return (
                    <tr key={account.user_id}>
                      <td className="px-4 py-3">
                        <div className="font-medium">{name || account.email || ui('Unnamed account')}</div>
                        {name && account.email && <div className="text-xs text-muted-foreground">{account.email}</div>}
                      </td>
                      <td className="px-4 py-3 capitalize">{account.approval_status || ui('Unknown')}</td>
                      <td className="px-4 py-3">{account.class_count}</td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={account.teacher_enabled ? 'outline' : 'default'}
                          disabled={busyUserId === account.user_id}
                          onClick={() => void setTeacherAccess(account)}
                          aria-label={ui(account.teacher_enabled ? 'Revoke teacher access for {email}' : 'Grant teacher access to {email}', { email: account.email || account.user_id })}
                        >
                          {busyUserId === account.user_id
                            ? ui('Saving...')
                            : ui(account.teacher_enabled ? 'Revoke access' : 'Grant access')}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {ui('Teacher accounts must also be approved before they can use the portal. Account approval is managed in the user list below.')}
        </p>
      </CardContent>
    </Card>
  );
}
