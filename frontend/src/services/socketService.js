import { io } from 'socket.io-client';
import { SOCKET_BASE_URL } from './api';

let socketInstance = null;

/**
 * Initialize or return the shared Socket.IO client authenticated via HttpOnly cookies.
 * Never creates duplicate connections and never reads JWTs from browser storage.
 */
export function connectSocket() {
  if (socketInstance) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(SOCKET_BASE_URL, {
    withCredentials: true,
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socketInstance;
}

/**
 * Return the current Socket.IO instance (or null if disconnected).
 */
export function getSocket() {
  return socketInstance;
}

/**
 * Cleanly disconnect and remove all listeners (called on logout or auth expiry).
 */
export function disconnectSocket() {
  if (!socketInstance) return;
  socketInstance.removeAllListeners();
  socketInstance.disconnect();
  socketInstance = null;
}

