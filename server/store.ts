// Keeps every room in memory and on disk (one JSON file per room in DATA_DIR), so games survive
// a restart or a new deploy. Writes are debounced and atomic (write to a temp file, then rename).
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';
import { Room, type RoomData } from './room';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

export class RoomStore {
  rooms = new Map<string, Room>();
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(private dir: string | null, private saveDelayMs = 300) {
    if (dir) mkdirSync(dir, { recursive: true });
  }

  /** Load all saved rooms (returns how many). Broken files are skipped and reported. */
  load(onRoom: (room: Room) => void): { loaded: number; failed: string[] } {
    const failed: string[] = [];
    if (!this.dir) return { loaded: 0, failed };
    for (const f of readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const data = JSON.parse(readFileSync(join(this.dir, f), 'utf8')) as RoomData;
        const room = Room.fromJSON(data);
        this.rooms.set(room.data.code, room);
        onRoom(room);
      } catch (e) {
        failed.push(`${f}: ${(e as Error).message}`);
      }
    }
    return { loaded: this.rooms.size, failed };
  }

  newCode(): string {
    for (;;) {
      let c = 'HX-';
      for (let i = 0; i < 4; i++) c += CODE_CHARS[randomInt(CODE_CHARS.length)];
      if (!this.rooms.has(c)) return c;
    }
  }

  add(room: Room) {
    this.rooms.set(room.data.code, room);
    this.saveSoon(room);
  }

  get(code: string): Room | undefined {
    return this.rooms.get(String(code ?? '').trim().toUpperCase());
  }

  saveSoon(room: Room) {
    if (!this.dir) return;
    const code = room.data.code;
    if (this.timers.has(code)) return;
    this.timers.set(
      code,
      setTimeout(() => {
        this.timers.delete(code);
        this.saveNow(room);
      }, this.saveDelayMs),
    );
  }

  saveNow(room: Room) {
    if (!this.dir) return;
    const file = join(this.dir, `${room.data.code}.json`);
    writeFileSync(`${file}.tmp`, JSON.stringify(room.toJSON()));
    renameSync(`${file}.tmp`, file);
  }

  /** Write everything that is waiting (on shutdown). */
  flush() {
    for (const [code, t] of this.timers) {
      clearTimeout(t);
      const room = this.rooms.get(code);
      if (room) this.saveNow(room);
    }
    this.timers.clear();
  }

  remove(code: string) {
    this.rooms.delete(code);
    if (this.dir) rmSync(join(this.dir, `${code}.json`), { force: true });
  }
}
