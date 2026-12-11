import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerBusiness,
} from '../services/authService';
import { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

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

  // Automatically clear stale client user state if a protected API returns 401 at runtime
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await loginUser(credentials);
    const loggedInUser = response?.data?.user || null;
    setUser(loggedInUser);
    return response;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await registerBusiness(payload);
    const registeredUser = response?.data?.user || null;
    setUser(registeredUser);
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      // Clear local auth state even if cookie was already absent/expired on server
      setUser(null);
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

