// A worker's timers keep their pace in a hidden tab, where the page's own timers slow down to one per second, then
// one per minute, and its animation frames stop.
setInterval(() => postMessage(0), 1000 / 30);
