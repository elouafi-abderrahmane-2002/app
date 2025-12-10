import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useRBAC } from "@/hooks/useRBAC";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserMenu } from "@/components/auth/UserMenu";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ClientMonitorDashboard } from "@/components/ClientMonitorDashboard";
import { ReportsTab } from "@/components/reports/ReportsTab";
import { SettingsTab } from "@/components/settings/SettingsTab";
import { AIAssistant } from "@/components/AIAssistant";
import { AssetThreatsView } from "@/components/AssetThreatsView";
import { KnowledgeManager } from "@/components/KnowledgeManager";
import { 
  Loader2,
  Monitor,
  Server,
  Zap,
  Database,
  FileText,
  History,
  Settings,
  ArrowLeft,
  XCircle
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const ClientWorkspace = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin, isSuperAdmin, isMSPAdmin } = useRBAC();
  
  const [activeTab, setActiveTab] = useState('monitor');
  const [aiContext, setAiContext] = useState<{type: 'asset' | 'threat', data: any} | null>(null);

  // Function to analyze with AI
  const handleAnalyzeWithAI = (type: 'asset' | 'threat', data: any) => {
    setAiContext({ type, data });
    setActiveTab('ai-assistant');
  };

  // Fetch client by slug - NO ACCESS CHECK
  const { data: client, isLoading: clientLoading, error: clientError } = useQuery({
    queryKey: ['client-by-slug', slug],
    queryFn: async () => {
      if (!slug) throw new Error('No client slug provided');

      console.log('Fetching client with slug:', slug);

      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('slug', slug)
        .single();

      if (error) {
        console.error('Error fetching client:', error);
        throw error;
      }
      
      if (!data) {
        throw new Error('Client not found');
      }

      console.log('Client loaded successfully:', data);
      return data;
    },
    enabled: !!slug,
    retry: false
  });

  // Fetch assets for this client
  const { data: assets = [] } = useQuery({
    queryKey: ['assets', client?.id],
    queryFn: async () => {
      if (!client?.id) return [];
      
      const { data, error } = await supabase
        .from('assets')
        .select('*')
        .eq('client_id', client.id)
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('Error fetching assets:', error);
        return [];
      }
      return data || [];
    },
    enabled: !!client?.id
  });

  // Fetch logs for this client
  const { data: logs = [] } = useQuery({
    queryKey: ['logs', client?.id],
    queryFn: async () => {
      if (!client?.id) return [];
      
      const { data, error } = await supabase
        .from('logs')
        .select('*')
        .eq('client_id', client.id)
        .order('timestamp', { ascending: false })
        .limit(100);
      
      if (error) {
        console.error('Error fetching logs:', error);
        return [];
      }
      return data || [];
    },
    enabled: !!client?.id
  });

  // Loading state
  if (clientLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading client workspace...</span>
        </div>
      </div>
    );
  }

  // Error state - only if client truly doesn't exist
  if (clientError || !client) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-card/50 backdrop-blur">
          <div className="container mx-auto px-6 py-4">
            <div className="flex items-center justify-between">
              <Link to="/">
                <Button variant="ghost">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Dashboard
                </Button>
              </Link>
              <UserMenu />
            </div>
          </div>
        </header>
        
        <main className="container mx-auto px-6 py-20">
          <Card className="max-w-2xl mx-auto">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-500">
                <XCircle className="h-6 w-6" />
                Client Not Found
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-muted-foreground">
                The client "{slug}" does not exist or has been removed.
              </p>
              <Button onClick={() => navigate('/')} className="w-full">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Return to Dashboard
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // Main workspace view
  return (
    <div className="min-h-screen bg-background">
      {/* Header with Conditional "All Clients" Button */}
      <header className="border-b border-border bg-card/50 backdrop-blur sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              {/* Only show "All Clients" button for Super Admin and MSP Admin */}
              {(isSuperAdmin() || isMSPAdmin()) && (
                <>
                  <Link to="/">
                    <Button 
                      variant="ghost"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      All Clients
                    </Button>
                  </Link>
                  <div className="h-6 w-px bg-border" />
                </>
              )}
              
              <div className="flex items-center space-x-3">
                <img 
                  src="/LOGO_ND_WHITE.png" 
                  alt="NextDefense Logo" 
                  className="h-8 w-auto"
                />
                <div>
                  <h1 className="text-xl font-bold">{client.name}</h1>
                  <p className="text-muted-foreground text-sm">Security Workspace</p>
                </div>
              </div>
            </div>
            
            {/* RIGHT SIDE: Theme Toggle + Admin Panel + User Menu */}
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

      {/* Main Content */}
      <main className="container mx-auto px-6 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-7 lg:grid-cols-7 bg-card border border-border">
            <TabsTrigger value="monitor">
              <Monitor className="h-4 w-4 mr-2" />
              Monitor
            </TabsTrigger>
            <TabsTrigger value="assets">
              <Server className="h-4 w-4 mr-2" />
              Assets
            </TabsTrigger>
            <TabsTrigger value="ai-assistant">
              <Zap className="h-4 w-4 mr-2" />
              AI Assistant
            </TabsTrigger>
            <TabsTrigger value="knowledge">
              <Database className="h-4 w-4 mr-2" />
              RAG Knowledge
            </TabsTrigger>
            <TabsTrigger value="reports">
              <FileText className="h-4 w-4 mr-2" />
              Reports
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="h-4 w-4 mr-2" />
              History
            </TabsTrigger>
            <TabsTrigger value="settings">
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="monitor">
            <ClientMonitorDashboard 
              clientId={client.id}
              logs={logs}
              assets={assets}
              onAnalyzeWithAI={handleAnalyzeWithAI}
            />
          </TabsContent>

       <TabsContent value="assets">
  <AssetThreatsView 
    clientId={client.id}
    assets={assets}
    logs={logs}
    onAnalyzeWithAI={handleAnalyzeWithAI}  // ✅ ADD THIS LINE!
  />
</TabsContent>

          <TabsContent value="ai-assistant">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AIAssistant 
                clientId={client.id}
                clientName={client.name}
                initialContext={aiContext}
                onContextCleared={() => setAiContext(null)}
              />
              <KnowledgeManager 
                clientId={client.id}
                clientName={client.name}
              />
            </div>
          </TabsContent>

          <TabsContent value="knowledge">
            <KnowledgeManager 
              clientId={client.id}
              clientName={client.name}
            />
          </TabsContent>

          <TabsContent value="reports">
            <ReportsTab 
              clientName={client.name}
              logs={logs}
              assets={assets}
            />
          </TabsContent>

          <TabsContent value="history">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <History className="h-5 w-5" />
                  Event History
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8">
                  <p className="text-muted-foreground">Historical event analysis coming soon</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings">
            <SettingsTab 
              apiKeyConfigured={true}
              onApiKeyConfigured={() => {}}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default ClientWorkspace;