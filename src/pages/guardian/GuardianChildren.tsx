import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { useEffect, useState, type ComponentProps } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGuardianAuth } from '@/hooks/useGuardianAuth';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Mail, GraduationCap, Calendar, Settings, Globe, User } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import AddChildForm from '@/components/guardian/AddChildForm';
import { ChildRegistrationData } from '@/types/registration';
import { ManualChildCreationTrigger } from '@/components/guardian/ManualChildCreationTrigger';
import EditChildDialog from '@/components/guardian/EditChildDialog';
import { useCountriesAndLevels } from '@/hooks/useCountriesAndLevels';
import { PageMeta } from '@/components/seo/PageMeta';

const getFunctionErrorMessage = async (error: unknown) => {
  const context = (error as { context?: Response })?.context;
  if (context) {
    try {
      const payload = await context.clone().json();
      if (typeof payload?.error === 'string' && payload.error.trim()) {
        return payload.error;
      }
    } catch {
      // Fall back to the Supabase client error below.
    }
  }

  return error instanceof Error ? error.message : 'Failed to create child account';
};

export default function GuardianChildren() {
  const ui = useInterfaceTranslation();
  const navigate = useNavigate();
  const { guardianId, guardianCountry } = useGuardianAuth();
  const queryClient = useQueryClient();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [relation, setRelation] = useState('parent');
  const [editChild, setEditChild] = useState<ComponentProps<typeof EditChildDialog>['child']>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const { countries, getSchoolLevelsByCountry } = useCountriesAndLevels();

  // Helper to resolve names
  const getCountryName = (code: string | null | undefined) => {
    if (!code) return null;
    return countries.find(c => c.code === code)?.name || code;
  };

  const getLevelName = (countryCode: string | null | undefined, levelCode: string | null | undefined) => {
    if (!countryCode || !levelCode) return null;
    const levels = getSchoolLevelsByCountry(countryCode);
    return levels.find(l => l.level_code === levelCode)?.level_name || levelCode;
  };

  // Fetch children
  const { data: children, isLoading, error: childrenError } = useQuery({
    queryKey: ['guardian-children', guardianId],
    queryFn: async () => {
      if (!guardianId) return null;
      
      const { data, error } = await supabase
        .from('guardian_child_links')
        .select(`
          id,
          relation,
          child_id,
          children!inner(
            id,
            user_id,
            grade,
            curriculum,
            curriculum_country_code,
            curriculum_level_code,
            status,
            settings_json,
            users!inner(
              id,
              first_name,
              last_name,
              username,
              email,
              country,
              level
            )
          )
        `)
        .eq('guardian_id', guardianId);
      
      if (error) throw error;
      return data;
    },
    enabled: !!guardianId,
  });

  useEffect(() => {
    const message = childrenError instanceof Error ? childrenError.message : String(childrenError ?? '');
    if (/parent authorization|required|profile access|family\.expired|signal is aborted/i.test(message)) {
      navigate('/family', { replace: true, state: { returnTo: '/guardian/children' } });
    }
  }, [childrenError, navigate]);

  // Add child mutation
  const addChildMutation = useMutation({
    mutationFn: async (data: ChildRegistrationData & { relation: string }) => {
      if (!guardianId) throw new Error('Guardian ID not found');

      const { data: result, error } = await supabase.functions.invoke('create-child-account', {
        body: {
          username: data.username,
          email: data.email,
          password: data.password,
          firstName: data.firstName,
          lastName: data.lastName,
          country: data.country,
          phoneNumber: data.phoneNumber,
          schoolLevel: data.schoolLevel,
          relation: data.relation,
        },
      });

      if (error) throw new Error(await getFunctionErrorMessage(error));
      if (!result.success) throw new Error(result.error || ui("Failed to create child account"));

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guardian-children'] });
      setIsAddDialogOpen(false);
      toast({
        title: 'Success',
        description: ui("Child account created successfully"),
      });
    },
    onError: (error: Error) => {
      if (/parent authorization|required|profile access|family\.expired|signal is aborted/i.test(error.message)) {
        navigate('/family', { replace: true, state: { returnTo: '/guardian/children' } });
      }
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleAddChild = (formData: ChildRegistrationData) => {
    addChildMutation.mutate({ ...formData, relation });
  };

  const handleEditClick = (child: NonNullable<ComponentProps<typeof EditChildDialog>['child']>) => {
    setEditChild(child);
    setIsEditOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">{ui("Loading children...")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageMeta title={ui("Children")} description={ui("Add and manage your children's Stuwy profiles and learning settings.")} />
      <Button variant="outline" onClick={() => navigate('/join-class')}>{ui('Join a class')}</Button>
      <ManualChildCreationTrigger />
      
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-foreground">{ui("Children")}</h1>
          <p className="text-muted-foreground mt-1">
            {ui("Manage and monitor your children's accounts")}
          </p>
        </div>
        
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              {ui("Add Child")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{ui("Create Child Account")}</DialogTitle>
              <DialogDescription>
                {ui("Create a new student account for your child")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="relation">{ui("Relation")}</Label>
                <Select value={relation} onValueChange={setRelation}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="parent">{ui("Parent")}</SelectItem>
                    <SelectItem value="guardian">{ui("Guardian")}</SelectItem>
                    <SelectItem value="tutor">{ui("Tutor")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <AddChildForm
                defaultCountry={guardianCountry || 'US'}
                onSubmit={handleAddChild}
                isSubmitting={addChildMutation.isPending}
              />
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {!children || children.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-12">
              <p className="text-muted-foreground mb-4">
                {ui("You haven't added any children yet")}
              </p>
              <Button onClick={() => setIsAddDialogOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                {ui("Add Your First Child")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {children.map((link) => {
            const child = link.children;
            const user = child?.users;
            const countryCode = user?.country || child?.curriculum_country_code;
            const levelCode = user?.level || child?.curriculum_level_code;
            
            return (
              <Card key={link.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>
                      {user?.first_name} {user?.last_name}
                    </span>
                    <Button variant="ghost" size="icon" onClick={() => handleEditClick(child)}>
                      <Settings className="h-4 w-4" />
                    </Button>
                  </CardTitle>
                  <CardDescription className="capitalize">
                    {link.relation}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {user?.username && (
                    <div className="flex items-center gap-2 text-sm">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">@{user.username}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">{user?.email}</span>
                  </div>

                  {countryCode && (
                    <div className="flex items-center gap-2 text-sm">
                      <Globe className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">{getCountryName(countryCode)}</span>
                    </div>
                  )}
                  
                  {levelCode && (
                    <div className="flex items-center gap-2 text-sm">
                      <GraduationCap className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">{getLevelName(countryCode, levelCode)}</span>
                    </div>
                  )}
                  
                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground capitalize">
                      {ui("Status:")} {child?.status}
                    </span>
                  </div>
                  
                  <div className="pt-4 flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="flex-1"
                      onClick={() => navigate(`/guardian/child/${child.id}`)}
                    >
                      {ui("Open Dashboard")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <EditChildDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        child={editChild}
      />
    </div>
  );
}
