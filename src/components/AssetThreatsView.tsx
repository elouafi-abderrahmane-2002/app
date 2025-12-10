import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Server, AlertTriangle, Shield, Zap, Search, Eye } from 'lucide-react';
import { format } from 'date-fns';

interface AssetThreatsViewProps {
  clientId: string;
  assets: any[];
  logs: any[];
  onAnalyzeWithAI?: (type: 'asset' | 'threat', data: any) => void;
}

export const AssetThreatsView: React.FC<AssetThreatsViewProps> = ({ 
  clientId,
  assets = [],  // Add default empty array
  logs = [],    // Add default empty array
  onAnalyzeWithAI
}) => {
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Get the selected asset
  const selectedAsset = assets.find(a => a.id === selectedAssetId);

  // Get threats for selected asset
  const assetThreats = selectedAsset ? logs.filter(log => 
    log.host_ip === selectedAsset.ip_address || 
    log.host_name === selectedAsset.name
  ) : [];

  // Filter assets by search
  const filteredAssets = assets.filter(asset =>
    asset.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    asset.ip_address.includes(searchTerm)
  );

  const getSeverityColor = (severity: string) => {
    switch (severity?.toLowerCase()) {
      case 'critical': return 'bg-red-500 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-black';
      case 'low': return 'bg-blue-500 text-white';
      case 'info': return 'bg-gray-500 text-white';
      default: return 'bg-gray-400 text-white';
    }
  };

  const getLabelColor = (label: string) => {
    switch (label) {
      case 'TP': return 'bg-green-500 text-white';
      case 'TN': return 'bg-green-600 text-white';
      case 'FP': return 'bg-red-500 text-white';
      case 'FN': return 'bg-orange-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const getLabelText = (label: string) => {
    switch (label) {
      case 'TP': return 'True Positive';
      case 'TN': return 'True Negative';
      case 'FP': return 'False Positive';
      case 'FN': return 'False Negative';
      default: return 'Unclassified';
    }
  };

  // Show asset detail view if one is selected
  if (selectedAsset) {
    return (
      <div className="space-y-6">
        {/* Header */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <Button 
                  variant="ghost" 
                  onClick={() => setSelectedAssetId(null)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Assets
                </Button>
                <div className="h-6 w-px bg-border" />
                <div className="flex items-center space-x-3">
                  <Server className="h-6 w-6 text-primary" />
                  <div>
                    <h2 className="text-xl font-bold">{selectedAsset.name}</h2>
                    <p className="text-muted-foreground text-sm">Threat Analysis</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge className={selectedAsset.status === 'online' ? 'bg-soc-success' : 'bg-soc-danger'}>
                  {selectedAsset.status}
                </Badge>
                {onAnalyzeWithAI && (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => onAnalyzeWithAI('asset', selectedAsset)}
                  >
                    <Zap className="h-4 w-4 mr-2" />
                    Analyze Asset with AI
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Asset Summary */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="border-soc-primary/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">IP Address</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-mono">{selectedAsset.ip_address}</p>
            </CardContent>
          </Card>
          
          <Card className="border-soc-danger/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Total Threats</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-bold text-soc-danger">{assetThreats.length}</p>
            </CardContent>
          </Card>
          
          <Card className="border-red-500/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Critical Threats</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-bold text-red-500">
                {assetThreats.filter(t => t.severity === 'critical').length}
              </p>
            </CardContent>
          </Card>
          
          <Card className="border-orange-500/20 bg-gradient-to-br from-card to-soc-surface">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Vulnerabilities</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-bold text-orange-500">
                {Array.isArray(selectedAsset.vulnerabilities) ? selectedAsset.vulnerabilities.length : 0}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Threats Table */}
        <Card className="shadow-elevated">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Threat Events for {selectedAsset.name} ({assetThreats.length})
            </CardTitle>
            <CardDescription>
              Detailed view of all security events detected on this asset
            </CardDescription>
          </CardHeader>
          <CardContent>
            {assetThreats.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Event Type</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Alert Name</TableHead>
                      <TableHead>Classification</TableHead>
                      <TableHead>Process</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Comments</TableHead>
                      <TableHead>AI Analysis</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assetThreats.map((threat) => (
                      <TableRow key={threat.event_id} className="hover:bg-muted/50">
                        <TableCell className="font-mono text-xs">
                          {format(new Date(threat.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {threat.event_type || 'Unknown'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={getSeverityColor(threat.severity)}>
                            {threat.severity || 'Unknown'}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate">
                          {threat.alert_name || 'No alert name'}
                        </TableCell>
                        <TableCell>
                          <Badge className={getLabelColor(threat.label)}>
                            {getLabelText(threat.label)}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs max-w-[150px] truncate">
                          {threat.process_name || 'N/A'}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {threat.user_name || 'N/A'}
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant="outline"
                            className={
                              threat.status === 'active' ? 'border-soc-danger text-soc-danger' :
                              threat.status === 'resolved' ? 'border-soc-success text-soc-success' :
                              'border-soc-warning text-soc-warning'
                            }
                          >
                            {threat.status || 'Unknown'}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate">
                          {threat.comments || 'No comments'}
                        </TableCell>
                        <TableCell>
                          {onAnalyzeWithAI && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onAnalyzeWithAI('threat', threat)}
                              title="Analyze this threat with AI"
                            >
                              <Zap className="h-3 w-3 mr-1" />
                              Analyze
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12">
                <AlertTriangle className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Threats Detected</h3>
                <p className="text-muted-foreground">
                  This asset has no recorded security events or threats.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Vulnerabilities Section */}
        {Array.isArray(selectedAsset.vulnerabilities) && selectedAsset.vulnerabilities.length > 0 && (
          <Card className="shadow-elevated">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Known Vulnerabilities ({selectedAsset.vulnerabilities.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {selectedAsset.vulnerabilities.map((vuln: any, index: number) => (
                  <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{vuln.cve || vuln.name || 'Unknown CVE'}</p>
                      <p className="text-sm text-muted-foreground">
                        {vuln.description || 'No description available'}
                      </p>
                    </div>
                    <Badge className={getSeverityColor(vuln.severity)}>
                      {vuln.severity || 'Unknown'}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // Show assets list view
  return (
    <div className="space-y-6">
      {/* Assets Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-soc-primary/20 bg-gradient-to-br from-card to-soc-surface">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Total Assets</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-soc-primary">{assets.length}</p>
          </CardContent>
        </Card>
        <Card className="border-soc-success/20 bg-gradient-to-br from-card to-soc-surface">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Online</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-soc-success">
              {assets.filter(a => a.status === 'online').length}
            </p>
          </CardContent>
        </Card>
        <Card className="border-soc-danger/20 bg-gradient-to-br from-card to-soc-surface">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Offline</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-soc-danger">
              {assets.filter(a => a.status === 'offline').length}
            </p>
          </CardContent>
        </Card>
        <Card className="border-orange-500/20 bg-gradient-to-br from-card to-soc-surface">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">With Threats</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-orange-500">
              {assets.filter(a => logs.some(l => l.host_ip === a.ip_address || l.host_name === a.name)).length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Assets Table */}
      <Card className="shadow-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5" />
            Assets & Threats ({assets.length})
          </CardTitle>
          <CardDescription>
            Click "View Details" to analyze threats or use "Analyze" for AI-powered asset assessment
          </CardDescription>
          <div className="flex items-center space-x-2 mt-4">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search assets by name or IP..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-md"
            />
          </div>
        </CardHeader>
        <CardContent>
          {filteredAssets.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Asset Name</TableHead>
                    <TableHead>IP Address</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Threats</TableHead>
                    <TableHead>Vulnerabilities</TableHead>
                    <TableHead>Actions</TableHead>
                    <TableHead>AI Analysis</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAssets.map((asset) => {
                    const assetThreatsCount = logs.filter(l => 
                      l.host_ip === asset.ip_address || l.host_name === asset.name
                    ).length;
                    const vulnCount = Array.isArray(asset.vulnerabilities) ? asset.vulnerabilities.length : 0;

                    return (
                      <TableRow 
                        key={asset.id}
                        className="hover:bg-muted/50"
                      >
                        <TableCell className="font-medium">{asset.name}</TableCell>
                        <TableCell className="font-mono text-xs">{asset.ip_address}</TableCell>
                        <TableCell>
                          <Badge className={asset.status === 'online' ? 'bg-soc-success' : 'bg-soc-danger'}>
                            {asset.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={assetThreatsCount > 0 ? 'text-soc-danger' : 'text-foreground'}>
                            {assetThreatsCount} threats
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={vulnCount > 0 ? 'text-orange-500' : 'text-foreground'}>
                            {vulnCount} vulnerabilities
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => setSelectedAssetId(asset.id)}
                            title="View detailed threat analysis"
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            View Details
                          </Button>
                        </TableCell>
                        <TableCell>
                          {onAnalyzeWithAI && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onAnalyzeWithAI('asset', asset)}
                              title="Analyze this asset with AI"
                            >
                              <Zap className="h-3 w-3 mr-1" />
                              Analyze
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="text-center py-12">
              <Server className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Assets Found</h3>
              <p className="text-muted-foreground">
                {searchTerm ? 'Try adjusting your search.' : 'No assets have been registered for this client yet.'}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AssetThreatsView;