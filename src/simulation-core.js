export const WORLD_REGIONS = Object.freeze([
  { id: 'world_thanh_van', label: 'Thanh Vân Sơn', gridX: 0, gridZ: 0 },
  { id: 'world_van_hai', label: 'Vân Hải Tiên Lâm', gridX: 0, gridZ: 1 },
  { id: 'world_thuong_co', label: 'Thượng Cổ Di Tích', gridX: 1, gridZ: 0 },
  { id: 'world_u_minh', label: 'U Minh Trạch', gridX: 1, gridZ: 1 },
  { id: 'world_long_uyen', label: 'Long Uyên Cấm Địa', gridX: 2, gridZ: 0 },
  { id: 'world_huyen_thiet', label: 'Huyền Thiết Sơn Mạch', gridX: 2, gridZ: 1 }
]);

const REGION_BY_GRID = new Map(WORLD_REGIONS.map(region => [region.gridX + ':' + region.gridZ, region]));
const REGION_TELEPORTS = Object.freeze({
  world_thanh_van: { x: 16, z: 16 },
  world_van_hai: { x: 16, z: 48 },
  world_thuong_co: { x: 48, z: 16 },
  world_u_minh: { x: 48, z: 48 },
  world_long_uyen: { x: 80, z: 16 },
  world_huyen_thiet: { x: 80, z: 48 },
  world_linh_tuyen: { x: 8, z: 24 }
});

export function normalizeDirection(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 1 || Math.abs(z) > 1) {
    throw new TypeError('Invalid movement vector.');
  }
  const length = Math.hypot(x, z);
  if (length < 0.0001) return { x: 0, z: 0 };
  const scale = length > 1 ? 1 / length : 1;
  return { x: x * scale, z: z * scale };
}

export function regionAt(x, z) {
  const gridX = Math.floor(x / 32);
  const gridZ = Math.floor(z / 32);
  return REGION_BY_GRID.get(gridX + ':' + gridZ) || null;
}

export class SimulationWorld {
  constructor({ speed = 5.8, sprintMultiplier = 1.81, maxPlayers = 1000, aoiRadius = 72, bounds = { minX: 0, maxX: 96, minZ: 0, maxZ: 64 } } = {}) {
    this.speed = speed;
    this.sprintMultiplier = sprintMultiplier;
    this.maxPlayers = maxPlayers;
    this.aoiRadius = aoiRadius;
    this.bounds = bounds;
    this.players = new Map();
    this.tickNumber = 0;
    this.lastTickAt = null;
  }

  addPlayer(connectionId, identity, now = Date.now()) {
    if (this.players.size >= this.maxPlayers) throw new Error('Simulation is at capacity.');
    if (this.players.has(connectionId)) throw new Error('Connection already joined.');
    const player = {
      connectionId,
      userId: identity.userId,
      characterId: identity.characterId,
      name: String(identity.name || 'Tu sĩ').slice(0, 18),
      x: Math.min(this.bounds.maxX, Math.max(this.bounds.minX, Number(identity.x) || 16)),
      z: Math.min(this.bounds.maxZ, Math.max(this.bounds.minZ, Number(identity.z) || 16)),
      directionX: 0,
      directionZ: 0,
      rotationY: Number.isFinite(identity.rotationY) ? identity.rotationY : 0,
      lastCombatEmoteAt: null,
      sequence: 0,
      lastInputAt: now,
      joinedAt: now,
      lastTeleportAt: null,
      sprint: false
    };
    this.players.set(connectionId, player);
    return player;
  }

  removePlayer(connectionId) {
    return this.players.delete(connectionId);
  }

