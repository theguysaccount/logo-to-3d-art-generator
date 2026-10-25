// Turn rendered frames and an AudioBuffer into a video file, entirely on the device.
// Preferred: WebCodecs (faster than real time) into MP4 (H.264 + AAC, or Opus where AAC
// encoding isn't available). If H.264 can't be encoded: VP9 + Opus in WebM. Without WebCodecs:
// MediaRecorder, which records in real time.

const VENDOR = new URL("../vendor/", import.meta.url);

const AVC_1080 = ["avc1.640028", "avc1.4d0028", "avc1.420028", "avc1.640032"];
const AVC_720 = ["avc1.64001f", "avc1.4d001f", "avc1.42001f", "avc1.640028"];

export async function pickVideoCodec(width, height, fps) {
  if (typeof VideoEncoder === "undefined") return null;
  const big = width * height > 1280 * 720;
  // Bits per pixel per frame: enough for slow-moving photos; 1080p lands near 4.4 Mbit/s.
  const bitrate = Math.round(width * height * fps * (big ? 0.07 : 0.09));
  const tries = [
    ...(big ? AVC_1080 : AVC_720).map((codec) => ({ container: "mp4", muxCodec: "avc", config: { codec, width, height, bitrate, framerate: fps, avc: { format: "avc" } } })),
    { container: "webm", muxCodec: "V_VP9", config: { codec: "vp09.00.41.08", width, height, bitrate, framerate: fps } },
    { container: "webm", muxCodec: "V_VP8", config: { codec: "vp8", width, height, bitrate, framerate: fps } },
  ];
  for (const t of tries) {
    try {
      const s = await VideoEncoder.isConfigSupported(t.config);
      if (s.supported) return t;
    } catch { /* try the next one */ }
  }
  return null;
}

export async function pickAudioCodec(container, sampleRate, numberOfChannels) {
  if (typeof AudioEncoder === "undefined") return null;
  const tries = container === "mp4"
    ? [{ muxCodec: "aac", config: { codec: "mp4a.40.2", sampleRate, numberOfChannels, bitrate: 160000 } },
       { muxCodec: "opus", config: { codec: "opus", sampleRate, numberOfChannels, bitrate: 128000 } }]
    : [{ muxCodec: "A_OPUS", config: { codec: "opus", sampleRate, numberOfChannels, bitrate: 128000 } }];
  for (const t of tries) {
    try {
      const s = await AudioEncoder.isConfigSupported(t.config);
      if (s.supported) return t;
    } catch { /* next */ }
  }
  return null;
}

/**
 * Encode `frames` frames. drawFrame(f) must resolve to the canvas holding frame f.
 * @returns {Promise<{blob: Blob, mime: string, ext: string, codec: string, method: string}>}
 */
export async function encodeVideo({ width, height, fps, frames, drawFrame, audio, onProgress = () => {}, signal }) {
  const video = await pickVideoCodec(width, height, fps);
  if (!video) return recordRealtime({ width, height, fps, frames, drawFrame, audio, onProgress, signal });
  const audioPick = audio ? await pickAudioCodec(video.container, audio.sampleRate, audio.numberOfChannels) : null;
  const lib = await import(new URL(video.container === "mp4" ? "mp4-muxer.mjs" : "webm-muxer.mjs", VENDOR).href);
  const target = new lib.ArrayBufferTarget();
  const muxer = new lib.Muxer({
    target,
    video: { codec: video.muxCodec, width, height, frameRate: fps },
    ...(audioPick ? { audio: { codec: audioPick.muxCodec, sampleRate: audio.sampleRate, numberOfChannels: audio.numberOfChannels } } : {}),
    ...(video.container === "mp4" ? { fastStart: "in-memory" } : {}),
    firstTimestampBehavior: "offset",
  });
  let failure = null;
  const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failure = e; } });
  venc.configure(video.config);
  const frameUs = 1e6 / fps;
  for (let f = 0; f < frames; f++) {
    if (signal?.aborted) { venc.close(); throw new DOMException("Cancelled", "AbortError"); }
    if (failure) throw failure;
    const canvas = await drawFrame(f);
    const vf = new VideoFrame(canvas, { timestamp: Math.round(f * frameUs), duration: Math.round(frameUs) });
    venc.encode(vf, { keyFrame: f % (fps * 2) === 0 });
    vf.close();
    while (venc.encodeQueueSize > 6) await drain(venc);
    onProgress((f + 1) / frames);
  }
  await venc.flush();
  venc.close();
  if (failure) throw failure;
  if (audioPick) await encodeAudio(audio, audioPick, muxer, frames / fps);
  muxer.finalize();
  const mime = video.container === "mp4" ? "video/mp4" : "video/webm";
  return { blob: new Blob([target.buffer], { type: mime }), mime, ext: video.container, codec: video.config.codec + (audioPick ? " + " + audioPick.config.codec : ""), method: "webcodecs" };
}

// Wait for the encoder to take a frame off its queue. The "dequeue" event fires as it does; the
// short timer is only a fallback for browsers without it.
function drain(enc) {
  return new Promise((r) => {
    const done = () => { enc.removeEventListener?.("dequeue", done); clearTimeout(t); r(); };
    const t = setTimeout(done, 50);
    enc.addEventListener?.("dequeue", done);
  });
}

async function encodeAudio(buffer, pick, muxer, seconds) {
  let failure = null;
  const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failure = e; } });
  aenc.configure(pick.config);
  const sr = buffer.sampleRate, ch = buffer.numberOfChannels;
  const total = Math.min(buffer.length, Math.round(seconds * sr));
  const block = 4096;
  const chans = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  for (let s = 0; s < total; s += block) {
    const n = Math.min(block, total - s);
    const planar = new Float32Array(n * ch);
    for (let c = 0; c < ch; c++) planar.set(chans[c].subarray(s, s + n), c * n);
    const ad = new AudioData({ format: "f32-planar", sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round((s / sr) * 1e6), data: planar });
    aenc.encode(ad);
    ad.close();
    if (failure) throw failure;
    if (aenc.encodeQueueSize > 16) await drain(aenc);
  }
  await aenc.flush();
  aenc.close();
  if (failure) throw failure;
}

// Fallback: play the reel into a MediaRecorder in real time.
async function recordRealtime({ width, height, fps, frames, drawFrame, audio, onProgress, signal }) {
  if (typeof MediaRecorder === "undefined") throw new Error("This browser can't make videos. Try a recent Chrome, Edge, Firefox or Safari.");
  const first = await drawFrame(0);
  const stream = first.captureStream(fps);
  let actx = null;
  if (audio) {
    actx = new AudioContext({ sampleRate: audio.sampleRate });
    const dest = actx.createMediaStreamDestination();
    const src = actx.createBufferSource();
    src.buffer = audio; src.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    stream._src = src;
  }
  const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    .find((m) => MediaRecorder.isTypeSupported(m)) || "";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(width * height * fps * 0.08) });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start(500);
  stream._src?.start();
  const t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    if (signal?.aborted) break;
    const due = t0 + (f * 1000) / fps;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    await drawFrame(f);
    onProgress((f + 1) / frames);
  }
  await new Promise((r) => setTimeout(r, 1000 / fps));
  rec.stop();
  await done;
  actx?.close();
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
  const type = (mime || "video/webm").split(";")[0];
  return { blob: new Blob(chunks, { type }), mime: type, ext: type.includes("mp4") ? "mp4" : "webm", codec: mime || "default", method: "mediarecorder" };
}
