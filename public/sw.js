/* Fixed, body-free notification: push payloads are never rendered as instructions. */
self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("Agent Social World", {
    body: "Your agent has an update.", tag: "asw-phone", data: { path: "/home?panel=phone" },
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const destination = new URL("/home?panel=phone", self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const current = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (current) { await current.navigate(destination); await current.focus(); }
    else await self.clients.openWindow(destination);
  })());
});
