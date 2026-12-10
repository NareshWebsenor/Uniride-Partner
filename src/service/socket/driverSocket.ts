import {
  DRIVER_API_URL,
  DRIVER_WORKSPACE,
  ENDPOINTS,
} from '@/service/config';
import type { DriverSocketMessage } from '@/interface/trip.type';
import { logger } from '@/utils/logger';

const BACKOFF_MS = [1000, 2000, 5000, 10_000, 20_000, 30_000];
const PING_INTERVAL_MS = 25_000;
const SESSION_ENDED_CLOSE_CODE = 4001;

type SocketOptions = {
  token: string;
  onSignal: (message: DriverSocketMessage) => void;
  onSessionEnded: () => void;
};

type SocketInit = { headers?: Record<string, string> };
type WebSocketFactory = new (
  url: string,
  protocols?: string | string[],
  options?: SocketInit,
) => WebSocket;

export function buildDriverSocketUrl(): string | null {
  if (!DRIVER_API_URL) return null;
  const wsBase = DRIVER_API_URL.replace(/^https:\/\//i, 'wss://').replace(
    /^http:\/\//i,
    'ws://',
  );
  if (!/^wss?:\/\//i.test(wsBase)) return null;
  return `${wsBase}${ENDPOINTS?.DRIVER_SOCKET_PATH ?? '/driver-socket'}`;
}

function parseSocketMessage(raw: unknown): DriverSocketMessage | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      typeof (parsed as Record<string, unknown>).type === 'string'
    ) {
      return parsed as DriverSocketMessage;
    }
    return null;
  } catch {
    return null;
  }
}

class DriverSocketClient {
  private socket: WebSocket | null = null;
  private options: SocketOptions | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffIndex = 0;
  private intentionallyClosed = false;

  connect(options: SocketOptions): void {
    if (!options.token.trim()) return;
    if (
      this.socket &&
      this.options?.token === options.token &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      this.options = options;
      return;
    }
    this.disconnect();
    this.options = options;
    this.intentionallyClosed = false;
    this.backoffIndex = 0;
    this.openSocket();
  }

  reconnectIfNeeded(): void {
    if (!this.options || this.intentionallyClosed) return;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.clearReconnectTimer();
    this.backoffIndex = 0;
    this.openSocket();
  }

  disconnect(): void {
    this.intentionallyClosed = true;
    this.options = null;
    this.clearTimers();
    const current = this.socket;
    this.socket = null;
    if (current) {
      try {
        current.close();
      } catch {
        // Ignore close errors on already-disposed sockets.
      }
    }
  }

  private clearPingTimer(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPingTimer();
    this.clearReconnectTimer();
  }

  private openSocket(): void {
    const activeOptions = this.options;
    if (!activeOptions || this.intentionallyClosed) return;
    const url = buildDriverSocketUrl();
    const SocketCtor = (globalThis as { WebSocket?: WebSocketFactory }).WebSocket;
    if (!url || !SocketCtor) return;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${activeOptions.token}`,
      ...(DRIVER_WORKSPACE ? { 'X-Uniride-Workspace': DRIVER_WORKSPACE } : {}),
    };
    const ws = new SocketCtor(url, undefined, { headers });
    this.socket = ws;

    ws.onopen = () => {
      if (this.socket !== ws || this.intentionallyClosed) return;
      this.backoffIndex = 0;
      this.clearPingTimer();
      this.pingTimer = setInterval(() => {
        if (this.socket === ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }));
          } catch {
            // Reconnect handles dropped sockets.
          }
        }
      }, PING_INTERVAL_MS);
      logger.debug('driver_socket.opened', { scope: 'socket' });
      activeOptions.onSignal({ type: 'connected' });
    };

    ws.onmessage = (event) => {
      if (this.socket !== ws || this.intentionallyClosed) return;
      const message = parseSocketMessage(event?.data);
      if (!message || message.type === 'pong') return;
      if (message.type === 'session.ended') {
        logger.info('driver_socket.session_ended', { scope: 'socket' });
        const onSessionEnded = activeOptions.onSessionEnded;
        this.disconnect();
        onSessionEnded();
        return;
      }
      logger.debug('driver_socket.signal', {
        scope: 'socket',
        code: message.type,
      });
      activeOptions.onSignal(message);
    };

    ws.onerror = () => {
      if (this.socket !== ws || this.intentionallyClosed) return;
      logger.warn('driver_socket.error', { scope: 'socket' });
    };

    ws.onclose = (event) => {
      if (this.socket === ws) {
        this.socket = null;
      }
      this.clearPingTimer();
      if (this.intentionallyClosed) return;
      if (event?.code === SESSION_ENDED_CLOSE_CODE) {
        logger.info('driver_socket.unauthorized_close', {
          scope: 'socket',
          status: SESSION_ENDED_CLOSE_CODE,
        });
        const onSessionEnded = activeOptions.onSessionEnded;
        this.disconnect();
        onSessionEnded();
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.intentionallyClosed || !this.options || this.reconnectTimer) return;
    const delay =
      BACKOFF_MS[Math.min(this.backoffIndex, BACKOFF_MS.length - 1)];
    this.backoffIndex = Math.min(this.backoffIndex + 1, BACKOFF_MS.length - 1);
    logger.debug('driver_socket.reconnect_scheduled', {
      scope: 'socket',
      durationMs: delay,
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }
}

export const driverSocket = new DriverSocketClient();
