import React, { useState, useRef, useEffect } from 'react'
import { ChatMarkdown } from '@/components/ChatMarkdown'
import { Bot, Send, X, Minimize2, Maximize2, Sparkles, MessageCircle, HelpCircle, Zap, GripVertical } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BrandInput } from '@/components/ui/brand-input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { supabase } from '@/integrations/supabase/client'
import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import { useLocation, useNavigate } from 'react-router-dom'
import { detectMiniPaySync } from '@/lib/minipay'

// SYNC detection at module load
const isMiniPayEnv = detectMiniPaySync().isMiniPay;

interface Message {
  id: string
  type: 'user' | 'assistant'
  content: string
  timestamp: Date
  proposedAction?: { type: 'update_profile'; field: string; label: string; value: string }
  jobs?: { id: string; title: string; company: string | null; location: string | null; remote: boolean; origin: string; url: string }[]
  externalSearches?: { source: string; url: string; description: string }[]
  clientSearches?: { source: string; url: string; description: string }[]
  navigationLinks?: { label: string; path: string; description: string }[]
  followUpPrompts?: { label: string; prompt: string }[]
}

interface SmartAIAssistantProps {
  context?: string
}

/**
 * CRITICAL: In MiniPay, this component is HIDDEN
 * The floating AI button causes re-renders that trigger flickering
 */
const SmartAIAssistant: React.FC<SmartAIAssistantProps> = ({ context }) => {
  // CRITICAL: Return null BEFORE any hooks in MiniPay
  if (isMiniPayEnv) {
    return null;
  }

  return <SmartAIAssistantInternal context={context} />;
};

