import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CALL_LIMITS,
  clampCallDisplayName,
  clampCallInitials,
  clampHexColor,
  clampSdp,
  sanitizeIceCandidateInit,
  type CallParticipant,
  type FirestoreDirectCallDoc,
} from '../utils/callLogic';

export interface LiveDirectCallRecord extends FirestoreDirectCallDoc {
  createdAtMs: number;
}

export interface LiveCallCandidateRecord {
  id: string;
  senderUid: string;
  targetUid: string;
  candidate: RTCIceCandidateInit;
}

export interface RoomCallSignalRecord {
  id: string;
  roomId: string;
  senderUid: string;
  targetUid: string;
  kind: 'offer' | 'answer' | 'candidate';
  sdp?: string;
  candidate?: string;
  sdpMid?: string;
  sdpMLineIndex?: number;
}

export async function createDirectCallOffer(params: {
  callId: string;
  callerUid: string;
  calleeUid: string;
  mode: 'voice' | 'video';
  callerName: string;
  callerInitials: string;
  callerColor: string;
  callerPhotoURL?: string;
  calleeName: string;
  calleeInitials: string;
  calleeColor: string;
  calleePhotoURL?: string;
  offerSdp: string;
  callerAudio: boolean;
  callerVideo: boolean;
}): Promise<void> {
  const path = `calls/${params.callId}`;
  const callerName = clampCallDisplayName(params.callerName);
  const calleeName = clampCallDisplayName(params.calleeName);

  const payload: Record<string, unknown> = {
    id: params.callId,
    callerUid: params.callerUid,
    calleeUid: params.calleeUid,
    participants: [params.callerUid, params.calleeUid],
    mode: params.mode,
    status: 'ringing',
    callerName,
    callerInitials: clampCallInitials(params.callerInitials, callerName),
    callerColor: clampHexColor(params.callerColor, '#6C4CF1'),
    calleeName,
    calleeInitials: clampCallInitials(params.calleeInitials, calleeName),
    calleeColor: clampHexColor(params.calleeColor, '#22C7B8'),
    offerSdp: clampSdp(params.offerSdp),
    offerType: 'offer',
    callerAudio: Boolean(params.callerAudio),
    callerVideo: Boolean(params.callerVideo),
    calleeAudio: false,
    calleeVideo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.callerPhotoURL) {
    payload.callerPhotoURL = params.callerPhotoURL.slice(0, CALL_LIMITS.PHOTO_URL_MAX);
  }
  if (params.calleePhotoURL) {
    payload.calleePhotoURL = params.calleePhotoURL.slice(0, CALL_LIMITS.PHOTO_URL_MAX);
  }

  try {
    await setDoc(doc(db, 'calls', params.callId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToUserCalls(
  uid: string,
  onUpdate: (calls: LiveDirectCallRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'calls'),
    where('participants', 'array-contains', uid),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: LiveDirectCallRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const ts = raw.createdAt as { toMillis?: () => number } | undefined;
          return {
            ...(raw as unknown as FirestoreDirectCallDoc),
            id: d.id,
            createdAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'calls');
      } catch {
        // Logged safely inside handleFirestoreError
      }
    },
  );
}

export function subscribeToDirectCallDoc(
  callId: string,
  onUpdate: (call: LiveDirectCallRecord | null) => void,
): () => void {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const ts = raw.createdAt as { toMillis?: () => number } | undefined;
      onUpdate({
        ...(raw as unknown as FirestoreDirectCallDoc),
        id: snap.id,
        createdAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `calls/${callId}`);
      } catch {
        // Logged safely
      }
    },
  );
}

