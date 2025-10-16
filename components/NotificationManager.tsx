'use client';

import { useEffect, useState, useCallback } from 'react';
import { useNotifications } from '@/lib/notifications';

interface NotificationManagerProps {
  userId: string;
  onNotificationReceived?: (notification: { title: string; body: string; data?: Record<string, unknown> }) => void;
}

export default function NotificationManager({ 
  userId, 
  onNotificationReceived 
}: NotificationManagerProps) {
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const { requestPermission, registerPushSubscription } = useNotifications();

  useEffect(() => {
    // Check if notifications are supported
    if ('Notification' in window) {
      setIsSupported(true);
      setPermission(Notification.permission);
    }

    // Request permission on component mount
    if (permission === 'default') {
      requestPermission().then(setPermission);
    }
  }, [permission, requestPermission]);

  const registerForPushNotifications = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      console.log('Push messaging is not supported');
      return;
    }

    try {
      // Register service worker
      const registration = await navigator.serviceWorker.register('/sw.js');
      console.log('Service Worker registered:', registration);

      // Get push subscription
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      });

      // Send subscription to server
      const response = await fetch('/api/notifications/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          subscription: {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: btoa(String.fromCharCode(...new Uint8Array(subscription.getKey('p256dh')!))),
              auth: btoa(String.fromCharCode(...new Uint8Array(subscription.getKey('auth')!)))
            }
          },
          userAgent: navigator.userAgent
        })
      });

      if (response.ok) {
        setIsSubscribed(true);
        console.log('Push subscription registered successfully');
      } else {
        console.error('Failed to register push subscription');
      }
    } catch (error) {
      console.error('Error registering for push notifications:', error);
    }
  }, [userId]);

  useEffect(() => {
    if (permission === 'granted' && !isSubscribed) {
      // Register for push notifications
      registerForPushNotifications();
    }
  }, [permission, isSubscribed, registerForPushNotifications]);

  const handleNotificationClick = useCallback((notification: Notification) => {
    // Handle notification click
    if (onNotificationReceived) {
      onNotificationReceived({
        title: notification.title,
        body: notification.body,
        data: notification.data
      });
    }
    
    // Close the notification
    notification.close();
  }, [onNotificationReceived]);

  useEffect(() => {
    // Listen for notification clicks
    if ('Notification' in window) {
      const handleClick = (event: Event) => {
        handleNotificationClick(event.target as Notification);
      };

      // Note: This is a simplified approach. In a real app, you'd handle this
      // through the service worker's notificationclick event
      document.addEventListener('notificationclick', handleClick);

      return () => {
        document.removeEventListener('notificationclick', handleClick);
      };
    }
  }, [handleNotificationClick]);

  // Don't render anything - this is a background component
  return null;
}

// Hook for easy notification management
export function useNotificationManager(userId: string) {
  const [notifications, setNotifications] = useState<{ title: string; body: string; data?: Record<string, unknown> }[]>([]);
  const { requestPermission, sendTestNotification } = useNotifications();

  const addNotification = (notification: { title: string; body: string; data?: Record<string, unknown> }) => {
    setNotifications(prev => [notification, ...prev.slice(0, 9)]); // Keep last 10
  };

  const requestNotificationPermission = async () => {
    const permission = await requestPermission();
    return permission === 'granted';
  };

  const sendTest = async () => {
    const success = await sendTestNotification({
      title: 'Test Notification',
      body: 'This is a test notification from the Emergency Response Platform',
      icon: '/favicon.ico'
    });
    return success;
  };

  return {
    notifications,
    addNotification,
    requestNotificationPermission,
    sendTest,
    isSupported: 'Notification' in window,
    permission: 'Notification' in window ? Notification.permission : 'denied'
  };
}
