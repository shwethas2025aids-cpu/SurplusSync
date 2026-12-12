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
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerBusiness,
} from '../services/authService';
import {
  setRoleMismatchSyncHandler,
  setUnauthorizedHandler,
} from '../services/api';

const AuthContext = createContext(null);
const AUTH_CHANNEL_NAME = 'surplussync_auth_sync';

function broadcastAuthChange(user) {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.postMessage({
      userId: user?._id || null,
      tradingRole: user?.tradingRole || null,
      businessName: user?.businessName || null,
    });
    channel.close();
  } catch {
    // BroadcastChannel unavailable
  }
}

/**
 * Provides application-wide HttpOnly cookie authentication state and helpers.
 * Never persists tokens or passwords in localStorage or sessionStorage.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Deduplicates concurrent GET /api/auth/me calls (e.g. React StrictMode double mount)
  const inFlightSessionRef = useRef(null);

  const refreshUser = useCallback(async () => {
    if (!inFlightSessionRef.current) {
      inFlightSessionRef.current = getCurrentUser().finally(() => {
        inFlightSessionRef.current = null;
      });
    }

    try {
      const response = await inFlightSessionRef.current;
      const fetchedUser = response?.data?.user || null;
      setUser(fetchedUser);
      return fetchedUser;
    } catch (error) {
      const status = error?.response?.status;
      // 401 (no/expired cookie) or 403 (deactivated) means no valid active session
      if (status === 401 || status === 403) {
        setUser(null);
        return null;
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      try {
        if (!inFlightSessionRef.current) {
          inFlightSessionRef.current = getCurrentUser().finally(() => {
            inFlightSessionRef.current = null;
          });
        }
        const response = await inFlightSessionRef.current;
        if (isMounted) {
          setUser(response?.data?.user || null);
        }
      } catch {
        // Safe fallback when unauthenticated, expired cookie, or backend temporarily offline
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Track currently shown user ID so cross-tab cookie overwrites are detected clearly
  const activeUserIdRef = useRef(null);
  useEffect(() => {
    activeUserIdRef.current = user?._id || null;
  }, [user?._id]);

  // Automatically clear stale client user state if a protected API returns 401,
  // or resync /auth/me across sibling browser tabs if shared localhost cookie changed.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });

    setRoleMismatchSyncHandler(() => {
      refreshUser()
        .then((synced) => {
          const prevId = activeUserIdRef.current;
          if (prevId && synced?._id && String(synced._id) !== String(prevId)) {
            toast.error(
              `Session cookie switched in another tab to ${synced.businessName} (${synced.tradingRole}). Use a separate browser profile or Incognito window to keep Buyer and Seller open simultaneously.`
            );
          }
        })
        .catch(() => {});
    });

    let channel = null;
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event) => {
          const incomingId = event?.data?.userId || null;
          if (String(incomingId || '') !== String(activeUserIdRef.current || '')) {
            refreshUser()
              .then((synced) => {
                if (synced?.businessName && activeUserIdRef.current && String(synced._id) !== String(activeUserIdRef.current)) {
                  toast(`Active account switched to ${synced.businessName}.`, { icon: '🔄' });
                }
              })
              .catch(() => {});
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      setUnauthorizedHandler(null);
      setRoleMismatchSyncHandler(null);
      if (channel) {
        channel.close();
      }
    };
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const response = await loginUser(credentials);
    const loggedInUser = response?.data?.user || null;
    setUser(loggedInUser);
    broadcastAuthChange(loggedInUser);
    return response;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await registerBusiness(payload);
    const registeredUser = response?.data?.user || null;
    setUser(registeredUser);
    broadcastAuthChange(registeredUser);
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      // Clear local auth state even if cookie was already absent/expired on server
      setUser(null);
      broadcastAuthChange(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Access authentication state and actions from any component inside AuthProvider.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;

