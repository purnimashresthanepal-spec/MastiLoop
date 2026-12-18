import type {
  TurnConfigurationStatus,
  TurnDiagnosticsReport,
  TurnProbeResult,
} from '../utils/turnLogic.ts';
import {
  createTurnService as createCoreTurnService,
  generateEphemeralTurnCredentials as generateCoreEphemeralTurnCredentials,
  probeTurnEndpoint as probeCoreTurnEndpoint,
} from './turnCore.mjs';

export interface IceServerResponsePayload {
  iceServers: Array<{
    urls: string | string[];
    username?: string;
    credential?: string;
  }>;
  hasTurn: boolean;
  expiresAt?: number;
  turnStatus: TurnConfigurationStatus;
  diagnostics: TurnDiagnosticsReport;
  fetchedAt: number;
}

export function generateEphemeralTurnCredentials(params: {
  sharedSecret: string;
  userTag?: string;
  ttlSeconds?: number;
  nowMs?: number;
}): {
  username: string;
  credential: string;
  ttlSeconds: number;
  expiresAt: number;
} {
  return generateCoreEphemeralTurnCredentials(params);
}

export async function probeTurnEndpoint(
  rawUrl: string,
  timeoutMs = 2200,
): Promise<TurnProbeResult> {
  return (await probeCoreTurnEndpoint(rawUrl, timeoutMs)) as TurnProbeResult;
}

export function createTurnService(deps?: {
  probeFn?: (url: string, timeoutMs?: number) => Promise<TurnProbeResult>;
  fetchFn?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}): {
  resolveIceServers: (options?: {
    forceRefresh?: boolean;
    verifyReachability?: boolean;
  }) => Promise<IceServerResponsePayload>;
  clearCache: () => void;
} {
  return createCoreTurnService(deps) as {
    resolveIceServers: (options?: {
      forceRefresh?: boolean;
      verifyReachability?: boolean;
    }) => Promise<IceServerResponsePayload>;
    clearCache: () => void;
  };
}
