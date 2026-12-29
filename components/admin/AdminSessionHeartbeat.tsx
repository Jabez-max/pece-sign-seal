
'use client';

import { useEffect } from 'react';

export default function AdminSessionHeartbeat() {
  useEffect(() => {
    let isRunning = false;

    const sendHeartbeat = async () => {
      if (isRunning || document.visibilityState !== 'visible') {
        return;
      }

      isRunning = true;

      try {
        const response = await fetch('/api/auth/heartbeat', {
          method: 'POST',
          cache: 'no-store',
        });

        if (response.status === 401) {
          window.location.href = '/admin/login';
        }
      } catch (error) {
        console.error('Admin heartbeat error:', error);
      } finally {
        isRunning = false;
      }
    };

    sendHeartbeat();

    const interval = window.setInterval(sendHeartbeat, 30_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };

    window.addEventListener('focus', sendHeartbeat);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', sendHeartbeat);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return null;
}
