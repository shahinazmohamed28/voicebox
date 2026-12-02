import { useEffect, useState, useRef } from 'react';
import { api, getAccessToken } from '../api';

/**
 * Loads notifications and opens a WebSocket for live pushes
 * (e.g. the moment the dean replies to a complaint).
 */
export function useNotifications(user) {
  const [notifications, setNotifications] = useState([]);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    api('/notifications')
      .then((res) => { if (!cancelled) setNotifications(res.data); })
      .catch(() => {});

    const base = import.meta.env.VITE_API_URL || '';
    const wsUrl = `${base.replace(/^http/, 'ws') || location.origin.replace(/^http/, 'ws')}/ws?token=${getAccessToken()}`;
    try {
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;
      socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'connected') return;
        setNotifications((prev) => [
          { id: msg.notificationId || `live-${Date.now()}`, type: msg.type, payload: msg, read_at: null, created_at: new Date().toISOString() },
          ...prev,
        ]);
      };
      return () => {
        cancelled = true;
        socket.close();
      };
    } catch {
      return () => { cancelled = true; };
    }
  }, [user]);

  const unread = notifications.filter((n) => !n.read_at).length;
  const markRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    if (typeof id === 'number') await api(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
  };

  return { notifications, unread, markRead };
}
