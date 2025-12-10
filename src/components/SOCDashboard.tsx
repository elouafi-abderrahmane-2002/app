import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { UserMenu } from "@/components/auth/UserMenu";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useRBAC } from "@/hooks/useRBAC";
import { Link } from "react-router-dom";
import { 
  Shield, 
  Users, 
  Activity, 
  AlertTriangle, 
  CheckCircle, 
  Server,
  Settings,
  Eye,
  Loader2,
  Search,
  Filter,
  X
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type FilterType = 'all' | 'msp' | 'regular' | 'sub-client';
type SortType = 'name' | 'alerts' | 'assets' | 'recent';

const SOCDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { 
    isSuperAdmin, 
    isMSPAdmin,
    isTenantAdmin,
    isAdmin,
    getUserClientId,
    userProfile,
    permissions 
  } = useRBAC();
  
  // Filter and search states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [sortBy, setSortBy] = useState<SortType>('name');
  
  // Debug logging
  useEffect(() => {
    console.log('=== DEBUG INFO ===');
    console.log('User:', user);
    console.log('User Profile:', userProfile);
    console.log('isSuperAdmin():', isSuperAdmin());
    console.log('isMSPAdmin():', isMSPAdmin());
    console.log('getUserClientId():', getUserClientId());
    console.log('Permissions:', permissions);
  }, [user, userProfile, permissions]);

  // Fetch clients data with proper hierarchy support
  const { data: clients = [], isLoading: clientsLoading } = useQuery({
    queryKey: ['clients', isSuperAdmin(), isMSPAdmin(), getUserClientId()],
    queryFn: async () => {
      console.log('Fetching clients...');
      
      let query = supabase
        .from('clients')
        .select(`
          *,
          parent_msp:parent_msp_id(name, slug)
        `)
        .order('created_at', { ascending: false });
      
      // Super admins see all clients
      if (isSuperAdmin()) {
        console.log('Super admin - fetching all clients');
      }
      // MSP admins see their client and sub-clients
      else if (isMSPAdmin()) {
        const userClientId = getUserClientId();
        console.log('MSP admin - fetching client and sub-clients for:', userClientId);
        
        if (userClientId) {
          query = query.or(`id.eq.${userClientId},parent_msp_id.eq.${userClientId}`);
        } else {
          return [];
        }
      }
      // Regular tenant admins and users see only their client
      else {
        const userClientId = getUserClientId();
        console.log('Regular user - fetching single client:', userClientId);
        
        if (userClientId) {
          query = query.eq('id', userClientId);
        } else {
          console.log('No client_id found for user');
          return [];
        }
      }
      
      const { data, error } = await query;
      
      if (error) {
        console.error('Error fetching clients:', error);
        throw error;
      }
      
      console.log('Fetched clients:', data);
      return data || [];
    },
  });

  // Fetch all logs and assets for dashboard overview
  const { data: allLogs = [] } = useQuery({
    queryKey: ['all-logs', isSuperAdmin(), getUserClientId()],
    queryFn: async () => {
      let query = supabase
        .from('logs')
        .select('*')
        .order('timestamp', { ascending: false });
      
      if (!isSuperAdmin()) {
        const userClientId = getUserClientId();
        if (userClientId) {
          query = query.eq('client_id', userClientId);
        } else {
          return [];
        }
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const { data: allAssets = [] } = useQuery({
    queryKey: ['all-assets', isSuperAdmin(), getUserClientId()],
    queryFn: async () => {
      let query = supabase
        .from('assets')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (!isSuperAdmin()) {
        const userClientId = getUserClientId();
        if (userClientId) {
          query = query.eq('client_id', userClientId);
        } else {
          return [];
        }
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  // Filter and sort clients
  const filteredAndSortedClients = useMemo(() => {
    let filtered = clients;

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(client => 
        client.name.toLowerCase().includes(query) ||
        client.email.toLowerCase().includes(query) ||
        client.slug.toLowerCase().includes(query)
      );
    }

    // Apply type filter
    if (filterType !== 'all') {
      filtered = filtered.filter(client => {
        switch (filterType) {
          case 'msp':
            return client.tenant_type === 'msp_tenant' && !client.parent_msp_id;
          case 'regular':
            return client.tenant_type === 'regular' && !client.parent_msp_id;
          case 'sub-client':
            return client.parent_msp_id !== null;
          default:
            return true;
        }
      });
    }

    // Apply sorting
    const sorted = [...filtered].sort((a, b) => {
      const aAssets = allAssets.filter(asset => asset.client_id === a.id).length;
      const bAssets = allAssets.filter(asset => asset.client_id === b.id).length;
      const aAlerts = allLogs.filter(log => log.client_id === a.id && (log.severity === 'high' || log.severity === 'critical')).length;
      const bAlerts = allLogs.filter(log => log.client_id === b.id && (log.severity === 'high' || log.severity === 'critical')).length;

      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'alerts':
          return bAlerts - aAlerts;
        case 'assets':
          return bAssets - aAssets;
        case 'recent':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        default:
          return 0;
      }
    });

    return sorted;
  }, [clients, searchQuery, filterType, sortBy, allLogs, allAssets]);

  // Auto-redirect Tenant Admins and Regular Users to their client workspace
  useEffect(() => {
    if (!clientsLoading && clients.length === 1 && !isSuperAdmin() && !isMSPAdmin()) {
      const client = clients[0];
      if (client.slug) {
        console.log('✅ Auto-redirecting Tenant Admin/Regular User to client workspace:', client.slug);
        navigate(`/client/${client.slug}/monitor`, { replace: true });
      }
    }
  }, [clients, clientsLoading, isSuperAdmin, isMSPAdmin, navigate]);

  // Clear all filters
  const clearFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setSortBy('name');
  };

  const hasActiveFilters = searchQuery || filterType !== 'all' || sortBy !== 'name';

  if (clientsLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading ThreatRadar Dashboard...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <img 
                src="/LOGO_ND_WHITE.png" 
                alt="NextDefense Logo" 
                className="h-10 w-auto"
              />
              <div>
                <h1 className="text-2xl font-bold text-white">
                  ThreatRadar by NextDefense
                </h1>
                <p className="text-muted-foreground text-sm">Advanced Threat Detection Platform</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <ThemeToggle />
              {isAdmin() && (
                <Link to="/admin">
                  <Button variant="outline" size="sm">
                    <Settings className="h-4 w-4 mr-2" />
                    Admin Panel
                  </Button>
                </Link>
              )}
              <UserMenu />
            </div>
          </div>
        </div>
      </header>

      {/* Main Dashboard */}
      <main className="container mx-auto px-6 py-8">
        {/* Overview Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="border-soc-primary/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Tenant Clients</CardTitle>
              <Users className="h-4 w-4 text-soc-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-soc-primary">{clients.length}</div>
              <p className="text-xs text-muted-foreground">Active monitoring</p>
            </CardContent>
          </Card>

          <Card className="border-soc-danger/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Alerts</CardTitle>
              <AlertTriangle className="h-4 w-4 text-soc-danger" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-soc-danger">
                {allLogs.filter(log => log.severity === 'high' || log.severity === 'critical').length}
              </div>
              <p className="text-xs text-muted-foreground">Require attention</p>
            </CardContent>
          </Card>

          <Card className="border-soc-success/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Protected Assets</CardTitle>
              <CheckCircle className="h-4 w-4 text-soc-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-soc-success">
                {allAssets.length}
              </div>
              <p className="text-xs text-muted-foreground">Under monitoring</p>
            </CardContent>
          </Card>

          <Card className="border-soc-accent/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Uptime</CardTitle>
              <Activity className="h-4 w-4 text-soc-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-soc-accent">99.8%</div>
              <p className="text-xs text-muted-foreground">System availability</p>
            </CardContent>
          </Card>
        </div>

        {/* Tenant Client Selection with Filters */}
        <Card className="shadow-elevated">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  My Tenant Clients
                </CardTitle>
                <CardDescription>
                  Select a tenant client to access their security workspace
                </CardDescription>
              </div>
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="text-muted-foreground"
                >
                  <X className="h-4 w-4 mr-1" />
                  Clear Filters
                </Button>
              )}
            </div>

            {/* Search and Filter Bar */}
            <div className="flex flex-col md:flex-row gap-3 mt-4">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search clients by name, email, or slug..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Filter Type */}
              <Select value={filterType} onValueChange={(value: FilterType) => setFilterType(value)}>
                <SelectTrigger className="w-full md:w-[200px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Clients</SelectItem>
                  <SelectItem value="msp">MSP Tenants</SelectItem>
                  <SelectItem value="regular">Regular Clients</SelectItem>
                  <SelectItem value="sub-client">Sub-Clients</SelectItem>
                </SelectContent>
              </Select>

              {/* Sort By */}
              <Select value={sortBy} onValueChange={(value: SortType) => setSortBy(value)}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Name (A-Z)</SelectItem>
                  <SelectItem value="alerts">Most Alerts</SelectItem>
                  <SelectItem value="assets">Most Assets</SelectItem>
                  <SelectItem value="recent">Most Recent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>

          <CardContent>
            {filteredAndSortedClients.length === 0 ? (
              <div className="text-center py-8">
                {clients.length === 0 ? (
                  <div className="text-muted-foreground">
                    No tenant clients found. {isSuperAdmin() && 'Create your first tenant to get started.'}
                  </div>
                ) : (
                  <div className="text-muted-foreground">
                    No clients match your search criteria. Try adjusting your filters.
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {filteredAndSortedClients.length} of {clients.length} clients
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredAndSortedClients.map((client) => {
                    // Get client-specific stats
                    const clientAssets = allAssets.filter(asset => asset.client_id === client.id).length;
                    const clientAlerts = allLogs
                      .filter(log => log.client_id === client.id && (log.severity === 'high' || log.severity === 'critical'))
                      .length;
                    
                    return (
                      <Card 
                        key={client.id} 
                        className="cursor-pointer transition-all duration-300 hover:shadow-glow hover:border-primary/50 bg-gradient-surface"
                        onClick={() => navigate(`/client/${client.slug}/monitor`)}
                      >
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-lg">{client.name}</CardTitle>
                            <div className="flex gap-2">
                              <Badge 
                                variant="default"
                                className={client.tenant_type === 'msp_tenant' ? 'bg-purple-500' : 'bg-soc-success'}
                              >
                                {client.tenant_type === 'msp_tenant' ? 'MSP' : 'Client'}
                              </Badge>
                            </div>
                          </div>
                          {client.parent_msp && (
                            <div className="flex items-center gap-1 mt-2">
                              <Badge variant="outline" className="text-xs bg-purple-500/10">
                                Sub-client of: {client.parent_msp.name}
                              </Badge>
                            </div>
                          )}
                        </CardHeader>
                        <CardContent className="space-y-2">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">Active Alerts</span>
                            <span className={clientAlerts > 0 ? "text-soc-danger font-medium" : "text-soc-success"}>
                              {clientAlerts}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">Protected Assets</span>
                            <span className="text-soc-accent font-medium">{clientAssets}</span>
                          </div>
                          <Button className="w-full mt-4 bg-gradient-primary hover:opacity-90">
                            <Eye className="h-4 w-4 mr-2" />
                            Access Workspace
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default SOCDashboard;