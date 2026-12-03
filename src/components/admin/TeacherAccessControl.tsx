import { useCallback, useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useQueryClient } from '@tanstack/react-query';

type TeacherAccessAccount = {
  user_id: string;
  approval_status: string | null;
  teacher_enabled: boolean;
  class_count: number;
};

interface TeacherAccessControlProps {
  userId: string;
}

/** Teacher portal access for the account currently selected in User Management. */
export function TeacherAccessControl({ userId }: TeacherAccessControlProps) {
  const ui = useInterfaceTranslation();
  const { isAdmin } = useAdminAuth();
  const queryClient = useQueryClient();
  const [account, setAccount] = useState<TeacherAccessAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadAccess = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const { data, error } = await supabase.rpc('admin_list_teacher_access');

    if (error) {
      console.error('Unable to load teacher access:', error);
      setAccount(null);
      setLoadError(true);
    } else {
      const selectedAccount = ((data ?? []) as TeacherAccessAccount[])
        .find(item => item.user_id === userId);
      setAccount(selectedAccount ?? null);
      setLoadError(!selectedAccount);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => { void loadAccess(); }, [loadAccess]);

  if (!isAdmin) return null;

  const setTeacherAccess = async () => {
    if (!account || loading || saving) return;

    const enabled = !account.teacher_enabled;
    setSaving(true);
    const { error } = await supabase.rpc('admin_set_teacher_access', {
      _target_user: userId,
      _enabled: enabled,
    });

    if (error) {
      console.error('Unable to change teacher access:', error);
      toast.error(ui('Could not update teacher access. Check your admin permission and try again.'));
      setSaving(false);
      return;
    }

    await loadAccess();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['teacher-auth'] }),
      queryClient.invalidateQueries({ queryKey: ['user-roles'] }),
    ]);
    toast.success(enabled ? ui('Teacher access granted') : ui('Teacher access revoked'));
    setSaving(false);
  };

  const approvalStatus = account?.approval_status
    ? ui(account.approval_status)
    : ui('Unknown');

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" />
          {ui('Teacher access')}
        </p>
        <p className="text-xs text-muted-foreground">
          {loading
            ? ui('Checking access…')
            : loadError
              ? ui('Unable to load teacher access')
              : account?.teacher_enabled
                ? ui('Enabled') + ' — ' + account.class_count + ' ' + ui(account.class_count === 1 ? 'class' : 'classes')
                : ui('Disabled — normal access only')}
        </p>
        {!loading && account && (
          <p className="text-xs text-muted-foreground">
            {ui('Account approval')}: {approvalStatus}
            {account.approval_status !== 'approved' && ' · ' + ui('Approval is required before portal access works.')}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        {loadError && (
          <Button type="button" size="sm" variant="outline" onClick={() => void loadAccess()}>
            {ui('Retry')}
          </Button>
        )}
        <Button
          type="button"
          variant={account?.teacher_enabled ? 'outline' : 'default'}
          disabled={loading || saving || loadError || !account}
          onClick={() => void setTeacherAccess()}
        >
          {saving
            ? ui('Saving…')
            : account?.teacher_enabled
              ? ui('Revoke teacher access')
              : ui('Grant teacher access')}
        </Button>
      </div>
    </div>
  );
}
