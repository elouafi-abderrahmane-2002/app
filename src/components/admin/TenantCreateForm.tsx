import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useRBAC } from '@/hooks/useRBAC';
import { 
  Save, 
  X, 
  Building2, 
  User, 
  Key,
  CheckCircle,
  Copy
} from 'lucide-react';

const tenantCreateSchema = z.object({
  tenantName: z.string().min(1, 'Tenant name is required'),
  tenantEmail: z.string().email('Invalid email address'),
  adminName: z.string().min(1, 'Admin name is required'),
  adminEmail: z.string().email('Invalid admin email address'),
  generatePassword: z.boolean().default(true),
  customPassword: z.string().optional(),
  tenantType: z.enum(['regular', 'msp_tenant']).default('regular'),
});

type TenantCreateData = z.infer<typeof tenantCreateSchema>;

interface TenantCreateFormProps {
  onCreated: () => void;
}

interface CreatedCredentials {
  tenantId: string;
  tenantName: string;
  adminEmail: string;
  adminPassword: string;
  adminUserId?: string;
}

export function TenantCreateForm({ onCreated }: TenantCreateFormProps) {
  const [loading, setLoading] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<CreatedCredentials | null>(null);
  const [step, setStep] = useState<'form' | 'credentials'>('form');
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { isSuperAdmin, isMSPAdmin } = useRBAC(); // ✅ This is now INSIDE the component

  const form = useForm<TenantCreateData>({
    resolver: zodResolver(tenantCreateSchema),
    defaultValues: {
      tenantName: '',
      tenantEmail: '',
      adminName: '',
      adminEmail: '',
      generatePassword: true,
      customPassword: '',
      tenantType: 'regular', // Default to regular
    },
  });

  const generateSecurePassword = (): string => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: 'Copied',
      description: 'Copied to clipboard',
    });
  };

  const onSubmit = async (data: TenantCreateData) => {
    if (!user?.id) {
      toast({
        title: 'Error',
        description: 'You must be logged in to create tenants',
        variant: 'destructive',
      });
      return;
    }

    try {
      setLoading(true);

      // Generate admin password first
      const adminPassword = data.generatePassword 
        ? generateSecurePassword() 
        : data.customPassword || generateSecurePassword();

      console.log('Calling create-tenant Edge Function...');
      
      // Get the current session token
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        throw new Error('No active session');
      }

      // Use raw fetch to bypass any Supabase client URL issues
      const response = await fetch('https://jinzgjgbghalnkzevhjj.supabase.co/functions/v1/create-tenant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImppbnpnamdiZ2hhbG5remV2aGpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE5OTExOTcsImV4cCI6MjA2NzU2NzE5N30.aJqy6_9IiB3rB7HU7tNA5-S--4i59h2AhwwOhhnJNUg'
        },
        body: JSON.stringify({
  tenantName: data.tenantName,
  tenantEmail: data.tenantEmail,
  tenantType: data.tenantType,
  adminName: data.adminName,
  adminEmail: data.adminEmail,
  adminPassword: adminPassword,
  createdBy: user.id
})
      });

      console.log('Response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Response error:', errorText);
        throw new Error(`HTTP error! status: ${response.status}, body: ${errorText}`);
      }

      const fnResult = await response.json();
      console.log('Edge Function response:', fnResult);

      if (!fnResult?.success) {
        throw new Error(fnResult?.error || 'Failed to create tenant');
      }

      console.log('Tenant created successfully:', fnResult.tenantId);

      // Show credentials
      setCreatedCredentials({
        tenantId: fnResult.tenantId,
        tenantName: data.tenantName,
        adminEmail: data.adminEmail,
        adminPassword: adminPassword,
        adminUserId: fnResult.adminUserId
      });

      setStep('credentials');

      // Invalidate all queries that start with 'clients' to refresh the dashboard
      console.log('Invalidating queries...');
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      await queryClient.invalidateQueries({ queryKey: ['tenants'] });
      await queryClient.invalidateQueries({ queryKey: ['all-logs'] });
      await queryClient.invalidateQueries({ queryKey: ['all-assets'] });
      console.log('Queries invalidated successfully');

      toast({
        title: 'Success',
        description: 'Tenant and admin account created successfully',
      });

    } catch (error: any) {
      console.error('Error creating tenant:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to create tenant',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = () => {
    setCreatedCredentials(null);
    setStep('form');
    form.reset();
    
    // Invalidate clients query again when closing the credentials screen
    queryClient.invalidateQueries({ queryKey: ['clients'] });
    queryClient.invalidateQueries({ queryKey: ['tenants'] });
    
    onCreated();
  };

  // Replace the credentials section (line 225-377) in your TenantCreateForm.tsx with this:

if (step === 'credentials' && createdCredentials) {
  return (
    <div className="space-y-6">
      {/* Success Alert - Matches SOC theme */}
    

      {/* Warning Alert */}
   

      {/* Credentials Card */}
      <Card className="shadow-elevated border-soc-primary/20 bg-gradient-to-br from-card to-soc-surface">
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2 text-foreground">
            <Key className="h-5 w-5 text-soc-primary" />
            Admin Login Credentials
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          {/* Tenant Name */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Building2 className="h-4 w-4" />
              Tenant Name
            </label>
            <div className="flex items-center gap-2">
              <Input 
                value={createdCredentials.tenantName} 
                readOnly 
                className="bg-soc-surface border-border font-medium"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(createdCredentials.tenantName)}
                className="hover:bg-soc-primary hover:text-white"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Admin Email */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <User className="h-4 w-4" />
              Admin Email
            </label>
            <div className="flex items-center gap-2">
              <Input 
                value={createdCredentials.adminEmail} 
                readOnly 
                className="bg-soc-surface border-border font-medium"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(createdCredentials.adminEmail)}
                className="hover:bg-soc-primary hover:text-white"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Admin Password - Highlighted */}
          <div className="space-y-2 p-4 rounded-lg border-2 border-soc-danger/50 bg-gradient-to-br from-soc-danger/5 to-soc-danger/10">
            <label className="text-sm font-bold text-soc-danger flex items-center gap-2">
              <Key className="h-4 w-4" />
              Admin Password (ONE-TIME VIEW)
            </label>
            <div className="flex items-center gap-2">
              <Input 
                type="text" 
                value={createdCredentials.adminPassword} 
                readOnly 
                className="font-mono text-lg font-bold bg-card border-soc-danger/50 text-soc-danger selection:bg-soc-danger/20"
              />
              <Button
                type="button"
                variant="default"
                size="sm"
                className="bg-soc-danger hover:bg-soc-danger/90 text-white"
                onClick={() => copyToClipboard(createdCredentials.adminPassword)}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-soc-danger font-semibold mt-2">
              ⚠️ Copy this password NOW! It will not be shown again.
            </p>
          </div>

          {/* Tenant ID */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground">Tenant ID</label>
            <div className="flex items-center gap-2">
              <Input 
                value={createdCredentials.tenantId} 
                readOnly 
                className="font-mono text-xs bg-soc-surface border-border"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyToClipboard(createdCredentials.tenantId)}
                className="hover:bg-soc-primary hover:text-white"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Separator className="bg-border" />

          {/* Security Notice */}
          <Alert className="border-soc-accent/50 bg-gradient-to-br from-soc-accent/5 to-soc-accent/10">
            <AlertDescription className="text-foreground">
              <strong className="text-soc-accent">Security Best Practices:</strong>
              <ul className="list-disc ml-5 mt-2 space-y-1 text-sm text-muted-foreground">
                <li>Copy the password immediately to a secure location</li>
                <li>Store it in a password manager</li>
                <li>Share with the tenant admin through a secure channel</li>
                <li>Never send passwords via unencrypted email</li>
              </ul>
            </AlertDescription>
          </Alert>

          {/* Continue Button */}
          <Button 
            onClick={handleFinish} 
            className="w-full bg-gradient-primary hover:opacity-90 text-white font-medium"
          >
            <CheckCircle className="h-4 w-4 mr-2" />
            I Have Saved the Credentials - Continue
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          {/* Tenant Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                Tenant Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="tenantName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tenant Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Acme Corporation" {...field} />
                    </FormControl>
                    <FormDescription>
                      The name of the client organization
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="tenantEmail"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tenant Contact Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="contact@acme.com" {...field} />
                    </FormControl>
                    <FormDescription>
                      Primary contact email for the tenant
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="tenantType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tenant Type</FormLabel>
                    <Select 
                      onValueChange={field.onChange} 
                      defaultValue={field.value}
                      disabled={isMSPAdmin()} // MSP Admins can only create regular clients
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select tenant type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="regular">Regular Client</SelectItem>
                        {/* Only Super Admin can create MSP Tenants */}
                        {isSuperAdmin() && (
                          <SelectItem value="msp_tenant">MSP Tenant</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {isMSPAdmin() 
                        ? 'You can only create regular client tenants' 
                        : 'Type of tenant organization'}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Admin User Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Admin User Setup
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField
                control={form.control}
                name="adminName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Admin Full Name</FormLabel>
                    <FormControl>
                      <Input placeholder="John Doe" {...field} />
                    </FormControl>
                    <FormDescription>
                      Display name for the tenant administrator
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="adminEmail"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Admin Email Address</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="admin@acme.com" {...field} />
                    </FormControl>
                    <FormDescription>
                      Login email for the tenant administrator
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Separator />

              <FormField
                control={form.control}
                name="generatePassword"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                    <div className="space-y-0.5">
                      <FormLabel>Auto-generate Password</FormLabel>
                      <FormDescription>
                        Generate a secure password automatically
                      </FormDescription>
                    </div>
                    <FormControl>
                      <input
                        type="checkbox"
                        checked={field.value}
                        onChange={field.onChange}
                        className="data-[state=checked]:bg-primary"
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {!form.watch('generatePassword') && (
                <FormField
                  control={form.control}
                  name="customPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Custom Password</FormLabel>
                      <FormControl>
                        <Input type="password" placeholder="Enter custom password" {...field} />
                      </FormControl>
                      <FormDescription>
                        Minimum 8 characters, include numbers and symbols
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-4">
          <Button 
            type="button" 
            variant="outline" 
            onClick={() => form.reset()}
            disabled={loading}
          >
            <X className="h-4 w-4 mr-2" />
            Reset
          </Button>
          <Button type="submit" disabled={loading}>
            <Save className="h-4 w-4 mr-2" />
            {loading ? 'Creating Tenant...' : 'Create Tenant & Admin'}
          </Button>
        </div>
      </form>
    </Form>
  );
}