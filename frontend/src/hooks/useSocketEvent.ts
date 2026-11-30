import { useEffect, useRef } from 'react';
import { connectSocket } from '../services/socket';

/**
 * Subscribes to a Socket.IO event for the lifetime of the component. The
 * handler ref keeps the latest closure without re-subscribing every render.
 */
export const useSocketEvent = <T,>(event: string, handler: (payload: T) => void, enabled = true) => {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) return;
    const socket = connectSocket();
    if (!socket) return;
    const listener = (payload: T) => handlerRef.current(payload);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [event, enabled]);
};
