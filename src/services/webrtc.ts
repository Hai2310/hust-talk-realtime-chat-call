// Thin WebRTC helpers. Every connection always negotiates one audio and one video
// transceiver, so turning the camera on or sharing the screen later is just
// replaceTrack() and never needs a second offer.
import type { SignalData } from '../types';

export interface LocalTracks {
  audio: MediaStreamTrack | null;
  video: MediaStreamTrack | null;
}

export class Peer {
  readonly stream = new MediaStream();
  private pc: RTCPeerConnection;
  private pending: RTCIceCandidateInit[] = [];
  private queue: Promise<void> = Promise.resolve();
  private offered = false;
  private recover?: ReturnType<typeof setTimeout>;
  private videoBitrate = videoBudget(1);

  constructor(
    iceServers: RTCIceServer[],
    private local: () => LocalTracks,
    private send: (data: SignalData) => void,
    onState: (state: RTCPeerConnectionState) => void
  ) {
    this.pc = new RTCPeerConnection({ iceServers });
    this.pc.onicecandidate = (e) => e.candidate && this.send({ candidate: e.candidate.toJSON() });
    this.pc.onconnectionstatechange = () => {
      const state = this.pc.connectionState;
      onState(state);
      // The side that made the offer retries the network path (wifi to 4G, brief drops)
      clearTimeout(this.recover);
      if (this.offered && (state === 'disconnected' || state === 'failed')) {
        this.recover = setTimeout(() => this.restartIce(), state === 'failed' ? 0 : 3000);
      }
    };
    this.pc.ontrack = (e) => this.stream.addTrack(e.track);
  }

  /** Called by the side that starts the negotiation. */
  offer() {
    this.offered = true;
    return this.run(async () => {
      const tracks = this.local();
      this.pc.addTransceiver(tracks.audio ?? 'audio', { direction: 'sendrecv' });
      this.pc.addTransceiver(tracks.video ?? 'video', { direction: 'sendrecv' });
      await this.pc.setLocalDescription(await this.pc.createOffer());
      this.send({ description: this.pc.localDescription!.toJSON() });
      await this.tune();
    });
  }