  applyMove(connectionId, input, now = Date.now()) {
    const player = this.players.get(connectionId);
    if (!player) return { ok: false, reason: 'not_joined' };
    if (!input || !Number.isSafeInteger(input.sequence) || input.sequence <= player.sequence ||
        input.sequence - player.sequence > 64) return { ok: false, reason: 'sequence' };
    let direction;
    try { direction = normalizeDirection(input.x, input.z); }
    catch { return { ok: false, reason: 'vector' }; }
    if (input.sprint !== undefined && typeof input.sprint !== 'boolean') return { ok: false, reason: 'sprint' };
    player.sprint = input.sprint === true;
    player.sequence = input.sequence;
    player.directionX = direction.x;
    player.directionZ = direction.z;
    if (Math.hypot(direction.x, direction.z) > 0.0001) player.rotationY = Math.atan2(-direction.x, -direction.z);
    player.lastInputAt = now;
    return { ok: true, sequence: player.sequence };
  }

  publishCombatEmote(connectionId, action, now = Date.now()) {
    const player = this.players.get(connectionId);
    if (!player) return { ok: false, reason: 'not_joined' };
    if (!['attack', 'skill', 'dodge', 'parry'].includes(action)) return { ok: false, reason: 'action' };
    if (player.lastCombatEmoteAt !== null && now - player.lastCombatEmoteAt < 180) {
      return { ok: false, reason: 'cooldown' };
    }
    player.lastCombatEmoteAt = now;
    // Cosmetic replication only: no damage, HP, XP, loot or combat state is accepted here.
    return { ok: true, characterId: player.characterId, action };
  }

  teleport(connectionId, regionId, now = Date.now()) {
    const player = this.players.get(connectionId);
    const destination = REGION_TELEPORTS[regionId];
    if (!player) return { ok: false, reason: 'not_joined' };
    if (!destination) return { ok: false, reason: 'region' };
    if (player.lastTeleportAt !== null && now - player.lastTeleportAt < 6000) return { ok: false, reason: 'cooldown' };
    player.x = destination.x;
    player.z = destination.z;
    player.directionX = 0;
    player.directionZ = 0;
    player.sprint = false;
    player.lastInputAt = now;
    player.lastTeleportAt = now;
    return { ok: true, regionId };
  }

  tick(now = Date.now()) {
    const elapsed = this.lastTickAt === null ? 50 : Math.min(100, Math.max(0, now - this.lastTickAt));
    this.lastTickAt = now;
    const seconds = elapsed / 1000;
    this.tickNumber += 1;
    for (const player of this.players.values()) {
      if (now - player.lastInputAt > 500) {
        player.directionX = 0;
        player.directionZ = 0;
      }
      player.x = Math.min(this.bounds.maxX, Math.max(this.bounds.minX,
        player.x + player.directionX * this.speed * (player.sprint ? this.sprintMultiplier : 1) * seconds));
      player.z = Math.min(this.bounds.maxZ, Math.max(this.bounds.minZ,
        player.z + player.directionZ * this.speed * (player.sprint ? this.sprintMultiplier : 1) * seconds));
    }
    return this.tickNumber;
  }

  snapshotFor(connectionId) {
    const self = this.players.get(connectionId);
    if (!self) return null;
    const radiusSquared = this.aoiRadius * this.aoiRadius;
    const players = [];
    for (const other of this.players.values()) {
      const dx = other.x - self.x;
      const dz = other.z - self.z;
      if (other.connectionId !== connectionId && dx * dx + dz * dz > radiusSquared) continue;
      const region = regionAt(other.x, other.z);
      players.push({
        characterId: other.characterId,
        name: other.name,
        x: Number(other.x.toFixed(3)),
        z: Number(other.z.toFixed(3)),
        regionId: region?.id || 'frontier',
        rotationY: Number(other.rotationY.toFixed(4)),
        animationState: Math.hypot(other.directionX, other.directionZ) > 0.05 ? (other.sprint ? 'run' : 'walk') : 'idle',
        sprint: other.sprint,
        self: other.connectionId === connectionId
      });
    }
    return { tick: this.tickNumber, players };
  }

  get size() {
    return this.players.size;
  }
}
