self.addEventListener('push',event=>{
  event.waitUntil(self.registration.showNotification('MARS Dashboard',{
    body:'Yangi bildirishnomangiz bor.',tag:'mars-new-notice',data:{href:'/notification-inbox'},
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/notification-inbox'));
});
