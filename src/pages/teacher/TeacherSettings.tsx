import { useState } from 'react';
import { Lock } from 'lucide-react';
import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PasswordUpdateForm } from '@/components/auth/PasswordUpdateForm';
import { useToast } from '@/hooks/use-toast';
import { PageMeta } from '@/components/seo/PageMeta';

export default function TeacherSettings() {
  const ui = useInterfaceTranslation();
  const { updatePassword } = useAuth();
  const { toast } = useToast();
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(false);
  const [isPasswordLoading, setIsPasswordLoading] = useState(false);

  const handleChangePassword = async (password: string) => {
    setIsPasswordLoading(true);
    try {
      const { error } = await updatePassword(password);
      if (error) {
        toast({
          title: ui('Password update failed'),
          description: error.message || ui('Please try again.'),
          variant: 'destructive',
        });
        return;
      }

      setIsPasswordDialogOpen(false);
      toast({
        title: ui('Password updated'),
        description: ui('Your password has been changed successfully.'),
      });
    } catch (error) {
      toast({
        title: ui('Password update failed'),
        description: error instanceof Error ? error.message : ui('Please try again.'),
        variant: 'destructive',
      });
    } finally {
      setIsPasswordLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageMeta
        title={ui('Teacher Settings')}
        description={ui('Manage your teacher account security settings.')}
      />
      <div>
        <h1 className="text-3xl font-bold">{ui('Teacher Settings')}</h1>
        <p className="mt-1 text-muted-foreground">{ui('Manage your account and security settings.')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" aria-hidden="true" />
            {ui('Security')}
          </CardTitle>
          <CardDescription>{ui('Manage your account security settings')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" variant="outline" onClick={() => setIsPasswordDialogOpen(true)}>
            {ui('Change Password')}
          </Button>
        </CardContent>
      </Card>

      <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ui('Change Password')}</DialogTitle>
            <DialogDescription>{ui('Choose a new password for your account.')}</DialogDescription>
          </DialogHeader>
          <PasswordUpdateForm onSubmit={handleChangePassword} loading={isPasswordLoading} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
