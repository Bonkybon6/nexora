import React, { useEffect, useRef, useState } from 'react';
import { Lock, MessageSquare, Plus, Send, Shield } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ChatConversation, ChatMessage, IncidentRecord, UserProfile } from '../types/shieldly';
import { formatUtcTimestamp } from './ShieldLogo';

interface AssistantViewProps {
  user: UserProfile;
  linkedIncidentId?: string | null;
  compact?: boolean;
}

const STARTER_PROMPTS = [
  'I clicked a suspicious link. What should I do right now?',
  'Someone accessed my account from another location.',
  'I received a suspicious banking text message asking for a code.',
  'How do I secure my social media account with MFA?',
];

export function AssistantView({ user, linkedIncidentId = null, compact = false }: AssistantViewProps) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(linkedIncidentId || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = async () => {
    try {
      const [convRes, incRes] = await Promise.all([
        apiRequest<{ conversations: ChatConversation[] }>('/api/chat/conversations'),
        apiRequest<{ incidents: IncidentRecord[] }>('/api/incidents'),
      ]);
      setConversations(convRes.conversations);
      setIncidents(incRes.incidents);
      if (!activeConvId && convRes.conversations.length > 0 && !linkedIncidentId) {
        const first = convRes.conversations[0];
        setActiveConvId(first.id);
        void loadMessages(first.id);
      }
    } catch {
      // ignore
    }
  };

  const loadMessages = async (convId: string) => {
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(`/api/chat/conversations/${convId}/messages`);
      setMessages(res.messages);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadConversations();
  }, []);

  useEffect(() => {
    if (linkedIncidentId) {
      setSelectedIncidentId(linkedIncidentId);
      setActiveConvId('');
      setMessages([]);
    }
  }, [linkedIncidentId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setActiveConvId('');
    setMessages([]);
    setError('');
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setError('');
    setSending(true);
    if (!promptText) setInput('');

    const optimisticUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiRequest<{
        conversationId: string;
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
      }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConvId || undefined,
          incidentId: selectedIncidentId || undefined,
          message: text,
        }),
      });
      setActiveConvId(res.conversationId);
      setMessages((prev) => [...prev.filter((m) => m.id !== optimisticUser.id), res.userMessage, res.assistantMessage]);
      await loadConversations();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setError(err instanceof Error ? err.message : 'Assistant failed to respond.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={compact ? 'flex h-full flex-col' : 'grid gap-6 lg:grid-cols-12'}>
      {!compact && (
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-[#1E2D4A] bg-[#0D1526] p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h1 className="font-display text-lg font-bold text-white">SHIELDLY AI Assistant</h1>
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Plus className="h-3.5 w-3.5" />
                New Chat
              </button>
            </div>

            <div className="mb-4">
              <label className="block text-[11px] font-medium text-slate-400 mb-1">
                Link Authorized Incident Context (optional)
              </label>
              <select
                value={selectedIncidentId}
                onChange={(e) => setSelectedIncidentId(e.target.value)}
                className="w-full rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="">General Cybersecurity Guidance</option>
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.title} ({inc.severity})
                  </option>
                ))}
              </select>
            </div>

            <h2 className="text-xs font-semibold text-slate-400 mb-2">Saved Conversations</h2>
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No saved chats yet.</p>
              ) : (
                conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveConvId(c.id);
                      if (c.incidentId) setSelectedIncidentId(c.incidentId);
                      void loadMessages(c.id);
                    }}
                    className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                      activeConvId === c.id
                        ? 'border-blue-500 bg-[#131E36]'
                        : 'border-[#1E2D4A] bg-[#060A13] hover:border-slate-600'
                    }`}
                  >
                    <p className="text-xs font-medium text-white truncate">{c.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {formatUtcTimestamp(c.updatedAt)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div
        className={
          compact
            ? 'flex flex-1 flex-col min-h-0'
            : 'lg:col-span-8 flex flex-col rounded-xl border border-[#1E2D4A] bg-[#0D1526] h-[640px]'
        }
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#1E2D4A] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-cyan-400" />
            <div>
              <p className="font-display text-sm font-semibold text-white">SHIELDLY AI Assistant</p>
              <p className="text-[11px] text-slate-400">
                {user.isMinor ? 'Youth-safe mode · Simple guidance' : 'Context-aware cyber response guidance'}
              </p>
            </div>
          </div>
          {compact && (
            <button
              type="button"
              onClick={handleNewChat}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              New Chat
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#1E2D4A] bg-[#060A13] p-4 text-xs leading-relaxed text-slate-300">
                Ask me about suspicious links, account recovery, MFA setup, or next steps for a reported incident. I
                will never ask for your passwords, OTP codes, or recovery keys.
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleSend(p)}
                    className="rounded-lg border border-[#1E2D4A] bg-[#060A13] p-3 text-left text-xs text-slate-200 hover:border-blue-500 transition-colors"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-cyan-400 mb-1" />
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'border border-[#1E2D4A] bg-[#060A13] text-slate-200'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl border border-[#1E2D4A] bg-[#060A13] px-4 py-3 text-xs text-slate-400">
                SHIELDLY Assistant is analyzing your question...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-5 mb-2 rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="border-t border-[#1E2D4A] p-4"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a cybersecurity question (never share passwords or OTPs)..."
              className="flex-1 rounded-lg border border-[#1E2D4A] bg-[#060A13] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="h-3 w-3" />
            Saved securely to your account. Never enter passwords, PINs, or 2FA codes.
          </p>
        </form>
      </div>
    </div>
  );
}
