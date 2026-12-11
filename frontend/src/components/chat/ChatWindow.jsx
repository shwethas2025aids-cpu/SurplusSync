import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowLeft,
  History,
  MapPin,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { getConversationWithUser, sendMessageRest } from '../../services/messageService';
import { getSocket } from '../../services/socketService';
import { extractErrorMessage } from '../../services/api';
import { sendMessageSchema } from '../../validation/messageSchemas';
import Button from '../common/Button';
import LoadingSpinner from '../common/LoadingSpinner';
import ErrorState from '../common/ErrorState';
import MessageBubble from './MessageBubble';

function getEntityId(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  return String(val._id || val.id || '');
}

function sortMessagesChronological(list) {
  return [...list].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export default function ChatWindow({
  targetUserId,
  relatedRequestId = '',
  relatedInventoryId = '',
  onConversationUpdated,
  onBack,
}) {
  const { user } = useAuth();
  const { socketStatus } = useNotifications();

  const [participant, setParticipant] = useState(null);
  const [messages, setMessages] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const [sendError, setSendError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);

  const sendingRef = useRef(false);
  const typingTimeoutRef = useRef(null);
  const partnerTypingClearRef = useRef(null);
  const bottomAnchorRef = useRef(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(sendMessageSchema),
    defaultValues: { content: '' },
  });

  const contentValue = watch('content') || '';

  const loadHistory = useCallback(
    async (requestedPage = 1, appendOlder = false) => {
      if (!targetUserId) return;
      if (appendOlder) {
        setLoadingOlder(true);
      } else {
        setLoading(true);
        setError('');
      }

      try {
        const response = await getConversationWithUser(targetUserId, {
          page: requestedPage,
          limit: 25,
        });
        const data = response?.data || {};
        setParticipant(data.participant || null);
        setPagination(
          data.pagination || {
            total: 0,
            page: requestedPage,
            limit: 25,
            totalPages: 1,
          }
        );

        const incoming = data.items || [];
        setMessages((prev) => {
          const combined = appendOlder ? [...incoming, ...prev] : incoming;
          const map = new Map();
          for (const item of combined) {
            if (item?._id) {
              map.set(String(item._id), item);
            }
          }
          return sortMessagesChronological(Array.from(map.values()));
        });

        setPage(requestedPage);
        if (!appendOlder) {
          onConversationUpdated?.();
        }
      } catch (err) {
        if (!appendOlder) {
          setError(extractErrorMessage(err, 'Unable to load conversation.'));
        } else {
          toast.error(extractErrorMessage(err, 'Unable to load older messages.'));
        }
      } finally {
        setLoading(false);
        setLoadingOlder(false);
      }
    },
    [targetUserId, onConversationUpdated]
  );

  useEffect(() => {
    setParticipant(null);
    setMessages([]);
    setPage(1);
    setSendError('');
    setPartnerTyping(false);
    reset({ content: '' });
    loadHistory(1, false);
  }, [targetUserId, loadHistory, reset]);

  useEffect(() => {
    if (!loading && page === 1 && bottomAnchorRef.current) {
      bottomAnchorRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loading, page]);

  // Real-time Socket.IO subscription scoped strictly to this conversation's participant
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !targetUserId || !user?._id) return undefined;

    const myId = String(user._id);
    const partnerId = String(targetUserId);

    const mergeIncomingMessage = (incoming) => {
      if (!incoming?._id) return;
      const senderId = getEntityId(incoming.sender);
      const receiverId = getEntityId(incoming.receiver);

      const belongsHere =
        (senderId === partnerId && receiverId === myId) ||
        (senderId === myId && receiverId === partnerId);

      if (!belongsHere) return;

      setMessages((prev) => {
        if (prev.some((m) => String(m._id) === String(incoming._id))) {
          return prev;
        }
        return sortMessagesChronological([...prev, incoming]);
      });

      if (senderId === partnerId) {
        setPartnerTyping(false);
      }
      onConversationUpdated?.();
    };

    const handleNew = (payload) => {
      mergeIncomingMessage(payload?.message);
    };

    const handleSent = (payload) => {
      mergeIncomingMessage(payload?.message);
    };

    const handleTyping = (payload) => {
      if (String(payload?.fromUserId) !== partnerId) return;
      const typingNow = Boolean(payload?.isTyping);
      setPartnerTyping(typingNow);

      if (partnerTypingClearRef.current) {
        clearTimeout(partnerTypingClearRef.current);
      }
      if (typingNow) {
        partnerTypingClearRef.current = setTimeout(() => {
          setPartnerTyping(false);
        }, 3000);
      }
    };

    socket.on('message:new', handleNew);
    socket.on('message:sent', handleSent);
    socket.on('message:typing', handleTyping);

    return () => {
      socket.off('message:new', handleNew);
      socket.off('message:sent', handleSent);
      socket.off('message:typing', handleTyping);
      if (partnerTypingClearRef.current) {
        clearTimeout(partnerTypingClearRef.current);
      }
    };
  }, [targetUserId, user?._id, socketStatus, onConversationUpdated]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      const socket = getSocket();
      if (socket?.connected && targetUserId) {
        socket.emit('message:typing', { receiverId: targetUserId, isTyping: false });
      }
    };
  }, [targetUserId]);

  const emitTyping = (isTyping) => {
    const socket = getSocket();
    if (!socket?.connected || !targetUserId) return;
    socket.emit('message:typing', { receiverId: targetUserId, isTyping });
  };

  const handleInputChange = () => {
    emitTyping(true);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      emitTyping(false);
    }, 1800);
  };

  const sendViaSocketOrRest = (payload) => {
    return new Promise((resolve, reject) => {
      const socket = getSocket();
      if (socket?.connected) {
        let settled = false;
        const timer = setTimeout(async () => {
          if (settled) return;
          settled = true;
          try {
            const restRes = await sendMessageRest(payload);
            resolve(restRes?.data?.message || null);
          } catch (err) {
            reject(err);
          }
        }, 4000);

        socket.emit('message:send', payload, (ack) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ack?.success) {
            resolve(ack.message || null);
          } else {
            reject(new Error(ack?.message || 'Failed to send message.'));
          }
        });
      } else {
        sendMessageRest(payload)
          .then((restRes) => resolve(restRes?.data?.message || null))
          .catch(reject);
      }
    });
  };

  const onSubmit = async (values) => {
    if (sendingRef.current || !targetUserId) return;
    if (participant && participant.isActive === false) {
      setSendError('Recipient account is deactivated and cannot receive messages.');
      return;
    }

    sendingRef.current = true;
    setIsSending(true);
    setSendError('');
    emitTyping(false);

    const payload = {
      receiverId: targetUserId,
      content: values.content.trim(),
    };
    if (relatedRequestId) payload.relatedRequestId = relatedRequestId;
    if (relatedInventoryId) payload.relatedInventoryId = relatedInventoryId;

    try {
      const sentMessage = await sendViaSocketOrRest(payload);
      if (sentMessage?._id) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id) === String(sentMessage._id))) {
            return prev;
          }
          return sortMessagesChronological([...prev, sentMessage]);
        });
      }
      reset({ content: '' });
      onConversationUpdated?.();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Unable to send message.';
      setSendError(msg);
      toast.error(msg);
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const isRecipientDeactivated = participant && participant.isActive === false;

  return (
    <div className="flex h-[620px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Chat Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 lg:hidden"
              aria-label="Back to conversations"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
            {(participant?.businessName || participant?.ownerName || 'P')
              .charAt(0)
              .toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-slate-900">
                {participant?.businessName || 'Private Conversation'}
              </h2>
              {isRecipientDeactivated && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                  Deactivated
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {participant?.ownerName && <span>{participant.ownerName}</span>}
              {participant?.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {participant.location}
                </span>
              )}
              {partnerTyping && (
                <span className="font-medium text-emerald-600">typing...</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <LoadingSpinner label="Loading conversation..." />
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center">
            <ErrorState message={error} onRetry={() => loadHistory(1, false)} />
          </div>
        ) : (
          <div className="space-y-3">
            {page < pagination.totalPages && (
              <div className="flex justify-center pb-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={loadingOlder}
                  onClick={() => loadHistory(page + 1, true)}
                >
                  <History className="h-3.5 w-3.5" />
                  {loadingOlder ? 'Loading...' : 'Load older messages'}
                </Button>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No messages yet. Start the negotiation or inquiry below.
              </div>
            ) : (
              messages.map((msg) => {
                const senderId = getEntityId(msg.sender);
                const isOwn = Boolean(user?._id) && senderId === String(user._id);
                return <MessageBubble key={msg._id} message={msg} isOwn={isOwn} />;
              })
            )}
            <div ref={bottomAnchorRef} />
          </div>
        )}
      </div>

      {/* Deactivated / Error Notice */}
      {isRecipientDeactivated && (
        <div className="flex items-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            This account has been deactivated. New messages cannot be sent to this user.
          </span>
        </div>
      )}

      {sendError && !isRecipientDeactivated && (
        <div className="flex items-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{sendError}</span>
        </div>
      )}

      {/* Message Composer */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="border-t border-slate-200 bg-white p-3"
      >
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <textarea
              rows={2}
              placeholder={
                isRecipientDeactivated
                  ? 'Messaging disabled for deactivated accounts'
                  : 'Write a private message to this business...'
              }
              disabled={isRecipientDeactivated || isSending || Boolean(error)}
              {...register('content', {
                onChange: handleInputChange,
              })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(onSubmit)();
                }
              }}
              className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100"
            />
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span className="text-rose-600">{errors.content?.message || ''}</span>
              <span
                className={
                  contentValue.length > 2000 ? 'font-medium text-rose-600' : 'text-slate-400'
                }
              >
                {contentValue.length} / 2000
              </span>
            </div>
          </div>
          <Button
            type="submit"
            variant="primary"
            disabled={isRecipientDeactivated || isSending || Boolean(error)}
            className="mb-5 shrink-0"
          >
            <Send className="h-4 w-4" />
            {isSending ? 'Sending...' : 'Send'}
          </Button>
        </div>
      </form>
    </div>
  );
}