export async function answerDirectCall(params: {
  callId: string;
  answerSdp: string;
  calleeAudio: boolean;
  calleeVideo: boolean;
}): Promise<void> {
  const path = `calls/${params.callId}`;
  try {
    await updateDoc(doc(db, 'calls', params.callId), {
      status: 'connected',
      answerSdp: clampSdp(params.answerSdp),
      answerType: 'answer',
      calleeAudio: Boolean(params.calleeAudio),
      calleeVideo: Boolean(params.calleeVideo),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function declineDirectCall(callId: string, endedByUid: string): Promise<void> {
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'declined',
      endedByUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endDirectCall(callId: string, endedByUid: string): Promise<void> {
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'ended',
      endedByUid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Call may already be ended/declined or deleted.
  }
}

export async function updateDirectCallMedia(params: {
  callId: string;
  role: 'caller' | 'callee';
  audioEnabled: boolean;
  videoEnabled: boolean;
}): Promise<void> {
  const patch =
    params.role === 'caller'
      ? {
          callerAudio: Boolean(params.audioEnabled),
          callerVideo: Boolean(params.videoEnabled),
          updatedAt: serverTimestamp(),
        }
      : {
          calleeAudio: Boolean(params.audioEnabled),
          calleeVideo: Boolean(params.videoEnabled),
          updatedAt: serverTimestamp(),
        };
  try {
    await updateDoc(doc(db, 'calls', params.callId), patch);
  } catch {
    // Non-fatal if peer just ended call.
  }
}

export async function updateDirectCallOfferSdp(callId: string, offerSdp: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      offerSdp: clampSdp(offerSdp),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if call already ended
  }
}

export async function updateDirectCallAnswerSdp(callId: string, answerSdp: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'calls', callId), {
      answerSdp: clampSdp(answerSdp),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if call already ended
  }
}

export async function sendCallCandidate(params: {
  callId: string;
  senderUid: string;
  targetUid: string;
  candidate: RTCIceCandidateInit;
}): Promise<void> {
  const sanitized = sanitizeIceCandidateInit(params.candidate);
  if (!sanitized) return;
  const candId = `cand_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'calls', params.callId, 'candidates', candId), {
      id: candId,
      senderUid: params.senderUid,
      targetUid: params.targetUid,
      candidate: sanitized.candidate,
      sdpMid: sanitized.sdpMid,
      sdpMLineIndex: sanitized.sdpMLineIndex,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient ICE candidate failures after hangup.
  }
}

export function subscribeToCallCandidates(
  callId: string,
  selfUid: string,
  onCandidate: (record: LiveCallCandidateRecord) => void,
): () => void {
  const seen = new Set<string>();
  const q = query(
    collection(db, 'calls', callId, 'candidates'),
    where('targetUid', '==', selfUid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      for (const docSnap of snap.docs) {
        if (seen.has(docSnap.id)) continue;
        seen.add(docSnap.id);
        const data = docSnap.data() as Record<string, unknown>;
        if (data.senderUid === selfUid) continue;
        if (typeof data.candidate !== 'string') continue;
        onCandidate({
          id: docSnap.id,
          senderUid: String(data.senderUid || ''),
          targetUid: String(data.targetUid || ''),
          candidate: {
            candidate: data.candidate,
            sdpMid: typeof data.sdpMid === 'string' ? data.sdpMid : '0',
            sdpMLineIndex: typeof data.sdpMLineIndex === 'number' ? data.sdpMLineIndex : 0,
          },
        });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `calls/${callId}/candidates`);
      } catch {
        // Logged safely
      }
    },
  );
}

// --- Cross-Server Group Room Call Signaling ---

export async function joinFirestoreRoomCall(params: {
  roomId: string;
  participant: CallParticipant;
}): Promise<{ paused: boolean; hostUid: string }> {
  const roomRef = doc(db, 'roomCalls', params.roomId);
  const snap = await getDoc(roomRef);
  let hostUid = params.participant.id;
  let paused = false;

  if (!snap.exists()) {
    await setDoc(roomRef, {
      id: params.roomId,
      hostUid: params.participant.id,
      paused: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    const existing = snap.data() as { hostUid?: string; paused?: boolean };
    paused = Boolean(existing.paused);
    hostUid = existing.hostUid || params.participant.id;
    if (paused && hostUid !== params.participant.id) {
      throw new Error('This room call is currently paused by the host.');
    }
    if (hostUid !== params.participant.id) {
      const hostParticipantSnap = await getDoc(
        doc(db, 'roomCalls', params.roomId, 'participants', hostUid),
      );
      if (!hostParticipantSnap.exists()) {
        await updateDoc(roomRef, {
          hostUid: params.participant.id,
          paused: false,
          updatedAt: serverTimestamp(),
        });
        hostUid = params.participant.id;
        paused = false;
      }
    }
  }

  const name = clampCallDisplayName(params.participant.name);
  await setDoc(doc(db, 'roomCalls', params.roomId, 'participants', params.participant.id), {
    uid: params.participant.id,
    roomId: params.roomId,
    name,
    initials: clampCallInitials(params.participant.initials, name),
    avatarColor: clampHexColor(params.participant.avatarColor, '#6C4CF1'),
    audioEnabled: Boolean(params.participant.audioEnabled),
    videoEnabled: Boolean(params.participant.videoEnabled),
    handRaised: Boolean(params.participant.handRaised),
    isHost: hostUid === params.participant.id || Boolean(params.participant.isHost),
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { paused, hostUid };
}

export async function updateFirestoreRoomCallMedia(params: {
  roomId: string;
  uid: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  handRaised: boolean;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'roomCalls', params.roomId, 'participants', params.uid), {
      audioEnabled: Boolean(params.audioEnabled),
      videoEnabled: Boolean(params.videoEnabled),
      handRaised: Boolean(params.handRaised),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if leaving.
  }
}

export async function leaveFirestoreRoomCall(roomId: string, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'roomCalls', roomId, 'participants', uid));
  } catch {
    // Ignore already removed.
  }
}

export async function toggleFirestoreRoomPause(roomId: string, paused: boolean): Promise<void> {
  await updateDoc(doc(db, 'roomCalls', roomId), {
    paused,
    updatedAt: serverTimestamp(),
  });
}

export async function muteFirestoreRoomParticipant(roomId: string, targetUid: string): Promise<void> {
  await updateDoc(doc(db, 'roomCalls', roomId, 'participants', targetUid), {
    audioEnabled: false,
    handRaised: false,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeToFirestoreRoomCall(
  roomId: string,
  onState: (state: { paused: boolean; hostUid: string } | null) => void,
): () => void {
  return onSnapshot(
    doc(db, 'roomCalls', roomId),
    (snap) => {
      if (!snap.exists()) {
        onState(null);
        return;
      }
      const data = snap.data() as { paused?: boolean; hostUid?: string };
      onState({ paused: Boolean(data.paused), hostUid: String(data.hostUid || '') });
    },
    () => {},
  );
}

export function subscribeToFirestoreRoomParticipants(
  roomId: string,
  onUpdate: (participants: CallParticipant[]) => void,
): () => void {
  const q = query(
    collection(db, 'roomCalls', roomId, 'participants'),
    where('roomId', '==', roomId),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            name: String(data.name || 'Member'),
            initials: String(data.initials || 'ML'),
            avatarColor: String(data.avatarColor || '#6C4CF1'),
            audioEnabled: Boolean(data.audioEnabled),
            videoEnabled: Boolean(data.videoEnabled),
            handRaised: Boolean(data.handRaised),
            isHost: Boolean(data.isHost),
          };
        }),
      );
    },
    () => {},
  );
}

export async function sendFirestoreRoomSignal(params: {
  roomId: string;
  senderUid: string;
  targetUid: string;
  kind: 'offer' | 'answer' | 'candidate';
  sdp?: string;
  candidate?: RTCIceCandidateInit;
}): Promise<void> {
  const signalId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const payload: Record<string, unknown> = {
    id: signalId,
    roomId: params.roomId,
    senderUid: params.senderUid,
    targetUid: params.targetUid,
    kind: params.kind,
    createdAt: serverTimestamp(),
  };
  if (params.sdp) payload.sdp = clampSdp(params.sdp);
  if (params.candidate) {
    const clean = sanitizeIceCandidateInit(params.candidate);
    if (!clean) return;
    payload.candidate = clean.candidate;
    payload.sdpMid = clean.sdpMid;
    payload.sdpMLineIndex = clean.sdpMLineIndex;
  }
  try {
    await setDoc(doc(db, 'roomCalls', params.roomId, 'signals', signalId), payload);
  } catch {
    // Non-fatal if participant left.
  }
}

export function subscribeToFirestoreRoomSignals(
  roomId: string,
  selfUid: string,
  onSignal: (signal: RoomCallSignalRecord) => void,
): () => void {
  const seen = new Set<string>();
  const q = query(
    collection(db, 'roomCalls', roomId, 'signals'),
    where('targetUid', '==', selfUid),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      for (const docSnap of snap.docs) {
        if (seen.has(docSnap.id)) continue;
        seen.add(docSnap.id);
        const data = docSnap.data() as Record<string, unknown>;
        onSignal({
          id: docSnap.id,
          roomId: String(data.roomId || roomId),
          senderUid: String(data.senderUid || ''),
          targetUid: String(data.targetUid || selfUid),
          kind: (data.kind as 'offer' | 'answer' | 'candidate') || 'candidate',
          sdp: typeof data.sdp === 'string' ? data.sdp : undefined,
          candidate: typeof data.candidate === 'string' ? data.candidate : undefined,
          sdpMid: typeof data.sdpMid === 'string' ? data.sdpMid : undefined,
          sdpMLineIndex: typeof data.sdpMLineIndex === 'number' ? data.sdpMLineIndex : undefined,
        });
      }
    },
    () => {},
  );
}
