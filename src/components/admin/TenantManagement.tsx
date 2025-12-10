import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, RefreshCw, Building2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useRBAC } from '@/hooks/useRBAC';
import { TenantCreateForm } from './TenantCreateForm';

export function TenantManagement() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const { toast } = useToast();
  const { isSuperAdmin, isMSPAdmin, getUserClientId } = useRBAC();

  const { data: tenants = [], isLoading, refetch } = useQuery({
    queryKey: ['tenants', isSuperAdmin(), getUserClientId()],
    queryFn: async () => {
      console.log('Fetching tenants...');
      console.log('isSuperAdmin:', isSuperAdmin());
      console.log('getUserClientId:', getUserClientId());

      let query = supabase
        .from('clients')
        .select('*')
        .order('created_at', { ascending: false });

      // Super admin sees all tenants
      if (isSuperAdmin()) {
        console.log('Super admin - fetching all tenants');
        // No filter
      } 
      // MSP admin sees their tenant and sub-clients
      else if (isMSPAdmin()) {
        const userClientId = getUserClientId();
        console.log('MSP admin - fetching for client:', userClientId);
        if (userClientId) {
          query = query.or(`id.eq.${userClientId},parent_msp_id.eq.${userClientId}`);
        } else {
          console.log('No client ID for MSP admin');
          return [];
        }
      }
      // Regular tenant admin shouldn't be here, but just in case
      else {
        console.log('Regular user - no access to tenants');
        return [];
      }

      const { data, error } = await query;
      
      if (error) {
        console.error('Error fetching tenants:', error);
        throw error;
      }
      
      console.log('Fetched tenants:', data);

      // Fetch admin info and parent MSP separately
      if (data && data.length > 0) {
        // Get all admin user IDs and parent MSP IDs
        const adminUserIds = data.filter(t => t.admin_user_id).map(t => t.admin_user_id);
        const parentMspIds = data.filter(t => t.parent_msp_id).map(t => t.parent_msp_id);

        // Fetch admin profiles
        let adminProfiles: any[] = [];
        if (adminUserIds.length > 0) {
          const { data: profilesData } = await supabase
            .from('profiles')
            .select('user_id, display_name, email')
            .in('user_id', adminUserIds);
          
          adminProfiles = profilesData || [];
        }

        // Fetch parent MSPs
        let parentMsps: any[] = [];
        if (parentMspIds.length > 0) {
          const { data: mspsData } = await supabase
            .from('clients')
            .select('id, name')
            .in('id', parentMspIds);
          
          parentMsps = mspsData || [];
        }

        // Combine the data
        return data.map(tenant => ({
          ...tenant,
          admin_profile: adminProfiles.find(p => p.user_id === tenant.admin_user_id),
          parent_msp: parentMsps.find(m => m.id === tenant.parent_msp_id)
        }));
      }

      return data || [];
    }
  });

  const handleTenantCreated = () => {
    setIsCreateDialogOpen(false);
    refetch();
    toast({
      title: 'Success',
      description: 'Tenant created successfully',
    });
  };

  if (isLoading) {
    return <div>Loading tenants...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-semibold">
          {isSuperAdmin() ? 'All Tenants' : 'My Sub-Clients'} ({tenants.length})
        </h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create Tenant
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Tenant</DialogTitle>
              </DialogHeader>
              <TenantCreateForm onCreated={handleTenantCreated} />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {tenants.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No tenants found. Create your first tenant to get started.
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tenant Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Parent MSP</TableHead>
              <TableHead>Contact Email</TableHead>
              <TableHead>Admin</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tenants.map((tenant: any) => (
              <TableRow key={tenant.id}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    {tenant.name}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={tenant.tenant_type === 'msp_tenant' ? 'default' : 'secondary'}>
                    {tenant.tenant_type === 'msp_tenant' ? 'MSP Tenant' : 'Regular Client'}
                  </Badge>
                </TableCell>
                <TableCell>
                  {tenant.parent_msp ? (
                    <Badge variant="outline" className="bg-purple-500/10">
                      {tenant.parent_msp.name}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground text-sm">Top Level</span>
                  )}
                </TableCell>
                <TableCell>{tenant.email}</TableCell>
                <TableCell>
                  {tenant.profiles ? (
                    <div>
                      <div className="font-medium">{tenant.profiles.display_name}</div>
                      <div className="text-sm text-muted-foreground">{tenant.profiles.email}</div>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">No admin assigned</span>
                  )}
                </TableCell>
                <TableCell>
                  {new Date(tenant.created_at).toLocaleDateString()}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="bg-green-500/10 text-green-500">
                    Active
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}