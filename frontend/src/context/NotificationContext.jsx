import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';
import { connectSocket, disconnectSocket } from '../services/socketService';
import { extractErrorMessage } from '../services/api';

const NotificationContext = createContext(null);

/**
 * Manages authenticated Socket.IO lifecycle, live notifications, unread count,
 * and deduplication for incoming real-time events.
 */
export function NotificationProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [socketStatus, setSocketStatus] = useState('disconnected');

  // Track IDs & read states outside React state updaters to prevent StrictMode/duplicate side effects
  const seenNotificationIdsRef = useRef(new Set());
  const readNotificationIdsRef = useRef(new Set());

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError('');
    try {
      const response = await getNotifications({ page: 1, limit: 15 });
      const data = response?.data || {};
      const items = data.items || [];

      seenNotificationIdsRef.current = new Set(items.map((n) => n._id));
      readNotificationIdsRef.current = new Set(
        items.filter((n) => n.isRead).map((n) => n._id)
      );

      setNotifications(items);
      setUnreadCount(data.unreadCount ?? 0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch notifications.'));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      disconnectSocket();
      seenNotificationIdsRef.current.clear();
      readNotificationIdsRef.current.clear();
      setNotifications([]);
      setUnreadCount(0);
      setSocketStatus('disconnected');
      setError('');
      return undefined;
    }

    refreshNotifications();

    setSocketStatus('connecting');
    const socket = connectSocket();

    const handleConnect = () => setSocketStatus('connected');
    const handleReady = () => setSocketStatus('connected');
    const handleDisconnect = () => setSocketStatus('disconnected');
    const handleReconnectAttempt = () => setSocketStatus('reconnecting');
    const handleConnectError = () => setSocketStatus('error');

    const handleNewNotification = (payload) => {
      const incoming = payload?.notification;
      if (!incoming?._id) return;

      if (seenNotificationIdsRef.current.has(incoming._id)) {
        return;
      }

      seenNotificationIdsRef.current.add(incoming._id);
      if (incoming.isRead) {
        readNotificationIdsRef.current.add(incoming._id);
      }

      setNotifications((prev) => {
        if (prev.some((n) => n._id === incoming._id)) return prev;
        return [incoming, ...prev].slice(0, 30);
      });

      if (!incoming.isRead) {
        setUnreadCount((c) => c + 1);
        toast(incoming.title || 'New notification', {
          icon: '🔔',
        });
      }
    };

    const handleNotificationRead = (payload) => {
      const targetId = payload?.notificationId;
      if (!targetId) return;

      const wasAlreadyRead = readNotificationIdsRef.current.has(targetId);
      if (!wasAlreadyRead) {
        readNotificationIdsRef.current.add(targetId);
        if (seenNotificationIdsRef.current.has(targetId)) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
      }

      setNotifications((prev) =>
        prev.map((n) =>
          n._id === targetId
            ? { ...n, isRead: true, readAt: payload.readAt || n.readAt }
            : n
        )
      );
    };

    const handleAllRead = (payload) => {
      for (const id of seenNotificationIdsRef.current) {
        readNotificationIdsRef.current.add(id);
      }
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: payload?.readAt || n.readAt }))
      );
      setUnreadCount(0);
    };

    socket.on('connect', handleConnect);
    socket.on('connection:ready', handleReady);
    socket.on('disconnect', handleDisconnect);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on('connect_error', handleConnectError);
    socket.on('notification:new', handleNewNotification);
    socket.on('notification:read', handleNotificationRead);
    socket.on('notification:all_read', handleAllRead);

    if (socket.connected) {
      setSocketStatus('connected');
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('connection:ready', handleReady);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('connect_error', handleConnectError);
      socket.off('notification:new', handleNewNotification);
      socket.off('notification:read', handleNotificationRead);
      socket.off('notification:all_read', handleAllRead);
    };
  }, [isAuthenticated, user?._id, refreshNotifications]);

  const markAsRead = useCallback(async (notificationId) => {
    const response = await markNotificationRead(notificationId);
    const updated = response?.data?.notification;

    if (!readNotificationIdsRef.current.has(notificationId)) {
      readNotificationIdsRef.current.add(notificationId);
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    setNotifications((prev) =>
      prev.map((n) =>
        n._id === notificationId ? updated || { ...n, isRead: true } : n
      )
    );

    return response;
  }, []);

  const markAllAsRead = useCallback(async () => {
    const response = await markAllNotificationsRead();
    const readAt = response?.data?.readAt || new Date().toISOString();

    for (const id of seenNotificationIdsRef.current) {
      readNotificationIdsRef.current.add(id);
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt })));
    setUnreadCount(0);
    return response;
  }, []);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      error,
      socketStatus,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
    }),
    [
      notifications,
      unreadCount,
      loading,
      error,
      socketStatus,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}

export default NotificationContext;
