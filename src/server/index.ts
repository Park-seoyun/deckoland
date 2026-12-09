// Cloudflare Worker entry: static assets plus the `/village` WebSocket upgrade,
// which is routed to the Durable Object named after the room code.
import { INVITE_PATTERN } from '../shared/content';
import { roomCode, VillageSpace } from './village';

export { VillageSpace };

interface Env {
  ASSETS: Fetcher;
  VILLAGES: DurableObjectNamespace<VillageSpace>;
}

const isUpgrade = (request: Request) =>
  request.method === 'GET' && request.headers.get('upgrade')?.toLowerCase() === 'websocket';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/village') {
      if (request.headers.has('upgrade')) return new Response('Not found', { status: 404 });
      return env.ASSETS.fetch(request);
    }
    if (!isUpgrade(request)) return new Response('WebSocket only', { status: 426 });
    if (request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 });
    const room = roomCode(url.searchParams.get('room'));
    if (!room || (url.hostname === 'land.decko.party' && !INVITE_PATTERN.test(room)))
      return new Response('Invalid room', { status: 400 });
    return env.VILLAGES.get(env.VILLAGES.idFromName(room)).fetch(request);
  },
} satisfies ExportedHandler<Env>;
