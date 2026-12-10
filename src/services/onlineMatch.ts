import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, getGuestPlayerId, handleFirestoreError, OperationType } from '../firebase';
import {
  ArenaId,
  CombatActionType,
  OnlineCombatState,
  OnlineGuestInput,
  OnlineRole,
  OnlineRoomData,
  WrestlingTechniqueId,
} from '../types/game';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export type OnlineTransportMode = 'connecting' | 'p2p' | 'cloud';

export interface OnlineMatchCallbacks {
  onRoomUpdate: (room: OnlineRoomData) => void;
  onTransportChange: (mode: OnlineTransportMode) => void;
  onHostState: (state: OnlineCombatState) => void;
  onGuestInput: (input: OnlineGuestInput) => void;
  onError: (message: string) => void;
}

export class OnlineMatchSession {
  public role: OnlineRole = 'none';
  public roomCode = '';
  public transport: OnlineTransportMode = 'connecting';

  private callbacks: OnlineMatchCallbacks;
  private unsubs: Unsubscribe[] = [];
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private pendingIce: string[] = [];
  private localIceQueue: string[] = [];
  private appliedRemoteIceCount = 0;
  private iceFlushTimer: number | null = null;
  private iceSeq = 0;
  private offerApplied = false;
  private answerApplied = false;

  private lastStateWriteAt = 0;
  private lastInputWriteAt = 0;
  private stateSeq = 0;
  private inputSeq = 0;
  private lastSeenRemoteSeq = -1;
  private activeUid = '';
  private disposed = false;

  constructor(callbacks: OnlineMatchCallbacks) {
    this.callbacks = callbacks;
  }

  private getPlayerUid(): string {
    return auth.currentUser?.uid || getGuestPlayerId();
  }

  private sanitizeFighterId(id: string): string {
    const clean = id.toLowerCase().replace(/[^a-z0-9_]/g, '');
    return clean || 'botir';
  }

  private sanitizeName(name: string): string {
    return (name || 'Polvon').trim().slice(0, 44) || 'Polvon';
  }

  public async createRoom(params: {
    hostName: string;
    hostFighterId: string;
    arenaId: ArenaId;
    roundSeconds: number;
  }): Promise<OnlineRoomData> {
    this.cleanupConnections();
    this.disposed = false;
    this.role = 'host';

    const uid = this.getPlayerUid();
    this.activeUid = uid;
    const hostName = this.sanitizeName(params.hostName);
    const hostFighterId = this.sanitizeFighterId(params.hostFighterId);
    const roundSeconds = [60, 90, 120, 180].includes(params.roundSeconds)
      ? params.roundSeconds
      : 120;

    let code = '';
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = String(Math.floor(100000 + Math.random() * 900000));
      const snap = await getDoc(doc(db, 'rooms', candidate));
      if (!snap.exists()) {
        code = candidate;
        break;
      }
    }
    if (!code) {
      throw new Error('Bo‘sh xona kodi yaratib bo‘lmadi, qayta urinib ko‘ring');
    }

    this.roomCode = code;
    const roomPath = `rooms/${code}`;
    const initialRoom: OnlineRoomData = {
      roomCode: code,
      hostUid: uid,
      hostName,
      hostFighterId,
      guestUid: null,
      guestName: null,
      guestFighterId: null,
      arenaId: params.arenaId,
      roundSeconds,
      status: 'waiting',
      winnerSlot: null,
      hostOfferSdp: '',
      guestAnswerSdp: '',
    };

    try {
      await setDoc(doc(db, 'rooms', code), {
        ...initialRoom,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, roomPath);
    }

    this.setupHostPeerAndSignals(code, uid);
    this.subscribeRoomAndSignals(code, 'host');
    this.callbacks.onRoomUpdate(initialRoom);
    return initialRoom;
  }

