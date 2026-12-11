import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquare, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { getConversations } from '../services/messageService';
import { getSocket } from '../services/socketService';
import { extractErrorMessage } from '../services/api';
import { formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ChatWindow from '../components/chat/ChatWindow';

export default function Messages() {
  const { user } = useAuth();
  const { socketStatus } = useNotifications();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlUserId = searchParams.get('userId') || '';
  const urlRequestId = searchParams.get('requestId') || '';
  const urlInventoryId = searchParams.get('inventoryId') || '';

  const [conversations, setConversations] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(urlUserId);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (urlUserId) {
      setSelectedUserId(urlUserId);
    }
  }, [urlUserId]);

  const fetchConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const response = await getConversations();
      const list = response?.data?.conversations || [];
      setConversations(list);
    } catch (err) {
      if (!silent) {
        setError(extractErrorMessage(err, 'Failed to load conversations.'));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Refresh conversation summaries silently when live private messages arrive
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleRealtimeMessage = () => {
      fetchConversations({ silent: true });
    };

    socket.on('message:new', handleRealtimeMessage);
    socket.on('message:sent', handleRealtimeMessage);

    return () => {
      socket.off('message:new', handleRealtimeMessage);
      socket.off('message:sent', handleRealtimeMessage);
    };
  }, [socketStatus, fetchConversations]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const name = conv.participant?.businessName?.toLowerCase() || '';
      const owner = conv.participant?.ownerName?.toLowerCase() || '';
      const snippet = conv.lastMessage?.content?.toLowerCase() || '';
      return name.includes(q) || owner.includes(q) || snippet.includes(q);
    });
  }, [conversations, searchQuery]);

  const handleSelectConversation = (partnerId) => {
    setSelectedUserId(partnerId);
    const next = new URLSearchParams();
    next.set('userId', partnerId);
    setSearchParams(next, { replace: true });
  };

  const handleClearSelection = () => {
    setSelectedUserId('');
    setSearchParams({}, { replace: true });
  };

  const silentRefresh = useCallback(() => {
    fetchConversations({ silent: true });
  }, [fetchConversations]);

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          title="Private Messages"
          subtitle="Direct private conversations with buyers and sellers regarding listings and orders."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fetchConversations()}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Conversation List Panel */}
          <div
            className={`lg:col-span-4 ${
              selectedUserId ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="flex h-[620px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search businesses or messages..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {loading ? (
                  <div className="flex h-full items-center justify-center p-6">
                    <LoadingSpinner label="Loading chats..." />
                  </div>
                ) : error ? (
                  <div className="p-4">
                    <ErrorState message={error} onRetry={() => fetchConversations()} />
                  </div>
                ) : filteredConversations.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={MessageSquare}
                      title="No conversations yet"
                      description="Open any inventory listing, request, or transaction to start messaging a counterparty."
                    />
                  </div>
                ) : (
                  filteredConversations.map((conv) => {
                    const partner = conv.participant || {};
                    const partnerId = String(partner._id || '');
                    const isSelected = partnerId && partnerId === String(selectedUserId);
                    const isLastFromMe =
                      user?._id &&
                      String(conv.lastMessage?.sender || '') === String(user._id);

                    return (
                      <button
                        key={conv.conversationKey || partnerId}
                        type="button"
                        onClick={() => handleSelectConversation(partnerId)}
                        className={`w-full px-4 py-3 text-left transition ${
                          isSelected
                            ? 'border-l-4 border-l-emerald-600 bg-emerald-50/70'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {partner.businessName || partner.ownerName || 'Business User'}
                              </p>
                              {partner.isActive === false && (
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <p className="mt-1 truncate text-xs text-slate-600">
                              {isLastFromMe ? 'You: ' : ''}
                              {conv.lastMessage?.content || '—'}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-[11px] text-slate-400">
                              {formatDateTime(conv.lastMessage?.createdAt)}
                            </span>
                            {conv.unreadCount > 0 && (
                              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Active Conversation Window */}
          <div
            className={`lg:col-span-8 ${
              selectedUserId ? 'block' : 'hidden lg:block'
            }`}
          >
            {selectedUserId ? (
              <ChatWindow
                targetUserId={selectedUserId}
                relatedRequestId={
                  selectedUserId === urlUserId ? urlRequestId : ''
                }
                relatedInventoryId={
                  selectedUserId === urlUserId ? urlInventoryId : ''
                }
                onConversationUpdated={silentRefresh}
                onBack={handleClearSelection}
              />
            ) : (
              <div className="flex h-[620px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <EmptyState
                  icon={MessageSquare}
                  title="Select a conversation"
                  description="Choose a conversation on the left or click 'Message' on any listing, request, or transaction."
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