  /**
   * Chrome starts video at about 300 kbps and needs ~30 s to reach 720p, so a
   * call looks blurry and choppy at first. `x-google-start-bitrate` on the video
   * codecs of the remote description lets it begin near the target instead.
   * Other browsers ignore the parameter.
   */
  private withStartBitrate(desc: RTCSessionDescriptionInit): RTCSessionDescriptionInit {
    if (!desc.sdp) return desc;
    const kbps = Math.round(Math.min(1_500_000, this.videoBitrate) / 1000);
    const lines = desc.sdp.split('\r\n');
    const out: string[] = [];
    let video = false;
    let codecs = new Set<string>();
    let pending: string[] = []; // payload types whose rtpmap had no fmtp line yet
    const flush = () => {
      for (const pt of pending) out.push(`a=fmtp:${pt} x-google-start-bitrate=${kbps}`);
      pending = [];
    };
    for (const line of lines) {
      if (line.startsWith('m=')) {
        flush();
        video = line.startsWith('m=video');
        codecs = new Set();
      } else if (video) {
        const map = line.match(/^a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\//i);
        if (map) codecs.add(map[1]);
        const fmtp = line.match(/^a=fmtp:(\d+) /);
        if (fmtp && codecs.has(fmtp[1])) {
          pending = pending.filter((pt) => pt !== fmtp[1]);
          out.push(line.includes('x-google-start-bitrate') ? line : `${line};x-google-start-bitrate=${kbps}`);
          continue;
        }
        if (map) {
          out.push(line);
          pending.push(map[1]);
          continue;
        }
        // An fmtp line, if any, follows its rtpmap; add one for codecs that have none
        if (!line.startsWith('a=rtcp-fb:') && !line.startsWith('a=fmtp:')) flush();
      }
      out.push(line);
    }
    flush();
    return { type: desc.type, sdp: out.join('\r\n') };
  }

  /** Upload budget for this connection's video; meetings split it across peers. */
  setVideoBudget(bps: number) {
    if (bps === this.videoBitrate) return;
    this.videoBitrate = bps;
    this.run(() => this.tune());
  }

  /**
   * Encoder settings: voice gets network priority so it stays smooth when the
   * link is congested, the camera may use more bitrate (sharper picture) and
   * keeps 30 fps, and a shared screen keeps its resolution so text stays legible.
   */
  private async tune() {
    for (const t of this.pc.getTransceivers()) {
      const sender = t.sender;
      const params = sender.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
      if (!params.encodings?.length) continue; // not negotiated yet
      const enc = params.encodings[0] as RTCRtpEncodingParameters & { priority?: string; networkPriority?: string };
      if (t.receiver.track.kind === 'audio') {
        enc.maxBitrate = 64_000;
        enc.priority = 'high';
        enc.networkPriority = 'high';
      } else {
        const screen = sender.track?.contentHint === 'detail';
        enc.maxBitrate = screen ? Math.max(this.videoBitrate, 1_500_000) : this.videoBitrate;
        enc.maxFramerate = screen ? 15 : 30;
        params.degradationPreference = screen ? 'maintain-resolution' : 'balanced';
      }
      await sender.setParameters(params).catch((err) => console.warn('[webrtc] tune', err));
    }
  }

  private restartIce() {
    return this.run(async () => {
      if (this.pc.signalingState === 'closed' || this.pc.connectionState === 'connected') return;
      await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart: true }));
      this.send({ description: this.pc.localDescription!.toJSON() });
    });
  }

  receive(data: SignalData) {
    return this.run(async () => {
      if (data.description) {
        await this.pc.setRemoteDescription(this.withStartBitrate(data.description));
        if (data.description.type === 'offer') {
          const tracks = this.local();
          for (const t of this.pc.getTransceivers()) {
            t.direction = 'sendrecv';
            await t.sender.replaceTrack(tracks[t.receiver.track.kind as keyof LocalTracks]);
          }
          await this.pc.setLocalDescription(await this.pc.createAnswer());
          this.send({ description: this.pc.localDescription!.toJSON() });
          await this.tune();
        }
        for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c);
      } else if (data.candidate) {
        if (this.pc.remoteDescription) await this.pc.addIceCandidate(data.candidate);
        else this.pending.push(data.candidate);
      }
    });
  }

  setTrack(kind: 'audio' | 'video', track: MediaStreamTrack | null) {
    const t = this.pc.getTransceivers().find((x) => x.receiver.track.kind === kind);
    if (!t || t.sender.track === track) return;
    // Camera and screen need different encoder settings, so retune after the swap
    this.run(async () => {
      await t.sender.replaceTrack(track);
      await this.tune();
    });
  }

  async roundTripMs(): Promise<number | null> {
    const stats = await this.pc.getStats();
    let value: number | null = null;
    stats.forEach((r) => {
      if (r.type === 'candidate-pair' && r.nominated && typeof r.currentRoundTripTime === 'number') {
        value = Math.round(r.currentRoundTripTime * 1000);
      }
    });
    return value;
  }

  close() {
    clearTimeout(this.recover);
    this.pc.close();
  }

  private run(task: () => Promise<void>) {
    this.queue = this.queue.then(task).catch((err) => console.warn('[webrtc]', err));
    return this.queue;
  }
}

// Mono 48 kHz is what Opus encodes natively, so nothing is resampled on the way.
const AUDIO: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: 48_000,
};
export const VIDEO: MediaTrackConstraints = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30, max: 30 },
  facingMode: 'user',
};

/**
 * Bitrate for each outgoing video stream. A 1-1 call gets a high ceiling for a
 * sharp 720p picture; in a mesh meeting every peer is a separate upload, so the
 * total is split to keep home and 4G uplinks from choking.
 */
export function videoBudget(peers: number): number {
  if (peers <= 1) return 4_000_000;
  if (peers === 2) return 2_000_000;
  if (peers <= 4) return 1_200_000;
  return 700_000;
}

/** Gets what it can: mic + camera, then mic only, then nothing (listen only). */
export async function getLocalTracks(wantVideo: boolean): Promise<LocalTracks> {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) return { audio: null, video: null };
  const attempts: MediaStreamConstraints[] = wantVideo
    ? [{ audio: AUDIO, video: VIDEO }, { audio: AUDIO }, { video: VIDEO }]
    : [{ audio: AUDIO }];
  for (const constraints of attempts) {
    try {
      const stream = await devices.getUserMedia(constraints);
      return { audio: stream.getAudioTracks()[0] || null, video: stream.getVideoTracks()[0] || null };
    } catch {
      // try the next, smaller request
    }
  }
  return { audio: null, video: null };
}

/** Reports loudness (0..1) of a stream about ten times a second. */
export function watchVolume(stream: MediaStream, onLevel: (level: number) => void): () => void {
  if (stream.getAudioTracks().length === 0) return () => {};
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  context.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += (v - 128) ** 2;
    onLevel(Math.min(1, Math.sqrt(sum / data.length) / 40));
  }, 100);
  return () => {
    clearInterval(timer);
    context.close().catch(() => {});
  };
}