// Internal component - only renders in non-MiniPay environments
const SmartAIAssistantInternal: React.FC<SmartAIAssistantProps> = ({ context }) => {
  const { user } = useAuth()
  const { profile, refetch: refetchProfile } = useProfile()
  const { toast } = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768)
  const [position, setPosition] = useState({ x: window.innerWidth - 380, y: 20 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const [suggestions] = useState([
    "How do I post a job?",
    "How can I become an expert?",
    "What tasks can I do to earn money?",
    "How does the wallet system work?",
    "How do I connect with other professionals?"
  ])
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  // Scroll to bottom when chat opens or un-minimizes
  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(scrollToBottom, 100)
    }
  }, [isOpen, isMinimized])

  // Check if mobile on resize
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    // Add welcome message based on current page context - only when user opens it
    if (isOpen && messages.length === 0) {
      const pageContext = getPageContext()
      const welcomeMessage: Message = {
        id: Date.now().toString(),
        type: 'assistant',
        content: `Hello! 👋 I'm your NaijaLancers AI assistant. I'm here to help you ${pageContext}. What would you like to know?`,
        timestamp: new Date()
      }
      setMessages([welcomeMessage])
    }
  }, [isOpen, location.pathname])

  const getPageContext = () => {
    const path = location.pathname
    switch (path) {
      case '/feed':
        return 'navigate the feed, create posts, and connect with professionals'
      case '/experts':
        return 'find experts and understand their services'
      case '/jobs':
        return 'explore job opportunities and apply for positions'
      case '/earn':
        return 'discover ways to earn money on the platform'
      case '/profile':
        return 'manage your profile and showcase your skills'
      case '/post-job':
        return 'create compelling job posts to find the right freelancers'
      case '/expert-application':
        return 'with your expert application process'
      case '/chat':
        return 'communicate effectively with other users'
      default:
        return 'make the most of the NaijaLancers platform'
    }
  }

  const getCurrentContext = () => {
    const path = location.pathname
    let contextInfo = `Current page: ${path}`
    
    if (context) {
      contextInfo += ` | Additional context: ${context}`
    }
    
    // Add user role context
    if (profile?.is_expert) {
      contextInfo += ' | User is a verified expert'
    }
    
    if (profile?.profession) {
      contextInfo += ` | User profession: ${profile.profession}`
    }
    
    return contextInfo
  }

  const sendMessage = async () => {
    if (!message.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      type: 'user',
      content: message.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setMessage('')
    setIsLoading(true)

    try {
      const { data, error } = await supabase.functions.invoke('unified-agent', {
        body: {
          message: userMessage.content,
          pageContext: getCurrentContext(),
          conversationHistory: messages.slice(-8).map(item => ({
            role: item.type,
            content: item.content
          }))
        }
      })

      if (error) throw error

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: data.response || data.error || 'Sorry, I couldn\'t process that. Try again! 😊',
        timestamp: new Date(),
        proposedAction: data.proposedAction?.type === 'update_profile' ? data.proposedAction : undefined,
        jobs: data.jobs || undefined,
        externalSearches: data.externalSearches || undefined,
        clientSearches: data.clientSearches || undefined,
        navigationLinks: Array.isArray(data.navigationLinks) ? data.navigationLinks : undefined,
        followUpPrompts: Array.isArray(data.followUpPrompts) ? data.followUpPrompts : undefined
      }

      setMessages(prev => [...prev, assistantMessage])

    } catch (error) {
      console.error('AI error:', error)

      let friendlyMessage = 'I could not reach the NaijaLancers assistant. Check your internet connection and try again.'
      if (error instanceof FunctionsHttpError) {
        try {
          const payload = await error.context.json()
          friendlyMessage = typeof payload?.error === 'string'
            ? payload.error
            : error.context.status === 429
              ? 'You have reached your AI request limit. Please try again after it resets or review Premium.'
              : 'The assistant could not complete that request. Please try again.'
        } catch {
          friendlyMessage = error.context.status === 429
            ? 'You have reached your AI request limit. Please try again after it resets or review Premium.'
            : 'The assistant returned an error. Please try again.'
        }
      } else if (error instanceof FunctionsRelayError) {
        friendlyMessage = 'Supabase could not relay your request. Please wait a moment and try again.'
      } else if (error instanceof FunctionsFetchError) {
        friendlyMessage = 'The assistant service could not be reached. Check your connection and try again.'
      }

      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: friendlyMessage,
        timestamp: new Date()
      }

      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const confirmProposedAction = async (messageId: string, action: NonNullable<Message['proposedAction']>) => {
    if (isLoading) return
    setIsLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('unified-agent', {
        body: { confirm: true, confirmedAction: action }
      })
      if (error) throw error
      setMessages(prev => [
        ...prev.map(item => item.id === messageId ? { ...item, proposedAction: undefined } : item),
        {
          id: (Date.now() + 2).toString(),
          type: 'assistant',
          content: data.response || 'The requested profile update was completed.',
          timestamp: new Date()
        }
      ])
      await refetchProfile()
    } catch (error) {
      console.error('AI profile update error:', error)
      toast({
        title: 'Update not completed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive'
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleSuggestionClick = (suggestion: string) => {
    setMessage(suggestion)
    inputRef.current?.focus()
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const clearChat = () => {
    setMessages([])
    const welcomeMessage: Message = {
      id: Date.now().toString(),
      type: 'assistant',
      content: `Chat cleared! How can I help you with NaijaLancers today? 😊`,
      timestamp: new Date()
    }
    setMessages([welcomeMessage])
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isMobile) return // Disable dragging on mobile
    if ((e.target as HTMLElement).closest('.drag-handle')) {
      setIsDragging(true)
      setDragOffset({
        x: e.clientX - position.x,
        y: e.clientY - position.y
      })
    }
  }

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const newX = Math.max(0, Math.min(e.clientX - dragOffset.x, window.innerWidth - 350))
        const newY = Math.max(0, Math.min(e.clientY - dragOffset.y, window.innerHeight - 100))
        setPosition({ x: newX, y: newY })
      }
    }

    const handleMouseUp = () => {
      setIsDragging(false)
    }

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging, dragOffset])

  return (
    <>
      {/* Floating AI Button - positioned higher to avoid bottom nav */}
      {!isOpen && (
        <div className="fixed bottom-24 md:bottom-8 right-4 md:right-6 z-[60]">
          <Button
            onClick={() => setIsOpen(true)}
            className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 shadow-xl hover:shadow-2xl transition-all duration-300 group border-2 border-white/20"
          >
            <Bot className="h-6 w-6 md:h-7 md:w-7 text-white group-hover:scale-110 transition-transform" />
            <div className="absolute -top-1 -right-1 w-4 h-4 md:w-5 md:h-5 bg-green-500 rounded-full animate-pulse border-2 border-white" />
          </Button>
        </div>
      )}

      {/* AI Chat Window - responsive positioning */}
      {isOpen && (
        <div 
          ref={dragRef}
          className={`fixed z-[70] ${
            isMobile
              ? isMinimized
                ? 'right-3 bottom-24 w-auto'
                : 'inset-x-2 bottom-20 top-16'
              : ''
          }`}
          style={!isMobile ? { 
            left: `${position.x}px`, 
            top: `${position.y}px`,
            cursor: isDragging ? 'grabbing' : 'default'
          } : undefined}
          onMouseDown={handleMouseDown}
        >
          <Card className={`${
            isMobile ? (isMinimized ? 'w-auto min-w-[220px]' : 'w-full h-full') : 'w-96'
          } shadow-2xl border-2 border-primary/30 bg-background ${
            isMinimized ? 'h-16' : isMobile ? 'h-full' : 'h-[500px]'
          } transition-all duration-300 flex flex-col overflow-hidden`}>
        <CardHeader className={`drag-handle py-3 px-4 bg-gradient-to-r from-primary to-primary/80 text-white ${
          isMobile ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        } select-none flex-shrink-0`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {!isMobile && <GripVertical className="h-4 w-4 opacity-70" />}
              <Bot className="h-5 w-5" />
              <CardTitle className="text-sm md:text-base font-medium">NaijaLancers AI</CardTitle>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsMinimized(!isMinimized)}
                aria-label={isMinimized ? 'Restore AI chat' : 'Minimize AI chat'}
                title={isMinimized ? 'Restore chat' : 'Minimize chat'}
                className="h-10 w-10 min-w-10 p-0 rounded-lg text-white hover:bg-white/20"
              >
                {isMinimized ? <Maximize2 className="h-5 w-5" /> : <Minimize2 className="h-5 w-5" />}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsOpen(false)}
                aria-label="Close AI chat"
                title="Close chat"
                className="h-10 w-10 min-w-10 p-0 rounded-lg text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </CardHeader>

        {!isMinimized && (
          <CardContent className={`p-0 flex min-h-0 flex-col ${isMobile ? 'flex-1' : 'h-80'}`}>
            {/* Messages Area */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y p-3 md:p-4 space-y-3 bg-muted/20" style={{ WebkitOverflowScrolling: 'touch' }}>
              {messages.length === 0 && (
                <div className="text-center py-4">
                  <Sparkles className="h-8 w-8 text-primary mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Start a conversation with your AI assistant!</p>
                </div>
              )}
              
              {messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] md:max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                    msg.type === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-card border border-border text-foreground'
                  }`}>
                    {msg.type === 'assistant' ? (
                      <>
                        <ChatMarkdown text={msg.content} />
                        {msg.navigationLinks && msg.navigationLinks.length > 0 && (
                          <div className="mt-3 flex flex-col gap-2">
                            {msg.navigationLinks.map((link) => (
                              <Button
                                key={link.path}
                                type="button"
                                size="sm"
                                variant="outline"
                                className="w-full justify-between"
                                onClick={() => navigate(link.path)}
                              >
                                <span>{link.label}</span>
                                <span aria-hidden="true">→</span>
                              </Button>
                            ))}
                          </div>
                        )}
                        {msg.followUpPrompts && msg.followUpPrompts.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">What would you like to do next?</p>
                            <div className="flex flex-wrap gap-2">
                              {msg.followUpPrompts.map((item) => (
                                <Button
                                  key={item.label}
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isLoading}
                                  onClick={() => handleSuggestionClick(item.prompt)}
                                >
                                  {item.label}
                                </Button>
                              ))}
                            </div>
                            <p className="text-[11px] text-muted-foreground">Choose an option to prepare your next message. You can review it before sending.</p>
                          </div>
                        )}
                        {msg.jobs && (
                          <div className="mt-3 space-y-2">
                            {msg.jobs.map(job => (
                              <div key={job.id} className="rounded-md border p-2">
                                <p className="font-medium text-sm">{job.title}</p>
                                <p className="text-xs text-muted-foreground">{job.company || 'Employer'} · {job.location || (job.remote ? 'Remote' : 'Location not specified')}</p>
                                <span className="text-[10px] text-muted-foreground">{job.origin}</span>
                                <a href={job.url} target="_blank" rel="noopener noreferrer" className="block text-xs text-primary underline mt-1">View job</a>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="mt-2 w-full"
                                  disabled={isLoading}
                                  onClick={() => handleSuggestionClick(`Help me draft a tailored proposal for this NaijaLancers job: "${job.title}" at "${job.company || 'the listed employer'}". Use my current profile and skills to write a concise, honest proposal. Do not invent experience, claim you applied, or submit anything. Show me the complete draft for review.`)}
                                >
                                  Draft a proposal
                                </Button>
                              </div>
                            ))}
                            {msg.jobs.length === 0 && <p className="text-xs text-muted-foreground">No matching approved listings were found on NaijaLancers.</p>}
                            {msg.externalSearches?.map(source => (
                              <a key={source.source} href={source.url} target="_blank" rel="noopener noreferrer" className="block text-xs text-primary underline">{source.source} — {source.description}</a>
                            ))}
                          </div>
                        )}
                        {msg.clientSearches && msg.clientSearches.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">External prospecting searches — these are search links, not verified leads.</p>
                            {msg.clientSearches.map(source => (
                              <a key={source.source} href={source.url} target="_blank" rel="noopener noreferrer" className="block text-xs text-primary underline">{source.source} — {source.description}</a>
                            ))}
                          </div>
                        )}
                        {msg.proposedAction && (
                          <div className="mt-3 rounded-lg border border-primary/30 bg-muted/40 p-3 space-y-2">
                            <p className="text-sm font-semibold">Review this change before I apply it</p>
                            <div className="text-sm">
                              <span className="text-muted-foreground">Field:</span> {msg.proposedAction.label}
                            </div>
                            <div className="rounded-md bg-background border border-border p-2 text-sm break-words">
                              <span className="text-muted-foreground">New value:</span>
                              <p className="font-medium mt-1 whitespace-pre-wrap">{msg.proposedAction.value}</p>
                            </div>
                            <p className="text-xs text-muted-foreground">Nothing has changed yet. Approve only if these details are correct.</p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                disabled={isLoading}
                                onClick={() => confirmProposedAction(msg.id, msg.proposedAction!)}
                              >
                                {isLoading ? 'Applying…' : 'Approve and update'}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isLoading}
                                onClick={() => setMessages(prev => [
                                  ...prev.map(item => item.id === msg.id ? { ...item, proposedAction: undefined } : item),
                                  { id: (Date.now() + 3).toString(), type: 'assistant', content: 'Cancelled. No changes were made.', timestamp: new Date() }
                                ])}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : <div className="whitespace-pre-wrap break-words">{msg.content}</div>}
                    <div className={`text-xs mt-1 opacity-70 ${
                      msg.type === 'user' ? 'text-primary-foreground' : 'text-muted-foreground'
                    }`}>
                      {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              ))}
              
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-card border border-border rounded-lg px-3 py-2 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="flex space-x-1">
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce" />
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                        <div className="w-1 h-1 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                      </div>
                      <span className="text-muted-foreground">AI is thinking...</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Suggestions */}
            {messages.length <= 1 && (
              <div className="px-3 md:px-4 py-2 border-t border-border flex-shrink-0">
                <div className="text-xs text-muted-foreground mb-2">Quick suggestions:</div>
                <div className="flex flex-wrap gap-1">
                  {suggestions.slice(0, isMobile ? 2 : 3).map((suggestion, index) => (
                    <Badge
                      key={index}
                      variant="outline"
                      className="cursor-pointer text-xs py-1 px-2 hover:bg-primary hover:text-primary-foreground transition-colors"
                      onClick={() => handleSuggestionClick(suggestion)}
                    >
                      {suggestion}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Input Area */}
            <div className="p-3 md:p-4 border-t border-border bg-background flex-shrink-0">
              <div className="flex items-center gap-2">
                <BrandInput
                  ref={inputRef}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Ask me anything about NaijaLancers..."
                  disabled={isLoading}
                  className="flex-1 text-sm"
                />
                <Button
                  onClick={sendMessage}
                  disabled={!message.trim() || isLoading}
                  size="sm"
                  className="px-3"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              
              {messages.length > 0 && (
                <div className="flex justify-between items-center mt-2">
                  <button
                    onClick={clearChat}
                    className="text-xs text-muted-foreground hover:text-primary transition-colors"
                  >
                    Clear chat
                  </button>
                  <div className="flex items-center gap-1">
                    <Zap className="h-3 w-3 text-green-500" />
                    <span className="text-xs text-muted-foreground">AI Online</span>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        )}
      </Card>
        </div>
      )}
    </>
  )
}

export default SmartAIAssistant