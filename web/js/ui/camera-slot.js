// iOS only delivers frames to a <video> that is in the document, so one element is moved
// between the visible preview slots and a hidden "park" container. A permanent reference
// is kept because re-rendering a screen can detach the element from the document.
let video = null;

export function cameraVideo() {
  if (!video) video = document.getElementById('camera');
  return video;
}

export function attachCamera(slot) {
  const v = cameraVideo();
  if (slot && v.parentElement !== slot) slot.appendChild(v);
  // Moving a playing <video> can pause it on iOS.
  if (v.srcObject && v.paused) v.play().catch(() => {});
}

export function parkCamera() {
  const v = cameraVideo();
  const park = document.getElementById('camera-park');
  if (v.parentElement !== park) park.appendChild(v);
  if (v.srcObject && v.paused) v.play().catch(() => {});
}