  public async joinRoom(params: {
    roomCode: string;
    guestName: string;
    guestFighterId: string;
  }): Promise<OnlineRoomData> {
    const cleanCode = params.roomCode.replace(/\D/g, '').slice(0, 6);
    if (!/^[0-9]{6}$/.test(cleanCode)) {
      throw new Error('6 xonali raqamli kodni kiriting');
    }

    this.cleanupConnections();
    this.disposed = false;
    this.role = 'guest';
    this.roomCode = cleanCode;

    const uid = this.getPlayerUid();
    this.activeUid = uid;
    const roomRef = doc(db, 'rooms', cleanCode);
    const roomPath = `rooms/${cleanCode}`;

    let snap;
    try {
      snap = await getDoc(roomRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, roomPath);
    }

    if (!snap || !snap.exists()) {
      throw new Error(`${cleanCode} kodli xona topilmadi!`);
    }

    const existing = snap.data() as OnlineRoomData;
    if (existing.status !== 'waiting' || existing.guestUid !== null) {
      throw new Error('Bu xonaga allaqachon kirilgan yoki o‘yin tugagan');
    }

    const guestName = this.sanitizeName(params.guestName);
    const guestFighterId = this.sanitizeFighterId(params.guestFighterId);

    try {
      await updateDoc(roomRef, {
        guestUid: uid,
        guestName,
        guestFighterId,
        status: 'ready',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }

    const joinedRoom: OnlineRoomData = {
      ...existing,
      guestUid: uid,
      guestName,
      guestFighterId,
      status: 'ready',
    };

    this.initGuestPeer(cleanCode, uid);
    if (existing.hostOfferSdp) {
      await this.applyHostOfferAndReply(cleanCode, existing.hostOfferSdp);
    }
    this.subscribeRoomAndSignals(cleanCode, 'guest');
    this.callbacks.onRoomUpdate(joinedRoom);
    return joinedRoom;
  }

  public async updateHostSettings(patch: {
    hostFighterId?: string;
    arenaId?: ArenaId;
    roundSeconds?: number;
  }): Promise<void> {
    if (this.role !== 'host' || !this.roomCode) return;
    const roomPath = `rooms/${this.roomCode}`;
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.hostFighterId) payload.hostFighterId = this.sanitizeFighterId(patch.hostFighterId);
    if (patch.arenaId) payload.arenaId = patch.arenaId;
    if (patch.roundSeconds) payload.roundSeconds = patch.roundSeconds;
    try {
      await updateDoc(doc(db, 'rooms', this.roomCode), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  }

  public async updateGuestFighter(guestFighterId: string): Promise<void> {
    if (this.role !== 'guest' || !this.roomCode) return;
    const roomPath = `rooms/${this.roomCode}`;
    try {
      await updateDoc(doc(db, 'rooms', this.roomCode), {
        guestFighterId: this.sanitizeFighterId(guestFighterId),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  }

  public async startMatchAsHost(params: {
    hostFighterId: string;
    arenaId: ArenaId;
    roundSeconds: number;
  }): Promise<void> {
    if (this.role !== 'host' || !this.roomCode) return;
    const roomPath = `rooms/${this.roomCode}`;
    try {
      await updateDoc(doc(db, 'rooms', this.roomCode), {
        status: 'playing',
        hostFighterId: this.sanitizeFighterId(params.hostFighterId),
        arenaId: params.arenaId,
        roundSeconds: params.roundSeconds,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  }

  public sendHostState(state: Omit<OnlineCombatState, 'seq'>): void {
    if (this.disposed || this.role !== 'host' || !this.roomCode) return;
    const seq = ++this.stateSeq;
    const fullState: OnlineCombatState = { ...state, seq };

    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify({ kind: 's', data: fullState }));
        return;
      } catch {
        // Fallback to Firestore below
      }
    }

    const now = performance.now();
    if (now - this.lastStateWriteAt < 150) return;
    this.lastStateWriteAt = now;
    const uid = this.activeUid || this.getPlayerUid();
    const sigRef = doc(db, 'rooms', this.roomCode, 'signals', 'host_state');
    void setDoc(sigRef, {
      uid,
      seq,
      state: fullState,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  public sendGuestInput(params: {
    moveX: number;
    moveZ: number;
    action: CombatActionType | '';
    techniqueId: WrestlingTechniqueId | '';
    actionSeq: number;
    immediate?: boolean;
  }): void {
    if (this.disposed || this.role !== 'guest' || !this.roomCode) return;
    const seq = ++this.inputSeq;
    const input: OnlineGuestInput = {
      seq,
      moveX: Number(params.moveX.toFixed(3)),
      moveZ: Number(params.moveZ.toFixed(3)),
      action: params.action,
      techniqueId: params.techniqueId,
      actionSeq: params.actionSeq,
    };

    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify({ kind: 'i', data: input }));
        return;
      } catch {
        // Fallback to Firestore below
      }
    }

    const now = performance.now();
    if (!params.immediate && now - this.lastInputWriteAt < 110) return;
    this.lastInputWriteAt = now;
    const uid = this.activeUid || this.getPlayerUid();
    const sigRef = doc(db, 'rooms', this.roomCode, 'signals', 'guest_input');
    void setDoc(sigRef, {
      uid,
      ...input,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  public async finishRoom(winnerSlot: 1 | 2 | null = null): Promise<void> {
    if (!this.roomCode) return;
    const roomRef = doc(db, 'rooms', this.roomCode);
    try {
      await updateDoc(roomRef, {
        status: 'finished',
        winnerSlot,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Room may already be finished or deleted
    }
  }

  private setTransport(next: OnlineTransportMode): void {
    if (this.transport === next) return;
    this.transport = next;
    this.callbacks.onTransportChange(next);
  }

  private setupHostPeerAndSignals(roomCode: string, uid: string): void {
    try {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      this.pc = pc;
      const dc = pc.createDataChannel('kurash-sync', { ordered: false, maxRetransmits: 0 });
      this.wireDataChannel(dc);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.queueLocalIce(roomCode, 'host_ice', uid, JSON.stringify(ev.candidate.toJSON()));
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          if (this.dc?.readyState !== 'open') {
            this.setTransport('cloud');
          }
        }
      };

      void (async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const sdpStr = JSON.stringify(offer);
        if (sdpStr.length <= 16384 && !this.disposed) {
          await updateDoc(doc(db, 'rooms', roomCode), {
            hostOfferSdp: sdpStr,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      })().catch(() => this.setTransport('cloud'));
    } catch {
      this.setTransport('cloud');
    }
  }

  private initGuestPeer(roomCode: string, uid: string): void {
    try {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      this.pc = pc;
      pc.ondatachannel = (ev) => this.wireDataChannel(ev.channel);
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.queueLocalIce(roomCode, 'guest_ice', uid, JSON.stringify(ev.candidate.toJSON()));
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          if (this.dc?.readyState !== 'open') {
            this.setTransport('cloud');
          }
        }
      };
    } catch {
      this.setTransport('cloud');
    }
  }

  private async applyHostOfferAndReply(roomCode: string, offerJson: string): Promise<void> {
    if (this.offerApplied || !this.pc || !offerJson) return;
    this.offerApplied = true;
    try {
      const desc = JSON.parse(offerJson) as RTCSessionDescriptionInit;
      await this.pc.setRemoteDescription(desc);
      await this.flushPendingRemoteIce();
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      const answerStr = JSON.stringify(answer);
      if (answerStr.length <= 16384 && !this.disposed) {
        await updateDoc(doc(db, 'rooms', roomCode), {
          guestAnswerSdp: answerStr,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      this.setTransport('cloud');
    }
  }

  private async applyGuestAnswer(answerJson: string): Promise<void> {
    if (this.answerApplied || !this.pc || !answerJson) return;
    this.answerApplied = true;
    try {
      const desc = JSON.parse(answerJson) as RTCSessionDescriptionInit;
      await this.pc.setRemoteDescription(desc);
      await this.flushPendingRemoteIce();
    } catch {
      this.setTransport('cloud');
    }
  }

  private wireDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      this.setTransport('p2p');
    };
    dc.onclose = () => {
      if (!this.disposed) this.setTransport('cloud');
    };
    dc.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      try {
        const msg = JSON.parse(ev.data) as { kind: string; data: unknown };
        if (msg.kind === 's' && this.role === 'guest') {
          const st = msg.data as OnlineCombatState;
          if (st.seq > this.lastSeenRemoteSeq) {
            this.lastSeenRemoteSeq = st.seq;
            this.callbacks.onHostState(st);
          }
        } else if (msg.kind === 'i' && this.role === 'host') {
          const inp = msg.data as OnlineGuestInput;
          if (inp.seq > this.lastSeenRemoteSeq) {
            this.lastSeenRemoteSeq = inp.seq;
            this.callbacks.onGuestInput(inp);
          }
        }
      } catch {
        // Ignore malformed packet
      }
    };
  }

  private queueLocalIce(
    roomCode: string,
    signalId: 'host_ice' | 'guest_ice',
    uid: string,
    candJson: string,
  ): void {
    if (this.localIceQueue.length >= 38 || candJson.length > 500) return;
    this.localIceQueue.push(candJson);
    if (this.iceFlushTimer !== null) return;
    this.iceFlushTimer = window.setTimeout(() => {
      this.iceFlushTimer = null;
      if (this.disposed || this.localIceQueue.length === 0) return;
      const batch = [...this.localIceQueue];
      const seq = ++this.iceSeq;
      void setDoc(doc(db, 'rooms', roomCode, 'signals', signalId), {
        uid,
        seq,
        candidates: batch,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }, 220);
  }

  private async handleRemoteIceList(candidates: string[]): Promise<void> {
    for (let i = this.appliedRemoteIceCount; i < candidates.length; i++) {
      this.appliedRemoteIceCount = i + 1;
      const candStr = candidates[i];
      if (!candStr) continue;
      if (!this.pc || !this.pc.remoteDescription) {
        this.pendingIce.push(candStr);
      } else {
        try {
          await this.pc.addIceCandidate(JSON.parse(candStr) as RTCIceCandidateInit);
        } catch {
          // Ignore incompatible candidate
        }
      }
    }
  }

  private async flushPendingRemoteIce(): Promise<void> {
    if (!this.pc || !this.pc.remoteDescription) return;
    while (this.pendingIce.length > 0) {
      const next = this.pendingIce.shift();
      if (!next) continue;
      try {
        await this.pc.addIceCandidate(JSON.parse(next) as RTCIceCandidateInit);
      } catch {
        // Ignore
      }
    }
  }

  private subscribeRoomAndSignals(roomCode: string, role: 'host' | 'guest'): void {
    const roomRef = doc(db, 'rooms', roomCode);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists() || this.disposed) return;
        const data = snap.data() as OnlineRoomData;
        if (role === 'host' && data.guestAnswerSdp) {
          void this.applyGuestAnswer(data.guestAnswerSdp);
        } else if (role === 'guest' && data.hostOfferSdp) {
          void this.applyHostOfferAndReply(roomCode, data.hostOfferSdp);
        }
        this.callbacks.onRoomUpdate(data);
      },
      (err) => {
        this.callbacks.onError(err.message);
      },
    );
    this.unsubs.push(unsubRoom);

    // Fallback cloud mode timer: if P2P hasn't opened within 2.5s, mark cloud relay ready
    window.setTimeout(() => {
      if (!this.disposed && this.transport === 'connecting') {
        this.setTransport('cloud');
      }
    }, 2500);

    const remoteIceId = role === 'host' ? 'guest_ice' : 'host_ice';
    const unsubIce = onSnapshot(
      doc(db, 'rooms', roomCode, 'signals', remoteIceId),
      (snap) => {
        if (!snap.exists() || this.disposed) return;
        const data = snap.data() as { candidates?: string[] };
        if (Array.isArray(data.candidates)) {
          void this.handleRemoteIceList(data.candidates);
        }
      },
      () => {},
    );
    this.unsubs.push(unsubIce);

    if (role === 'host') {
      const unsubInput = onSnapshot(
        doc(db, 'rooms', roomCode, 'signals', 'guest_input'),
        (snap) => {
          if (!snap.exists() || this.disposed) return;
          if (this.dc?.readyState === 'open') return; // P2P handles live channel
          const data = snap.data() as OnlineGuestInput;
          if (typeof data.seq === 'number' && data.seq > this.lastSeenRemoteSeq) {
            this.lastSeenRemoteSeq = data.seq;
            this.callbacks.onGuestInput(data);
          }
        },
        () => {},
      );
      this.unsubs.push(unsubInput);
    } else {
      const unsubState = onSnapshot(
        doc(db, 'rooms', roomCode, 'signals', 'host_state'),
        (snap) => {
          if (!snap.exists() || this.disposed) return;
          if (this.dc?.readyState === 'open') return; // P2P handles live channel
          const data = snap.data() as { seq?: number; state?: OnlineCombatState };
          if (data.state && typeof data.seq === 'number' && data.seq > this.lastSeenRemoteSeq) {
            this.lastSeenRemoteSeq = data.seq;
            this.callbacks.onHostState(data.state);
          }
        },
        () => {},
      );
      this.unsubs.push(unsubState);
    }
  }

  private cleanupConnections(): void {
    if (this.iceFlushTimer !== null) {
      window.clearTimeout(this.iceFlushTimer);
      this.iceFlushTimer = null;
    }
    for (const unsub of this.unsubs) {
      unsub();
    }
    this.unsubs = [];
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        // Ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }
    this.pendingIce = [];
    this.localIceQueue = [];
    this.appliedRemoteIceCount = 0;
    this.offerApplied = false;
    this.answerApplied = false;
    this.lastSeenRemoteSeq = -1;
    this.stateSeq = 0;
    this.inputSeq = 0;
    this.activeUid = '';
    this.transport = 'connecting';
  }

  public dispose(): void {
    this.disposed = true;
    this.cleanupConnections();
    this.role = 'none';
    this.roomCode = '';
  }
}
