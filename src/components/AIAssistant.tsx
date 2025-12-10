import React, { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MessageSquare, Send, Bot, User, Brain, AlertCircle, Shield, Activity, Database, Plus, Trash2, Loader2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';

interface Message {
  id: string;
  content: string;
  sender: 'user' | 'ai';
  timestamp: Date;
  context?: {
    events?: number;
    assets?: number;
    documentsFound?: number;
    hasContext?: boolean;
  };
}

interface ChatSession {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface AIAssistantProps {
  clientId?: string;
  clientName?: string;
  initialContext?: {type: 'asset' | 'threat', data: any} | null;
  onContextCleared?: () => void;
}

export const AIAssistant: React.FC<AIAssistantProps> = ({ 
  clientId, 
  clientName,
  initialContext,
  onContextCleared
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch all chat sessions for this user and client
  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['chat-sessions', user?.id, clientId],
    queryFn: async () => {
      if (!user?.id || !clientId) return [];

      const { data, error } = await supabase
        .from('ai_chat_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('client_id', clientId)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      return data as ChatSession[];
    },
    enabled: !!user?.id && !!clientId,
  });

  // Fetch messages for current session
  const { data: sessionMessages = [], isLoading: messagesLoading } = useQuery({
    queryKey: ['chat-messages', currentSessionId],
    queryFn: async () => {
      if (!currentSessionId) return [];

      const { data, error } = await supabase
        .from('ai_chat_messages')
        .select('*')
        .eq('session_id', currentSessionId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      
      return data.map(msg => ({
        id: msg.id,
        content: msg.content,
        sender: msg.sender as 'user' | 'ai',
        timestamp: new Date(msg.created_at),
        context: msg.context as any,
      }));
    },
    enabled: !!currentSessionId,
  });

  // Update local messages when session messages are loaded
  useEffect(() => {
    if (sessionMessages.length > 0) {
      setMessages(sessionMessages);
    } else if (currentSessionId) {
      // New empty session - add welcome message
      setMessages([{
        id: '1',
        content: `Hello! I'm your senior cybersecurity SOC analyst. I specialize in threat detection, incident response, and security operations for ${clientName || 'your organization'}. I can provide detailed analysis of your security events, vulnerability assessments, threat hunting guidance, and strategic security recommendations.

I have access to your current security data including events, alerts, and asset inventory. Feel free to ask me about:
- Threat analysis and incident investigation
- Risk assessment and prioritization  
- Security recommendations and best practices
- Compliance and security frameworks
- MITRE ATT&CK mapping and threat intelligence

What security challenge can I help you tackle today?`,
        sender: 'ai',
        timestamp: new Date(),
      }]);
    }
  }, [sessionMessages, currentSessionId, clientName]);

  // Auto-select first session or create new one
  useEffect(() => {
    if (!sessionsLoading && sessions.length > 0 && !currentSessionId) {
      setCurrentSessionId(sessions[0].id);
    }
  }, [sessions, sessionsLoading, currentSessionId]);

  // Create new session mutation
  const createSessionMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id || !clientId) throw new Error('User or client not found');

      const { data, error } = await supabase
        .from('ai_chat_sessions')
        .insert({
          user_id: user.id,
          client_id: clientId,
          title: `Conversation ${new Date().toLocaleString()}`,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (newSession) => {
      queryClient.invalidateQueries({ queryKey: ['chat-sessions'] });
      setCurrentSessionId(newSession.id);
      setMessages([]);
      toast.success('New conversation started');
    },
    onError: (error) => {
      console.error('Error creating session:', error);
      toast.error('Failed to create new conversation');
    },
  });

  // Delete session mutation
  const deleteSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const { error } = await supabase
        .from('ai_chat_sessions')
        .delete()
        .eq('id', sessionId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat-sessions'] });
      setCurrentSessionId(null);
      setMessages([]);
      toast.success('Conversation deleted');
    },
    onError: (error) => {
      console.error('Error deleting session:', error);
      toast.error('Failed to delete conversation');
    },
  });

  // Save message mutation
  const saveMessageMutation = useMutation({
    mutationFn: async (message: { content: string; sender: 'user' | 'ai'; context?: any }) => {
      if (!currentSessionId) throw new Error('No active session');

      const { error } = await supabase
        .from('ai_chat_messages')
        .insert({
          session_id: currentSessionId,
          content: message.content,
          sender: message.sender,
          context: message.context || {},
        });

      if (error) throw error;

      // Update session's updated_at
      await supabase
        .from('ai_chat_sessions')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', currentSessionId);
    },
  });

  // Handle initial context injection
  useEffect(() => {
    if (initialContext && clientId && currentSessionId) {
      const contextMessage = initialContext.type === 'asset' 
        ? formatAssetContext(initialContext.data)
        : formatThreatContext(initialContext.data);
      
      handleSendMessage(contextMessage);
      
      if (onContextCleared) {
        onContextCleared();
      }
    }
  }, [initialContext, clientId, currentSessionId]);

  const formatAssetContext = (asset: any) => {
    return `I need help analyzing this asset:

**Asset Name:** ${asset.name}
**IP Address:** ${asset.ip_address}
**Status:** ${asset.status}
**Vulnerabilities:** ${Array.isArray(asset.vulnerabilities) ? asset.vulnerabilities.length : 0}
**Asset ID:** ${asset.id}

${Array.isArray(asset.vulnerabilities) && asset.vulnerabilities.length > 0 
  ? `**Known Vulnerabilities:**
${asset.vulnerabilities.map((v: any, i: number) => 
    `${i+1}. ${v.name || v.cve || 'Unknown'} - Severity: ${v.severity || 'Unknown'}`
  ).join('\n')}`
  : 'No known vulnerabilities'
}

Please provide:
1. Security risk assessment for this asset
2. Priority recommendations based on the vulnerabilities
3. Remediation steps I should take
4. Any additional security concerns`;
  };

  const formatThreatContext = (threat: any) => {
    return `I need help analyzing this security threat:

**Alert Name:** ${threat.alert_name || 'Unknown'}
**Event Type:** ${threat.event_type || 'Unknown'}
**Severity:** ${threat.severity || 'Unknown'}
**Status:** ${threat.status || 'Unknown'}
**Timestamp:** ${new Date(threat.timestamp).toLocaleString()}

**Host Information:**
- Name: ${threat.host_name || 'N/A'}
- IP: ${threat.host_ip || 'N/A'}

**Process Details:**
- Process: ${threat.process_name || 'N/A'}
- User: ${threat.user_name || 'N/A'}

**Network Information:**
- Source IP: ${threat.source_ip || 'N/A'}
- Protocol: ${threat.protocol || 'N/A'}

**Classification:** ${threat.label ? getLabelText(threat.label) : 'Unclassified'}
**Comments:** ${threat.comments || 'No comments'}

Please provide:
1. Detailed threat analysis and what this means
2. Is this a true positive or false positive?
3. Immediate actions I should take
4. Long-term recommendations to prevent similar threats`;
  };

  const getLabelText = (label: string) => {
    switch (label) {
      case 'TP': return 'True Positive - Real Threat';
      case 'TN': return 'True Negative - No Threat';
      case 'FP': return 'False Positive - Not a Real Threat';
      case 'FN': return 'False Negative - Missed Threat';
      default: return 'Unclassified';
    }
  };

  const quickActions = [
    { 
      label: 'Threat Analysis', 
      message: 'Perform a comprehensive threat analysis of my recent security events. What are the key threats I should be concerned about?',
      icon: Activity 
    },
    { 
      label: 'Risk Assessment', 
      message: 'Conduct a risk assessment of my current security posture. What are my highest priority vulnerabilities and how should I address them?',
      icon: Shield 
    },
    { 
      label: 'Incident Response Plan', 
      message: 'Based on my current security events, what incident response actions should I take and how should I prioritize them?',
      icon: AlertCircle 
    },
  ];

  const handleSendMessage = async (messageText?: string, useRAG?: boolean) => {
    const messageToSend = messageText || inputValue;
    if (!messageToSend.trim() || !clientId || !currentSessionId) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      content: messageToSend,
      sender: 'user',
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Save user message to database
    await saveMessageMutation.mutateAsync({
      content: messageToSend,
      sender: 'user',
    });

    try {
      const conversationHistory = messages
        .slice(-10)
        .map(msg => ({
          role: msg.sender === 'user' ? 'user' as const : 'assistant' as const,
          content: msg.content
        }));

      const functionName = useRAG ? 'ollama-rag-chat' : 'ai-chat';
      
      const { data } = await supabase.functions.invoke(functionName, {
        body: {
          message: messageToSend,
          clientId: clientId,
          conversationHistory: conversationHistory,
        }
      });

      if (data.error) {
        throw new Error(data.error);
      }

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: data.response,
        sender: 'ai',
        timestamp: new Date(),
        context: data.context,
      };

      setMessages(prev => [...prev, aiMessage]);

      // Save AI message to database
      await saveMessageMutation.mutateAsync({
        content: data.response,
        sender: 'ai',
        context: data.context,
      });

    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to get AI response. Please try again.');
      
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: "I'm sorry, I encountered an error while processing your security analysis request. Please ensure you have a stable connection and try again.",
        sender: 'ai',
        timestamp: new Date(),
      };
      
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleQuickAction = (action: typeof quickActions[0]) => {
    handleSendMessage(action.message);
  };

  const handleNewConversation = () => {
    createSessionMutation.mutate();
  };

  const handleDeleteSession = () => {
    if (currentSessionId && window.confirm('Are you sure you want to delete this conversation?')) {
      deleteSessionMutation.mutate(currentSessionId);
    }
  };

  return (
    <Card className="h-[calc(100vh-100px)] flex flex-col">
      <CardHeader className="pb-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />
            Senior SOC Analyst AI
            <Badge variant="outline" className="ml-2">
              <Brain className="h-3 w-3 mr-1" />
              Expert AI
            </Badge>
          </CardTitle>
        </div>

        {/* Session Selector and Controls */}
        {clientId && user && (
          <div className="flex items-center gap-2 mt-3">
            <Select
              value={currentSessionId || ''}
              onValueChange={setCurrentSessionId}
              disabled={sessionsLoading}
            >
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Select conversation..." />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((session) => (
                  <SelectItem key={session.id} value={session.id}>
                    {session.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={handleNewConversation}
              disabled={createSessionMutation.isPending}
            >
              <Plus className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDeleteSession}
              disabled={!currentSessionId || deleteSessionMutation.isPending}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}

        {!clientId && (
          <p className="text-sm text-muted-foreground mt-2">
            Select a client to start analyzing security data
          </p>
        )}
      </CardHeader>
      
      <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
        {/* Quick Actions */}
        {clientId && currentSessionId && messages.length <= 1 && (
          <div className="px-4 pb-3 flex-shrink-0">
            <p className="text-sm font-medium mb-2">Quick Actions:</p>
            <div className="flex flex-wrap gap-2">
              {quickActions.map((action, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  onClick={() => handleQuickAction(action)}
                  className="flex items-center gap-1"
                  disabled={isLoading}
                >
                  <action.icon className="h-3 w-3" />
                  {action.label}
                </Button>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSendMessage("Search the knowledge base for relevant security policies and procedures", true)}
                className="flex items-center gap-1"
                disabled={isLoading}
              >
                <Database className="h-3 w-3" />
                RAG Search
              </Button>
            </div>
          </div>
        )}

        {/* Messages */}
        <ScrollArea className="flex-1 px-4 py-3">
          {messagesLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${
                    message.sender === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {message.sender === 'ai' && (
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                  )}
                  <div
                    className={`max-w-[80%] rounded-lg px-3 py-2 ${
                      message.sender === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    
                    {message.context && (
                      <div className="mt-2 pt-2 border-t border-border/50">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Brain className="h-3 w-3" />
                          <span>
                            {message.context.events !== undefined && message.context.assets !== undefined ? (
                              `Analyzed ${message.context.events} events, ${message.context.assets} assets`
                            ) : message.context.documentsFound !== undefined ? (
                              `Found ${message.context.documentsFound} relevant documents in knowledge base`
                            ) : (
                              'AI Analysis Complete'
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                    
                    <div className="text-xs text-muted-foreground mt-1">
                      {message.timestamp.toLocaleTimeString()}
                    </div>
                  </div>
                  {message.sender === 'user' && (
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <User className="h-4 w-4 text-primary" />
                    </div>
                  )}
                </div>
              ))}
              {isLoading && (
                <div className="flex gap-3 justify-start">
                  <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Bot className="h-4 w-4 text-primary animate-pulse" />
                  </div>
                  <div className="bg-muted rounded-lg px-3 py-2">
                    <div className="flex space-x-1 items-center">
                      <div className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce"></div>
                      <div className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce delay-75"></div>
                      <div className="w-2 h-2 bg-muted-foreground/50 rounded-full animate-bounce delay-150"></div>
                      <span className="text-xs text-muted-foreground ml-2">Analyzing security data...</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Input Area */}
        <div className="p-4 border-t bg-background flex-shrink-0">
          <div className="flex gap-2">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder={
                clientId && currentSessionId
                  ? "Ask about security events, vulnerabilities, or get recommendations..." 
                  : "Select a client and session to start chatting..."
              }
              disabled={isLoading || !clientId || !currentSessionId}
              className="flex-1"
            />
            <Button
              onClick={() => handleSendMessage()}
              disabled={!inputValue.trim() || isLoading || !clientId || !currentSessionId}
              size="icon"
              title="Send with OpenAI"
            >
              <Send className="h-4 w-4" />
            </Button>
            <Button
              onClick={() => handleSendMessage(inputValue, true)}
              disabled={!inputValue.trim() || isLoading || !clientId || !currentSessionId}
              variant="outline"
              size="icon"
              title="Send with RAG (Ollama + Knowledge Base)"
            >
              <Database className="h-4 w-4" />
            </Button>
          </div>
          {clientId && currentSessionId && (
            <div className="flex items-center gap-1 mt-2 text-xs text-muted-foreground">
              <Shield className="h-3 w-3" />
              <span>AI analysis • Data from {clientName} • Conversation saved</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};