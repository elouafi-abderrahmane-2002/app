import { useRBAC } from '@/hooks/useRBAC';
import { Navigate, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { UserManagement } from '@/components/admin/UserManagement';
import { RoleManagement } from '@/components/admin/RoleManagement';
import { TenantManagement } from '@/components/admin/TenantManagement';
import { Shield, Users, Settings, Building2, ArrowLeft, Loader2 } from 'lucide-react';
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserMenu } from "@/components/auth/UserMenu";
import { useAuth } from '@/hooks/useAuth';

export default function Admin() {
  const { user, loading: authLoading } = useAuth();
  const { isSuperAdmin, isMSPAdmin, isTenantAdmin, isAdmin, loading: rbacLoading, userProfile } = useRBAC();
  const navigate = useNavigate();

  console.log('=== ADMIN PAGE DEBUG ===');
  console.log('Auth Loading:', authLoading);
  console.log('RBAC Loading:', rbacLoading);
  console.log('User:', user?.email);
  console.log('User Profile:', userProfile);
  console.log('isAdmin():', isAdmin());

  // CRITICAL: Wait for BOTH auth AND profile to load
  const isLoading = authLoading || rbacLoading || !userProfile;

  if (isLoading) {
    console.log('⏳ Still loading...');
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading admin panel...</span>
        </div>
      </div>
    );
  }

  // NOW check admin access - profile is loaded
  if (!isAdmin()) {
    console.log('❌ Access denied - user is not admin');
    return <Navigate to="/" replace />;
  }

  console.log('✅ Admin access granted');

  // Determine which tabs to show
  const showRoles = isSuperAdmin();
  const showTenants = isSuperAdmin() || isMSPAdmin();
  
  // Calculate grid columns based on visible tabs
  let gridCols = 'grid-cols-1';
  let visibleTabsCount = 1; // Users tab always visible
  if (showRoles) visibleTabsCount++;
  if (showTenants) visibleTabsCount++;
  
  if (visibleTabsCount === 2) gridCols = 'grid-cols-2';
  if (visibleTabsCount === 3) gridCols = 'grid-cols-3';

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button 
                variant="ghost" 
                onClick={() => navigate('/')}
                className="text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Dashboard
              </Button>
              
              <div className="h-6 w-px bg-border" />
              
              <div className="flex items-center gap-2">
                <Shield className="h-8 w-8 text-primary" />
                <div>
                  <h1 className="text-2xl font-bold">Admin Panel</h1>
                  <p className="text-muted-foreground text-sm">
                    {isSuperAdmin() && 'Super Admin'}
                    {isMSPAdmin() && !isSuperAdmin() && 'MSP Admin'}
                    {isTenantAdmin() && !isMSPAdmin() && !isSuperAdmin() && 'Tenant Admin'}
                  </p>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto p-6 space-y-6">
        <Tabs defaultValue="users" className="space-y-4">
          <TabsList className={`grid w-full ${gridCols}`}>
            <TabsTrigger value="users" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              User Management
            </TabsTrigger>
            
            {/* Only Super Admin can manage roles */}
            {showRoles && (
              <TabsTrigger value="roles" className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                Role Management
              </TabsTrigger>
            )}
            
            {/* Super Admin and MSP Admin can manage tenants */}
            {showTenants && (
              <TabsTrigger value="tenants" className="flex items-center gap-2">
                <Building2 className="h-4 w-4" />
                Tenant Management
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="users">
            <Card>
              <CardHeader>
                <CardTitle>User Management</CardTitle>
                <CardDescription>
                  Manage user accounts, assign roles, and control access permissions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <UserManagement />
              </CardContent>
            </Card>
          </TabsContent>

          {showRoles && (
            <TabsContent value="roles">
              <Card>
                <CardHeader>
                  <CardTitle>Role Management</CardTitle>
                  <CardDescription>
                    Create and manage roles with specific permission sets.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <RoleManagement />
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {showTenants && (
            <TabsContent value="tenants">
              <Card>
                <CardHeader>
                  <CardTitle>Tenant Management</CardTitle>
                  <CardDescription>
                    {isSuperAdmin() 
                      ? 'Create and manage MSP tenants and regular clients.' 
                      : 'Create and manage sub-client tenants under your MSP.'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <TenantManagement />
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </main>
    </div>
  );
}