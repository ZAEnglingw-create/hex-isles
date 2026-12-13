// Messages between the browser and the Hex Isles game server (WebSocket, JSON).
// Shared by the client (src/ui) and the server (server/).
import type { Action, AILevel, BotSkills, ResourceCounts } from '../engine/types';
import type { DesertMode, HarborMode, NumberMode } from '../scenarios/generator';

export const PROTOCOL_VERSION = 1;

export type Cards = Partial<ResourceCounts>;

export interface SeatSpec {
  kind: 'human' | 'bot';
  name?: string;
  avatar?: string;
  color?: string;
  level?: AILevel;
  skills?: BotSkills;
}

export interface RoomSettingsSpec {
  scenarioId: string;
  mode?: NumberMode;
  harbors?: HarborMode;
  desert?: DesertMode;
  vpTarget?: number | null;
  extended?: boolean;
  botDelayMs?: number;
}

/** Client -> server. `rid` (request id) is echoed in the reply. */
export type ClientMessage = { rid?: number } & (
  | { t: 'hello'; token?: string; name: string; avatar?: string; password?: string; protocol: number }
  | { t: 'createRoom'; settings: RoomSettingsSpec; seats: SeatSpec[] }
  | { t: 'joinRoom'; code: string }
  | { t: 'watchRoom'; code: string }
  | { t: 'leaveRoom'; code: string }
  | { t: 'myRooms' }
  | { t: 'setSeats'; code: string; seats: SeatSpec[] }
  | { t: 'setSettings'; code: string; settings: Partial<RoomSettingsSpec> }
  | { t: 'start'; code: string }
  | { t: 'act'; code: string; action: Action }
  | { t: 'undo'; code: string }
  | { t: 'offer'; code: string; give: Cards; get: Cards; to: number[] }
  | { t: 'answer'; code: string; offerId: number; answer: 'accept' | 'decline' }
  | { t: 'counter'; code: string; offerId: number; give: Cards; get: Cards }
  | { t: 'takeCounter'; code: string; offerId: number; from: number }
  | { t: 'cancelOffer'; code: string; offerId: number }
  | { t: 'autoplay'; code: string; on: boolean }
  | { t: 'replaceWithBot'; code: string; seat: number; level?: AILevel }
  | { t: 'chat'; code: string; text: string }
  | { t: 'ping' }
);

export interface RoomSummary {
  code: string;
  scenario: string;
  status: 'lobby' | 'playing' | 'finished';
  players: { name: string; kind: 'human' | 'bot'; taken: boolean }[];
  yourSeat: number | null;
  yourTurn: boolean;
  updatedAt: number;
}

/** Server -> client. */
export type ServerMessage =
  | { t: 'reply'; rid: number; ok: true; data?: unknown }
  | { t: 'reply'; rid: number; ok: false; error: string }
  | { t: 'welcome'; token: string; name: string; protocol: number; serverVersion: string }
  // the room as you may see it (see server/room.ts RoomView), sent after every change
  | { t: 'room'; view: unknown }
  | { t: 'rooms'; rooms: RoomSummary[] }
  | { t: 'error'; error: string };
