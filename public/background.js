// The original game keeps playing when its window is not in front (Unity's "Run In Background"). A browser stops
// drawing a hidden tab and slows its timers down, so a hidden tab is driven by a worker's clock instead, and a
// connection the page keeps with itself stops Chrome-based browsers from freezing the tab to save energy (they leave
// pages with an open WebRTC data channel alone). Time the browser still takes away (a sleeping computer, a phone that
// puts the browser in the background) is caught up by the engine when the page wakes up.
export function keepRunning(tick) {
  try {
    new Worker("/clock.js").onmessage = () => tick(performance.now());
  } catch (error) {
    console.warn("Background clock unavailable", error);
  }
  stayAwake().catch(error => console.warn("Background connection unavailable", error));
}

async function stayAwake() {
  if (typeof RTCPeerConnection !== "function") return;
  const [local, remote] = [new RTCPeerConnection(), new RTCPeerConnection()];
  local.onicecandidate = event => event.candidate && remote.addIceCandidate(event.candidate).catch(() => {});
  remote.onicecandidate = event => event.candidate && local.addIceCandidate(event.candidate).catch(() => {});
  const channel = local.createDataChannel("awake");
  remote.ondatachannel = event => { event.channel.onmessage = () => {}; };
  channel.onopen = () => channel.send("awake");
  await local.setLocalDescription();
  await remote.setRemoteDescription(local.localDescription);
  await remote.setLocalDescription();
  await local.setRemoteDescription(remote.localDescription);
  // Keep references alive for the page's lifetime.
  keepRunning.connection = [local, remote, channel];
}
