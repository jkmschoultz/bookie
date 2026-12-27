// Shows Bookie's notifications and opens the right page when one is tapped. It does nothing else: no caching, and it
// never touches the app's requests. What it's sent is PushMessage in shared/notifications.ts.

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Browsers insist that every push shows something.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Bookie', {
      body: message.body || 'There’s news in Bookie.',
      tag: message.tag,
      icon: '/icon-192.png',
      data: { url: message.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.focused) || windows[0];
      if (!open) return self.clients.openWindow(`/?open=${encodeURIComponent(url)}`);
      // Bookie is open: it goes there itself (src/components/NotificationTaps.tsx), without loading again.
      open.postMessage({ type: 'open', url });
      await open.focus();
    })(),
  );
});
