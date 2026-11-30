self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || "Pemberitahuan WA-LAB";
  
  const options = {
    body: data.body || "Terdapat pesan atau tugas baru.",
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    data: {
      url: data.url || "/"
    },
    vibrate: [200, 100, 200]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  // Membuka atau memfokuskan tab aplikasi jika diklik
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(event.notification.data.url);
      }
    })
  );
});
