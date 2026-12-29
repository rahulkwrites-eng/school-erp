/* start the app after every file has loaded */
App.boot();

/* keeps the app's own files on the device, so it opens even on a weak line */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
