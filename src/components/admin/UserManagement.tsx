import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Plus, Edit, Trash2, RefreshCw, Loader2, Copy, CheckCircle, Key, User as UserIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { UserProfile, Role } from '@/hooks/useRBAC';
import { useRBAC } from '@/hooks/useRBAC';

interface UserWithRoles extends UserProfile {
  roles: Role[];
  clients: { name: string } | null;
}

interface UserFormProps {
  user: UserWithRoles | null;
  roles: Role[];
  clients: any[];
  onSubmit: (userId: string, updates: Partial<UserProfile>) => Promise<void>;
  onAssignRole: (userId: string, roleId: string) => Promise<void>;
  onRemoveRole: (userId: string, roleId: string) => Promise<void>;
}

interface UserCreateFormProps {
  roles: Role[];
  clients: any[];
  onCreated: () => void;
  isSuperAdmin: boolean;
  userClientId: string | null;
}

// NEW: Interface for created user credentials
interface CreatedUserCredentials {
  email: string;
  password: string;
  displayName: string;
}

export function UserManagement() {
  const [users, setUsers] = useState<UserWithRoles[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState<UserWithRoles | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  
  // NEW: State for credentials popup
  const [showCredentials, setShowCredentials] = useState(false);
  const [userCredentials, setUserCredentials] = useState<CreatedUserCredentials | null>(null);
  
  const { toast } = useToast();
  const { 
    isSuperAdmin, 
    isMSPAdmin, 
    isTenantAdmin, 
    getUserClientId,
    userProfile,
    loading: rbacLoading
  } = useRBAC();

  useEffect(() => {
    if (!rbacLoading && userProfile) {
      console.log('✅ Profile loaded, fetching user data...');
      fetchData();
    } else {
      console.log('⏳ Waiting for profile to load...');
    }
  }, [rbacLoading, userProfile]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const userClientId = getUserClientId();
      
      let usersQuery = supabase
        .from('profiles')
        .select(`
          *,
          clients:client_id(name)
        `)
        .order('created_at', { ascending: false });
      
      if (isSuperAdmin()) {
        console.log('Super admin - fetching all users');
      }
      else if (isMSPAdmin() && userClientId) {
        const { data: accessibleClients } = await supabase
          .from('clients')
          .select('id')
          .or(`id.eq.${userClientId},parent_msp_id.eq.${userClientId}`);
        
        const clientIds = accessibleClients?.map(c => c.id) || [userClientId];
        
        if (clientIds.length > 0) {
          usersQuery = usersQuery.in('client_id', clientIds);
        }
      }
      else if (isTenantAdmin() && userClientId) {
        usersQuery = usersQuery.eq('client_id', userClientId);
      }
      else {
        usersQuery = usersQuery.eq('client_id', 'none');
      }

      let clientsQuery;
      if (isSuperAdmin()) {
        clientsQuery = supabase
          .from('clients')
          .select('*')
          .order('created_at', { ascending: false });
      } else if (isMSPAdmin() && userClientId) {
        clientsQuery = supabase
          .from('clients')
          .select('*')
          .or(`id.eq.${userClientId},parent_msp_id.eq.${userClientId}`)
          .order('created_at', { ascending: false });
      } else if (isTenantAdmin() && userClientId) {
        clientsQuery = supabase
          .from('clients')
          .select('*')
          .eq('id', userClientId);
      } else {
        clientsQuery = supabase
          .from('clients')
          .select('*')
          .eq('id', 'none');
      }

      const [usersResponse, rolesResponse, clientsResponse] = await Promise.all([
        usersQuery,
        supabase.from('roles').select('*'),
        clientsQuery
      ]);

      if (usersResponse.error) {
        console.error('Error fetching users:', usersResponse.error);
        throw usersResponse.error;
      }

      const { data: userRolesData } = await supabase
        .from('user_roles')
        .select(`
          user_id,
          roles(*)
        `);

      if (usersResponse.data) {
        const usersWithRoles = usersResponse.data.map(user => {
          const userRoles = userRolesData?.filter(ur => ur.user_id === user.user_id) || [];
          return {
            ...user,
            id: user.user_id,
            roles: userRoles.map((ur: any) => ur.roles).filter(Boolean)
          };
        });
        setUsers(usersWithRoles);
      }

      setRoles(rolesResponse.data || []);
      setClients(clientsResponse.data || []);
    } catch (error) {
      console.error('❌ Error fetching data:', error);
      toast({
        title: "Error",
        description: "Failed to fetch user data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const assignRole = async (userId: string, roleId: string) => {
    try {
      const { error } = await supabase
        .from('user_roles')
        .insert({ user_id: userId, role_id: roleId });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Role assigned successfully",
      });
      fetchData();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to assign role",
        variant: "destructive",
      });
    }
  };

  const removeRole = async (userId: string, roleId: string) => {
    try {
      const { error } = await supabase
        .from('user_roles')
        .delete()
        .match({ user_id: userId, role_id: roleId });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Role removed successfully",
      });
      fetchData();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to remove role",
        variant: "destructive",
      });
    }
  };

  const updateUserProfile = async (userId: string, updates: Partial<UserProfile>) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', userId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "User updated successfully",
      });
      setIsDialogOpen(false);
      fetchData();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update user",
        variant: "destructive",
      });
    }
  };

  // NEW: Function to handle successful user creation with credentials
  const handleUserCreated = (credentials: CreatedUserCredentials) => {
    setUserCredentials(credentials);
    setShowCredentials(true);
    setIsCreateDialogOpen(false);
    fetchData();
  };

  // NEW: Copy to clipboard function
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: 'Copied',
      description: 'Copied to clipboard',
    });
  };

  if (rbacLoading || loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin mr-2" />
        <span>Loading users...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-semibold">Users ({users.length})</h2>
        <div className="flex gap-2">
          <Button variant="outline" onClick={fetchData}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create User
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New User</DialogTitle>
              </DialogHeader>
              <UserCreateForm
                roles={roles}
                clients={clients}
                onCreated={handleUserCreated}
                isSuperAdmin={isSuperAdmin()}
                userClientId={getUserClientId()}
              />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* NEW: Credentials Popup Dialog */}
      <Dialog open={showCredentials} onOpenChange={setShowCredentials}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-soc-success">
              <CheckCircle className="h-5 w-5" />
              User Created Successfully
            </DialogTitle>
          </DialogHeader>
          
          {userCredentials && (
            <div className="space-y-4">
              <Alert className="border-soc-danger/50 bg-gradient-to-br from-soc-danger/5 to-soc-danger/10">
                <AlertDescription className="text-sm">
                  <strong className="text-soc-danger">⚠️ Save these credentials now!</strong>
                  <br />
                  The password will not be shown again.
                </AlertDescription>
              </Alert>

              <div className="space-y-3">
                <div>
                  <Label className="text-xs text-muted-foreground flex items-center gap-1">
                    <UserIcon className="h-3 w-3" />
                    User Name
                  </Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Input 
                      value={userCredentials.displayName} 
                      readOnly 
                      className="bg-soc-surface border-border text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(userCredentials.displayName)}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                <div>
                  <Label className="text-xs text-muted-foreground">Email Address</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Input 
                      value={userCredentials.email} 
                      readOnly 
                      className="bg-soc-surface border-border text-sm"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(userCredentials.email)}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                <div className="p-3 rounded-lg border-2 border-soc-danger/50 bg-gradient-to-br from-soc-danger/5 to-soc-danger/10">
                  <Label className="text-xs font-bold text-soc-danger flex items-center gap-1">
                    <Key className="h-3 w-3" />
                    Password (ONE-TIME VIEW)
                  </Label>
                  <div className="flex items-center gap-2 mt-2">
                    <Input 
                      type="text" 
                      value={userCredentials.password} 
                      readOnly 
                      className="font-mono font-bold bg-card border-soc-danger/50 text-soc-danger text-sm"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="bg-soc-danger hover:bg-soc-danger/90"
                      onClick={() => copyToClipboard(userCredentials.password)}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </div>

              <Button 
                onClick={() => {
                  setShowCredentials(false);
                  setUserCredentials(null);
                }} 
                className="w-full bg-gradient-primary hover:opacity-90"
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Done
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {users.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No users found. Create your first user to get started.
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Display Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Tenant Level</TableHead>
              <TableHead>Roles</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>{user.display_name || 'N/A'}</TableCell>
                <TableCell>{user.email || 'N/A'}</TableCell>
                <TableCell>
                  {user.clients?.name || (user.client_id ? 'Unknown Client' : 'No Client')}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">
                    {user.tenant_level || 'user'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {user.roles.length > 0 ? (
                      user.roles.map((role) => (
                        <Badge key={role.id} variant="secondary">
                          {role.name}
                        </Badge>
                      ))
                    ) : (
                      <Badge variant="outline">No roles</Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingUser(user);
                      setIsDialogOpen(true);
                    }}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
          </DialogHeader>
          {editingUser && (
            <UserForm
              user={editingUser}
              roles={roles}
              clients={clients}
              onSubmit={updateUserProfile}
              onAssignRole={assignRole}
              onRemoveRole={removeRole}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// UPDATED: UserCreateForm Component with credentials callback
function UserCreateForm({ roles, clients, onCreated, isSuperAdmin, userClientId }: UserCreateFormProps) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [clientId, setClientId] = useState(userClientId || '');
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [generatePassword, setGeneratePassword] = useState(true);
  const [customPassword, setCustomPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { isMSPAdmin, isTenantAdmin } = useRBAC();

  const availableRoles = roles.filter(role => {
    if (isSuperAdmin) return true;
    if (isMSPAdmin()) {
      return role.name !== 'Super Admin';
    }
    if (isTenantAdmin()) {
      return !['Super Admin', 'Tenant Admin', 'MSP Admin'].includes(role.name);
    }
    return false;
  });

  const generateSecurePassword = (): string => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !displayName) return;

    if (!clientId || clientId === 'none') {
      toast({
        title: 'Error',
        description: 'Please select a client for this user',
        variant: 'destructive',
      });
      return;
    }

    if (isTenantAdmin() && clientId !== userClientId) {
      toast({
        title: 'Error',
        description: 'You can only create users for your own client',
        variant: 'destructive',
      });
      return;
    }

    try {
      setLoading(true);

      const password = generatePassword ? generateSecurePassword() : customPassword;

      const roleNames = roles
        .filter(r => selectedRoleIds.includes(r.id))
        .map(r => r.name);

      const { data: fnResult, error: fnError } = await supabase.functions.invoke('create-tenant-user', {
        body: {
          email,
          password,
          display_name: displayName,
          client_id: clientId,
          tenant_level: 'user',
          role_names: roleNames
        }
      });

      if (fnError) throw fnError;

      // Pass credentials to parent component
      onCreated({
        email,
        password,
        displayName
      });

      // Reset form
      setEmail('');
      setDisplayName('');
      setClientId(userClientId || '');
      setSelectedRoleIds([]);
      setGeneratePassword(true);
      setCustomPassword('');

    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to create user',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="email">Email Address</Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter email address"
          required
        />
      </div>

      <div>
        <Label htmlFor="displayName">Display Name</Label>
        <Input
          id="displayName"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Enter display name"
          required
        />
      </div>

      <div>
        <Label htmlFor="client">Client *</Label>
        <Select 
          value={clientId} 
          onValueChange={setClientId} 
          disabled={isTenantAdmin()}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select a client" />
          </SelectTrigger>
          <SelectContent>
            {clients.map((client) => (
              <SelectItem key={client.id} value={client.id}>
                {client.name}
                {client.tenant_type === 'msp_tenant' && (
                  <Badge variant="outline" className="ml-2">MSP</Badge>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isTenantAdmin() && (
          <p className="text-sm text-muted-foreground mt-1">
            Users will be created for your client only
          </p>
        )}
      </div>

      <div>
        <Label>Assign Roles</Label>
        <div className="space-y-2 max-h-48 overflow-y-auto border rounded-md p-3">
          {availableRoles.length === 0 ? (
            <p className="text-sm text-muted-foreground">No roles available</p>
          ) : (
            availableRoles.map((role) => (
              <div key={role.id} className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id={role.id}
                  checked={selectedRoleIds.includes(role.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedRoleIds([...selectedRoleIds, role.id]);
                    } else {
                      setSelectedRoleIds(selectedRoleIds.filter(id => id !== role.id));
                    }
                  }}
                  className="rounded"
                />
                <Label htmlFor={role.id} className="font-normal cursor-pointer">
                  {role.name}
                  {role.description && (
                    <span className="text-xs text-muted-foreground block">
                      {role.description}
                    </span>
                  )}
                </Label>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="generatePassword"
            checked={generatePassword}
            onChange={(e) => setGeneratePassword(e.target.checked)}
            className="rounded"
          />
          <Label htmlFor="generatePassword">Auto-generate secure password</Label>
        </div>
        {!generatePassword && (
          <div>
            <Label htmlFor="customPassword">Custom Password</Label>
            <Input
              id="customPassword"
              type="password"
              value={customPassword}
              onChange={(e) => setCustomPassword(e.target.value)}
              placeholder="Enter custom password (min 8 characters)"
              required={!generatePassword}
              minLength={8}
            />
          </div>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? 'Creating User...' : 'Create User'}
      </Button>
    </form>
  );
}

// UserForm Component (unchanged)
function UserForm({ user, roles, clients, onSubmit, onAssignRole, onRemoveRole }: UserFormProps) {
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [clientId, setClientId] = useState(user?.client_id || '');
  const [selectedRoleId, setSelectedRoleId] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (user) {
      onSubmit(user.id, {
        display_name: displayName,
        client_id: clientId === 'none' ? null : clientId
      });
    }
  };

  const handleAssignRole = () => {
    if (user && selectedRoleId) {
      onAssignRole(user.id, selectedRoleId);
      setSelectedRoleId('');
    }
  };

  const handleRemoveRole = (roleId: string) => {
    if (user) {
      onRemoveRole(user.id, roleId);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="displayName">Display Name</Label>
        <Input
          id="displayName"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Enter display name"
        />
      </div>

      <div>
        <Label htmlFor="client">Client</Label>
        <Select value={clientId} onValueChange={setClientId}>
          <SelectTrigger>
            <SelectValue placeholder="Select a client" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No Client</SelectItem>
            {clients.map((client) => (
              <SelectItem key={client.id} value={client.id}>
                {client.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button type="submit" className="w-full">
        Update User
      </Button>

      {user && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Role Management</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Select value={selectedRoleId} onValueChange={setSelectedRoleId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select role to assign" />
                </SelectTrigger>
                <SelectContent>
                  {roles
                    .filter(role => !user.roles.some(userRole => userRole.id === role.id))
                    .map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {role.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Button onClick={handleAssignRole} disabled={!selectedRoleId}>
                Assign
              </Button>
            </div>

            <div className="space-y-2">
              <Label>Current Roles</Label>
              <div className="flex flex-wrap gap-2">
                {user.roles.map((role) => (
                  <Badge key={role.id} variant="secondary" className="flex items-center gap-1">
                    {role.name}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-4 w-4 p-0"
                      onClick={() => handleRemoveRole(role.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </form>
  );
}