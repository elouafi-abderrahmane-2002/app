import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export type Permission = 
  | 'manage_users'
  | 'manage_roles' 
  | 'view_all_clients'
  | 'manage_clients'
  | 'view_logs'
  | 'manage_logs'
  | 'view_assets'
  | 'manage_assets'
  | 'view_reports'
  | 'manage_reports';

export interface UserProfile {
  id: string;
  user_id: string;
  display_name: string | null;
  email: string | null;
  client_id: string | null;
  tenant_level: string | null;
  parent_msp_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  permissions: Permission[];
  created_at: string;
  updated_at: string;
}

export function useRBAC() {
  const { user } = useAuth();
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.id) {
      fetchUserProfileAndPermissions();
    } else {
      setPermissions([]);
      setUserProfile(null);
      setLoading(false);
    }
  }, [user?.id]);

  const fetchUserProfileAndPermissions = async () => {
    if (!user?.id) return;

    try {
      // Fetch profile using user_id column
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (profileError) {
        console.error('Error fetching profile:', profileError);
      }

      console.log('Fetched user profile:', profile);
      setUserProfile(profile);

      // Call the function to get user permissions
      const { data: permissionsData, error: permError } = await supabase.rpc('get_user_permissions', {
        user_uuid: user.id
      });

      if (permError) {
        console.error('Error fetching permissions:', permError);
      }

      console.log('User permissions:', permissionsData);
      setPermissions(permissionsData || []);
    } catch (error) {
      console.error('Error fetching user permissions:', error);
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  };

  const hasPermission = (permission: Permission): boolean => {
    return permissions.includes(permission);
  };

  const hasAnyPermission = (requiredPermissions: Permission[]): boolean => {
    return requiredPermissions.some(permission => permissions.includes(permission));
  };

  const isSuperAdmin = (): boolean => {
    // Check tenant_level first - this is the primary indicator
    if (userProfile?.tenant_level === 'super_admin') {
      return true;
    }
    return false;
  };

  const isMSPAdmin = (): boolean => {
    // Check tenant_level
    if (userProfile?.tenant_level === 'msp_admin') {
      return true;
    }
    return false;
  };

  const isTenantAdmin = (): boolean => {
    // Check tenant_level
    if (userProfile?.tenant_level === 'tenant_admin') {
      return true;
    }
    return false;
  };

  const isAdmin = (): boolean => {
    return isSuperAdmin() || isMSPAdmin() || isTenantAdmin();
  };

  const canAccessClient = (clientId: string): boolean => {
    if (isSuperAdmin()) return true;
    if (userProfile?.client_id === clientId) return true;
    
    // MSP admins can access their sub-clients (checked via parent_msp_id in queries)
    return false;
  };

  const getUserClientId = (): string | null => {
    const clientId = userProfile?.client_id || null;
    console.log('getUserClientId returning:', clientId, 'tenant_level:', userProfile?.tenant_level);
    return clientId;
  };

  const canCreateTenants = (): boolean => {
    return isSuperAdmin() || isMSPAdmin();
  };

  const canCreateUsers = (): boolean => {
    return isSuperAdmin() || isMSPAdmin() || isTenantAdmin();
  };

  const getMSPLevel = (): 'super_admin' | 'msp_admin' | 'tenant_admin' | 'user' => {
    if (isSuperAdmin()) return 'super_admin';
    if (isMSPAdmin()) return 'msp_admin';
    if (isTenantAdmin()) return 'tenant_admin';
    return 'user';
  };

  // Get clients accessible by the current user
  const getAccessibleClientIds = async (): Promise<string[]> => {
    if (isSuperAdmin()) {
      // Super admin has access to all clients
      const { data } = await supabase.from('clients').select('id');
      return data?.map(c => c.id) || [];
    }

    if (isMSPAdmin()) {
      // MSP admin has access to their client and all sub-clients
      const userClientId = getUserClientId();
      if (!userClientId) return [];

      const { data } = await supabase
        .from('clients')
        .select('id')
        .or(`id.eq.${userClientId},parent_msp_id.eq.${userClientId}`);
      
      return data?.map(c => c.id) || [];
    }

    if (isTenantAdmin()) {
      // Tenant admin only has access to their own client
      const userClientId = getUserClientId();
      return userClientId ? [userClientId] : [];
    }

    return [];
  };

  return {
    permissions,
    userProfile,
    loading,
    hasPermission,
    hasAnyPermission,
    isSuperAdmin,
    isMSPAdmin,
    isTenantAdmin,
    isAdmin,
    canAccessClient,
    getUserClientId,
    canCreateTenants,
    canCreateUsers,
    getMSPLevel,
    getAccessibleClientIds,
    refetch: fetchUserProfileAndPermissions
  };
}