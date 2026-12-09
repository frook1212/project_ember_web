// Project Ember — Isometric 2.5D Pixel-Art Diorama Engine (Web + Mobile)
import {
  BIOMES,
  CARDS,
  CLASSES,
  CLASS_ORDER,
  DUOS,
  ENEMIES,
  KEYWORDS,
  MAX_RANK,
  META_UPGRADES,
  RANK_MULTS,
  SETS,
  heatInfo,
} from "./data.js";
import { audio } from "./audio.js";
import {
  getBrazierSprite,
  getEnemySprite,
  getHeroSprite,
  getLampSprite,
  getObeliskSprite,
  getTileSprite,
} from "./sprites.js";

const STORAGE_KEY = "project_ember_web_v1";
const GRID = 12; // 12x12 isometric diamond diorama slab
const TILE_W = 64;
const TILE_H = 32;

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Persistent Profile (Ash, Meta Tree, 3 Save Slots)
function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        ash: typeof p.ash === "number" ? p.ash : 250,
        meta: { vitality: 0, might: 0, greed: 0, reroll: 0, ...(p.meta || {}) },
        slots: p.slots || { 1: null, 2: null, 3: null },
      };
    }
  } catch {}
  return { ash: 250, meta: { vitality: 0, might: 0, greed: 0, reroll: 0 }, slots: { 1: null, 2: null, 3: null } };
}
function saveProfile() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {}
}

let profile = loadProfile();
let selectedSlot = 1;
let selectedClass = "oath_knight";
let selectedHeat = 0;

// Game State
let state = null;
let paused = true;
let screenShake = 0;
let hitStop = 0;
let camScale = 1;
let originX = 0;
let originY = 0;

// Input state (Hybrid Mobile Touch + PC Keyboard/Mouse)
const keys = new Set();
const joy = { active: false, id: null, dx: 0, dy: 0 };
let mouseWorld = null;
let holdAtkTimer = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = window.innerWidth;
  const h = window.innerHeight;
  const slabPxW = GRID * TILE_W + 48;
  const slabPxH = GRID * TILE_H + 130;
  camScale = Math.max(0.7, Math.min(w / slabPxW, h / slabPxH, 1.55));
  originX = w * 0.5;
  originY = h * 0.5 - (GRID * TILE_H * camScale) * 0.5 + 8;
}
window.addEventListener("resize", resize);
resize();

// Isometric Projection Helpers
function worldToScreen(wx, wy, wz = 0) {
  const sx = originX + (wx - wy) * (TILE_W * 0.5) * camScale;
  const sy = originY + (wx + wy) * (TILE_H * 0.5) * camScale - wz * camScale;
  return { x: sx, y: sy };
}

function screenToWorld(sx, sy) {
  const rx = (sx - originX) / (TILE_W * 0.5 * camScale);
  const ry = (sy - originY) / (TILE_H * 0.5 * camScale);
  return { x: (rx + ry) * 0.5, y: (ry - rx) * 0.5 };
}

// Tile variation map (deterministic per act/zone)
let tileSeeds = [];
function buildTileSeeds(seed) {
  tileSeeds = [];
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      tileSeeds.push({ crack: rnd() < 0.24, moss: rnd() < 0.16, tint: (rnd() - 0.5) * 14 });
    }
  }
}

// Augment / Set / Duo Engine
function cardRank(id) {
  return (state && state.cards[id]) || 0;
}
function cardMult(id) {
  const r = cardRank(id);
  return r > 0 ? RANK_MULTS[Math.min(MAX_RANK, r) - 1] : 0;
}
function computeSynergies() {
  const sets = {};
  for (const id of Object.keys(state.cards)) {
    const def = CARDS.find((c) => c.id === id);
    if (def) sets[def.set] = (sets[def.set] || 0) + 1;
  }
  const duos = {};
  for (const d of DUOS) {
    if ((sets[d.a] || 0) >= 2 && (sets[d.b] || 0) >= 2) duos[d.id] = true;
  }
  state.sets = sets;
  state.duos = duos;
}

function recalcPlayerStats() {
  const p = state.player;
  const cls = CLASSES[p.classId];
  computeSynergies();
  let maxHp = cls.hp + profile.meta.vitality * 10;
  if (cardRank("iron_will")) maxHp *= 1 + 0.15 * cardMult("iron_will");
  const ratio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  p.maxHp = Math.round(maxHp);
  p.hp = Math.min(p.maxHp, Math.max(1, Math.round(p.maxHp * ratio)));
  p.maxFlasks = 3 + cardRank("deep_flask");
}

function createRun(classId, heat, savedSlotData = null) {
  const cls = CLASSES[classId] || CLASSES.oath_knight;
  state = {
    act: savedSlotData ? savedSlotData.act : 1,
    zone: savedSlotData ? savedSlotData.zone : 1,
    heat: savedSlotData ? savedSlotData.heat : heat,
    kills: savedSlotData ? savedSlotData.kills : 0,
    totalDmg: 0,
    dpsWindow: [],
    gold: savedSlotData ? savedSlotData.gold : Math.round(25 * (1 + profile.meta.greed * 0.15)),
    level: savedSlotData ? savedSlotData.level : 1,
    xp: savedSlotData ? savedSlotData.xp : 0,
    xpNext: savedSlotData ? savedSlotData.xpNext : 55,
    rerolls: 1 + profile.meta.reroll,
    cards: savedSlotData ? { ...savedSlotData.cards } : {},
    sets: {},
    duos: {},
    zoneCleared: false,
    portalOpen: false,
    time: 0,
    player: {
      classId,
      x: GRID * 0.5,
      y: GRID * 0.65,
      vx: 0,
      vy: 0,
      facing: 1,
      aimX: 1,
      aimY: 0,
      hp: cls.hp + profile.meta.vitality * 10,
      maxHp: cls.hp + profile.meta.vitality * 10,
      stamina: cls.stamina,
      maxStamina: cls.stamina,
      res: cls.id === "pyromancer" || cls.id === "cryomancer" ? 100 : 0,
      resMax: cls.resourceMax,
      flasks: 3,
      maxFlasks: 3,
      atkCd: 0,
      heavyCd: 0,
      rollCd: 0,
      parryCd: 0,
      qCd: 0,
      rCd: 0,
      iFrame: 0,
      rollTime: 0,
      rollDx: 0,
      rollDy: 0,
      parryWin: 0,
      swingTime: 0,
      hitFlash: 0,
      walkAnim: 0,
      vowUntil: 0,
      duelUntil: 0,
      cosmicUntil: 0,
      ghostReady: false,
      shadowNextReady: false,
      lastRollAt: -10,
      rollCount: 0,
      hitCount: 0,
      secondChanceUsed: false,
      bloodNovaCd: 0,
      notes: [],
      lastNoteAt: 0,
      balladUntil: 0,
      balladTick: 0,
      concertUntil: 0,
      concertTick: 0,
    },
    enemies: [],
    projectiles: [],
    particles: [],
    texts: [],
    slashes: [],
    zones: [],
    rings: [],
    beams: [],
    bolts: [],
    flares: [],
    ambientEmbers: Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      sp: 0.02 + Math.random() * 0.04,
      sz: 1.5 + Math.random() * 2,
      ph: Math.random() * 6.28,
    })),
  };
  recalcPlayerStats();
  state.player.hp = state.player.maxHp;
  state.player.flasks = state.player.maxFlasks;
  spawnZone();
  paused = false;
  hideAllModals();
}

function saveCurrentRun() {
  if (!state) return;
  profile.slots[selectedSlot] = {
    classId: state.player.classId,
    act: state.act,
    zone: state.zone,
    heat: state.heat,
    level: state.level,
    xp: state.xp,
    xpNext: state.xpNext,
    gold: state.gold,
    kills: state.kills,
    cards: { ...state.cards },
    cardCount: Object.keys(state.cards).length,
  };
  saveProfile();
  spawnText(state.player.x, state.player.y, "บันทึกเซฟ #" + selectedSlot + " แล้ว!", "#ffe074", 14);
  audio.uiClick();
}

function spawnZone() {
  const biome = BIOMES[(state.act - 1) % BIOMES.length];
  const h = heatInfo(state.heat);
  state.enemies = [];
  state.projectiles = [];
  state.zones = [];
  state.zoneCleared = false;
  state.portalOpen = false;
  state.player.secondChanceUsed = false;
  state.player.x = GRID * 0.5;
  state.player.y = GRID * 0.72;
  buildTileSeeds(state.act * 31 + state.zone * 7);

  const isBoss = state.zone % 4 === 0;
  const depthScale = (1 + (state.act - 1) * 0.45 + (state.zone - 1) * 0.14) * h.hpMult;
  const dmgScale = (1 + (state.act - 1) * 0.25 + (state.zone - 1) * 0.08) * h.dmgMult;

  const addEnemy = (kind, x, y, elite = false) => {
    const def = ENEMIES[kind];
    const mult = elite ? 1.7 : 1;
    state.enemies.push({
      id: Math.random().toString(36).slice(2),
      kind,
      name: kind === "boss" ? biome.bossName : (elite ? "★ " : "") + def.name,
      x,
      y,
      hp: Math.round(def.hp * depthScale * mult),
      maxHp: Math.round(def.hp * depthScale * mult),
      dmg: Math.round(def.dmg * dmgScale * (elite ? 1.25 : 1)),
      speed: def.speed * (elite ? 1.12 : 1),
      range: def.range,
      radius: def.radius,
      windup: def.windup,
      cd: def.cd,
      gold: Math.round(def.gold * (elite ? 2 : 1)),
      xp: Math.round(def.xp * (elite ? 2 : 1)),
      ranged: !!def.ranged,
      frontalGuard: !!def.frontalGuard,
      boss: !!def.boss,
      elite,
      facing: -1,
      state: "chase",
      timer: 0.4 + Math.random() * 0.6,
      hitFlash: 0,
      walkAnim: Math.random() * 6,
      burn: 0,
      burnDps: 0,
      chill: 0,
      frozen: 0,
      bleed: 0,
      shock: 0,
      stagger: 0,
      bossSpecialCd: 4.5,
      telegraph: null,
    });
  };

  if (isBoss) {
    addEnemy("boss", GRID * 0.5, GRID * 0.24, false);
    addEnemy("grunt", GRID * 0.28, GRID * 0.34, false);
    addEnemy("acolyte", GRID * 0.74, GRID * 0.34, false);
    spawnText(GRID * 0.5, GRID * 0.3, "BOSS: " + biome.bossName, "#ff6854", 17);
  } else {
    const count = Math.min(11, 4 + state.zone + state.act);
    const pool = ["grunt", "hound", "shield", "acolyte", "brute"];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rad = 2.6 + (i % 3) * 1.15;
      const ex = Math.max(1.2, Math.min(GRID - 1.2, GRID * 0.5 + Math.cos(ang) * rad));
      const ey = Math.max(1.2, Math.min(GRID * 0.55, GRID * 0.32 + Math.sin(ang) * (rad * 0.55)));
      const kind = pool[Math.floor(Math.random() * Math.min(pool.length, 2 + state.zone))];
      const elite = i === 0 && state.zone >= 2;
      addEnemy(kind, ex, ey, elite);
    }
    spawnText(GRID * 0.5, GRID * 0.5, `${biome.name} · ด่าน ${state.act}-${state.zone}`, "#f2c660", 15);
  }
}

function spawnParticles(x, y, color, count = 8, speed = 2.6, z = 14) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.4 + Math.random() * 0.8);
    state.particles.push({
      x,
      y,
      z: z + Math.random() * 8,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz: 24 + Math.random() * 35,
      color,
      size: 2 + Math.random() * 2.5,
      life: 0.28 + Math.random() * 0.32,
      maxLife: 0.6,
    });
  }
}

function spawnText(x, y, text, color = "#ffffff", size = 13) {
  state.texts.push({ x, y, z: 26, text, color, size, life: 0.85, maxLife: 0.85 });
}

function spawnSlash(x, y, angle, radius, color) {
  state.slashes.push({ x, y, angle, radius, color, life: 0.2, maxLife: 0.2 });
}

function nearestEnemy(x, y, maxDist = 99, exclude = null) {
  let best = null;
  let bestD = maxDist;
  for (const e of state.enemies) {
    if (e.hp <= 0 || e === exclude) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// Core LoL-Style On-Hit Damage Pipeline (noOnHit = true prevents infinite proc loops!)
function dealHit(e, rawDmg, opts = {}) {
  if (!e || e.hp <= 0) return false;
  const p = state.player;
  const isOnHit = !opts.noOnHit;
  let dmg = rawDmg * (1 + profile.meta.might * 0.06);
  let isCrit = !!opts.crit;

  if (p.vowUntil > state.time) dmg *= 1.35;
  if (p.duelUntil > state.time) dmg *= 1.4;
  if (p.cosmicUntil > state.time) dmg *= 1.25;
  if (p.classId === "blade_dancer") dmg *= 1 + p.res * 0.04;
  if (cardRank("glass_cannon")) dmg *= 1 + 0.75 * cardMult("glass_cannon");
  if (cardRank("first_blood") && e.hp >= e.maxHp * 0.98) dmg *= 1 + 0.2 * cardMult("first_blood");
  if (cardRank("hunters_mark") && (e.elite || e.boss)) dmg *= 1 + 0.22 * cardMult("hunters_mark");
  if (cardRank("elemental_surge") && (e.burn > 0 || e.chill > 0 || e.frozen > 0 || e.bleed > 0)) {
    dmg *= 1 + 0.2 * cardMult("elemental_surge");
  }
  if (cardRank("berserker_soul")) {
    const missingTens = Math.floor((1 - p.hp / p.maxHp) * 10);
    if (missingTens > 0) dmg *= 1 + 0.04 * missingTens * cardMult("berserker_soul");
  }
  if ((state.sets.blood || 0) >= 4 && p.hp / p.maxHp < 0.35) dmg *= 1.4;
  if (opts.isUlt && cardRank("ascension")) dmg *= 1 + 0.35 * cardMult("ascension");

  const status = { ...(opts.status || {}) };

  if (isOnHit) {
    p.hitCount++;
    if (p.ghostReady && cardRank("ghost_step")) {
      p.ghostReady = false;
      dmg *= 2;
      isCrit = true;
      spawnText(e.x, e.y, "GHOST x2!", "#74e8d6", 14);
    }
    if (p.shadowNextReady && (state.sets.shadow || 0) >= 4) {
      p.shadowNextReady = false;
      dmg *= 1.6;
    }
    if (cardRank("battle_rhythm") && p.hitCount % 4 === 0) {
      dmg *= 1 + 0.25 * cardMult("battle_rhythm");
      status.shock = 4;
      isCrit = true;
    }
    if (cardRank("bleeding_edge") && Math.random() < Math.min(0.75, 0.25 * cardMult("bleeding_edge"))) {
      status.bleed = (status.bleed || 0) + 25;
    }
    if (cardRank("ember_touch") && Math.random() < Math.min(0.75, 0.35 * cardMult("ember_touch"))) {
      status.burn = Math.max(status.burn || 0, 8 * cardMult("ember_touch"));
    }
    if (cardRank("frost_touch") && Math.random() < Math.min(0.75, 0.35 * cardMult("frost_touch"))) {
      status.chill = (status.chill || 0) + 2;
    }
  }

  // Elemental Reactions!
  const hasBurn = e.burn > 0;
  const hasCold = e.chill >= 2 || e.frozen > 0;
  const hasShock = e.shock > 0;
  const hitBurn = (status.burn || 0) > 0;
  const hitCold = (status.chill || 0) > 0 || (status.freeze || 0) > 0;
  const hitShock = (status.shock || 0) > 0;

  if ((hasBurn && hitShock) || (hasShock && hitBurn)) {
    e.shock = 0;
    dmg += 30;
    audio.reaction();
    spawnRing(e.x, e.y, 2.5, "#ff9933", 0.36);
    spawnBeam(e.x, e.y, "#ffbb55", 18, 0.32);
    spawnText(e.x, e.y, "OVERLOAD!", "#ffaa42", 15);
    spawnParticles(e.x, e.y, "#ff8833", 18, 4.2);
    for (const o of state.enemies) {
      if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 2.4) {
        dealHit(o, 26, { noOnHit: true });
      }
    }
  } else if ((hasBurn && hitCold) || (hasCold && hitBurn)) {
    e.chill = 0;
    e.frozen = 0;
    dmg *= 2.0;
    isCrit = true;
    audio.reaction();
    spawnRing(e.x, e.y, 2.0, "#ff7654", 0.32);
    spawnText(e.x, e.y, "MELT x2!", "#ff7654", 15);
    spawnParticles(e.x, e.y, "#ff9966", 16, 3.6);
  } else if ((hasCold && hitShock) || (hasShock && hitCold)) {
    e.shock = 0;
    dmg += 22;
    e.chill = Math.min(6, e.chill + 3);
    audio.reaction();
    spawnRing(e.x, e.y, 2.2, "#8ce2ff", 0.34);
    spawnText(e.x, e.y, "SUPERCONDUCT!", "#8ce2ff", 14);
  } else if (e.frozen > 0 && opts.heavy) {
    e.frozen = 0;
    e.chill = 0;
    dmg *= cardRank("m_permafrost") ? 2.1 : 1.65;
    isCrit = true;
    audio.reaction();
    spawnRing(e.x, e.y, 2.4, "#88e6ff", 0.34);
    spawnText(e.x, e.y, "SHATTER!", "#76d4ff", 16);
    spawnParticles(e.x, e.y, "#a8ecff", 18, 4.4);
  }

  // Apply Statuses
  if (status.burn) {
    e.burn = Math.max(e.burn, 3.2);
    e.burnDps = Math.max(e.burnDps, status.burn);
  }
  if (status.shock) e.shock = Math.max(e.shock, status.shock);
  if (status.freeze) {
    e.frozen = Math.max(e.frozen, status.freeze);
  } else if (status.chill) {
    e.chill = Math.min(6, e.chill + status.chill);
    if (e.chill >= 4.5 && !e.boss) {
      e.frozen = 1.6;
      e.chill = 0;
      spawnText(e.x, e.y, "FROZEN!", "#76d4ff", 13);
    }
  }
  if (status.bleed) {
    e.bleed += status.bleed;
    if (e.bleed >= 60) {
      e.bleed = 0;
      const burst = Math.round(e.maxHp * 0.1 + 18);
      dmg += burst;
      spawnText(e.x, e.y, "BLEED!", "#f55c68", 14);
      spawnParticles(e.x, e.y, "#f55c68", 10, 3.0);
    }
  }

  // Cull the Weak
  if (cardRank("cull_the_weak") && !e.boss && e.hp / e.maxHp <= Math.min(0.24, 0.12 * cardMult("cull_the_weak"))) {
    dmg = e.hp + 99;
    spawnText(e.x, e.y, "CULL!", "#ffd866", 15);
  }

  dmg = Math.max(1, Math.round(dmg));
  e.hp -= dmg;
  e.hitFlash = 0.14;
  state.totalDmg += dmg;
  state.dpsWindow.push({ t: state.time, d: dmg });
  audio.hit(isCrit);
  spawnText(e.x + (Math.random() - 0.5) * 0.35, e.y, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? "#ffe066" : "#ffffff", isCrit ? 18 : 14);
  spawnFlare(e.x, e.y, opts.color || (isCrit ? "#ffe066" : "#ffffff"), isCrit ? 34 : 22, isCrit ? 0.28 : 0.2);
  spawnParticles(e.x, e.y, opts.color || "#ffcf70", isCrit ? 14 : 8, isCrit ? 3.8 : 2.8);
  if (isCrit) {
    spawnRing(e.x, e.y, 1.35, opts.color || "#ffe066", 0.24);
    screenShake = Math.max(screenShake, 4.5);
    hitStop = 0.025;
  }

  // Lifesteal
  let steal = 0;
  if (cardRank("vampiric_edge")) steal += 0.03 * cardMult("vampiric_edge");
  if ((state.sets.blood || 0) >= 2) steal += 0.04;
  if (state.duos.blood_shadow && state.time - p.lastRollAt <= 2.0) steal += 0.12;
  if (p.duelUntil > state.time) steal += 0.08;
  if (steal > 0) p.hp = Math.min(p.maxHp, p.hp + dmg * steal);

  // Post-hit On-Hit Procs (all secondary hits pass noOnHit: true!)
  if (isOnHit) {
    if (cardRank("static_charge") && p.hitCount % 5 === 0) {
      let n = 0;
      const sd = Math.round(24 * cardMult("static_charge"));
      for (const o of state.enemies) {
        if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 3.8 && n < 3) {
          n++;
          spawnBolt(e.x, e.y, o.x, o.y, "#ffe060");
          dealHit(o, sd, { noOnHit: true, status: { shock: 3.5 }, color: "#ffe060" });
        }
      }
      if (n > 0) {
        audio.cast("shock");
        spawnText(e.x, e.y, "STATIC CHAIN!", "#ffe060", 13);
      }
    }
    if ((state.sets.fortune || 0) >= 4 && p.hitCount % 5 === 0) {
      state.gold += 6;
      spawnRing(e.x, e.y, 2.2, "#ffd959", 0.35);
      spawnText(e.x, e.y, "COIN BLAST +6g", "#ffd959", 13);
      for (const o of state.enemies) {
        if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 2.2) {
          dealHit(o, 22, { noOnHit: true, color: "#ffd959" });
        }
      }
    }
    if (cardRank("k_judgement") && p.hitCount % 6 === 0) {
      spawnBeam(e.x, e.y, "#ffe074", 22, 0.45);
      spawnRing(e.x, e.y, 2.5, "#ffe074", 0.45);
      spawnText(e.x, e.y, "JUDGEMENT!", "#ffe074", 16);
      spawnParticles(e.x, e.y, "#ffe074", 20, 4.4, 26);
      screenShake = Math.max(screenShake, 7);
      for (const o of state.enemies) {
        if (o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 2.3) {
          dealHit(o, Math.round(54 * cardMult("k_judgement")), { noOnHit: true, crit: true, color: "#ffe074" });
        }
      }
    }
    if (cardRank("d_whirling_blades") && p.hitCount % 5 === 0) {
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      spawnProjectile(p.x, p.y, Math.cos(ang), Math.sin(ang), 9.5, Math.round(28 * cardMult("d_whirling_blades")), "#f56ecd", { noOnHit: true, pierce: true });
    }
    if (cardRank("d_symphony_bell") && p.hitCount % 6 === 0) {
      spawnBeam(e.x, e.y, "#f2c660", 26, 0.5);
      spawnRing(e.x, e.y, 2.8, "#f2c660", 0.5);
      spawnText(e.x, e.y, "SYMPHONY BELL!", "#f2c660", 16);
      spawnParticles(e.x, e.y, "#ffe074", 20, 4.4, 24);
      screenShake = Math.max(screenShake, 7);
      for (const o of state.enemies) {
        if (o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 2.6) {
          dealHit(o, Math.round(60 * cardMult("d_symphony_bell")), { noOnHit: true, crit: true });
          o.stagger = Math.max(o.stagger, 1.0);
        }
      }
    }
  }

  if (e.hp <= 0) {
    onEnemyKilled(e);
    return true;
  }
  return false;
}

function spawnRing(x, y, maxR, color, dur = 0.38) {
  state.rings.push({ x, y, maxR, color, life: dur, maxLife: dur });
}
function spawnBeam(x, y, color, width = 18, dur = 0.4) {
  state.beams.push({ x, y, color, width, life: dur, maxLife: dur });
}
function spawnBolt(x1, y1, x2, y2, color = "#ffe060", dur = 0.22) {
  state.bolts.push({ x1, y1, x2, y2, color, life: dur, maxLife: dur });
}
function spawnFlare(x, y, color = "#ffe066", size = 24, dur = 0.24) {
  state.flares.push({ x, y, color, size, life: dur, maxLife: dur });
}

function onEnemyKilled(e) {
  const p = state.player;
  state.kills++;
  let gMult = 1 + profile.meta.greed * 0.15;
  if (cardRank("scavenger")) gMult += 0.3 * cardMult("scavenger");
  if ((state.sets.fortune || 0) >= 2) gMult += 0.25;
  const gGain = Math.max(1, Math.round(e.gold * gMult));
  state.gold += gGain;
  if (state.duos.fortune_arcane) {
    p.qCd = Math.max(0, p.qCd - 0.35);
    p.rCd = Math.max(0, p.rCd - 0.35);
  }
  if (cardRank("bloodlust")) {
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.06 * cardMult("bloodlust"));
  }
  spawnRing(e.x, e.y, e.boss ? 3.2 : 1.4, e.boss ? "#ffe074" : "#ff6870", e.boss ? 0.55 : 0.3);
  spawnFlare(e.x, e.y, e.boss ? "#ffe074" : "#ff7078", e.boss ? 56 : 30, 0.32);
  spawnParticles(e.x, e.y, "#e85a68", e.boss ? 38 : 16, 4.4);

  // XP & Level-Up -> 3-Card Draft!
  state.xp += e.xp;
  if (state.xp >= state.xpNext) {
    state.xp -= state.xpNext;
    state.level++;
    state.xpNext = Math.round(state.xpNext * 1.32 + 20);
    audio.levelUp();
    spawnBeam(p.x, p.y, "#ffe074", 36, 0.6);
    spawnRing(p.x, p.y, 3.6, "#ffe074", 0.55);
    spawnText(p.x, p.y, "LEVEL UP! ★", "#ffe074", 19);
    openDraft();
  }

  // Check Zone Clear
  if (state.enemies.every((m) => m.hp <= 0)) {
    state.zoneCleared = true;
    state.portalOpen = true;
    spawnText(GRID * 0.5, 1.4, "★ ประตูมิติเปิดแล้ว! เดินเข้าด้านบน ★", "#82f5b4", 15);
    if (e.boss && !document.getElementById("draftModal").classList.contains("show")) {
      openDraft();
    }
  }
}

function spawnProjectile(x, y, dx, dy, speed, dmg, color, opts = {}) {
  state.projectiles.push({
    x,
    y,
    dx,
    dy,
    speed,
    dmg,
    color,
    friendly: opts.friendly !== false,
    noOnHit: !!opts.noOnHit,
    pierce: !!opts.pierce,
    hitIds: new Set(),
    status: opts.status || null,
    life: opts.life || 1.2,
    radius: opts.radius || 0.36,
    heavy: !!opts.heavy,
    sym: opts.sym || null,
    trail: [{ x, y }],
  });
}

function getAimDir() {
  const p = state.player;
  const near = nearestEnemy(p.x, p.y, 8.0);
  if (near) {
    const d = Math.hypot(near.x - p.x, near.y - p.y) || 1;
    return { dx: (near.x - p.x) / d, dy: (near.y - p.y) / d };
  }
  if (mouseWorld) {
    const d = Math.hypot(mouseWorld.x - p.x, mouseWorld.y - p.y) || 1;
    return { dx: (mouseWorld.x - p.x) / d, dy: (mouseWorld.y - p.y) / d };
  }
  return { dx: p.aimX || 1, dy: p.aimY || 0 };
}

function cdMult(isUlt = false) {
  let m = 1;
  if ((state.sets.arcane || 0) >= 2) m *= 0.88;
  if (isUlt && cardRank("ascension")) m *= 0.65;
  return Math.max(0.35, m);
}

// Player Actions
function doAttack(heavy = false) {
  if (!state || paused) return;
  const p = state.player;
  const cls = CLASSES[p.classId];
  if (heavy ? p.heavyCd > 0 : p.atkCd > 0) return;

  const { dx, dy } = getAimDir();
  p.aimX = dx;
  p.aimY = dy;
  p.facing = dx - dy >= 0 ? 1 : -1;
  p.swingTime = 0.22;

  const atkSpd = 1 + (cardRank("quick_hands") ? 0.14 * cardMult("quick_hands") : 0);
  if (heavy) p.heavyCd = cls.heavyCd / atkSpd;
  else p.atkCd = cls.atkCd / atkSpd;

  if (p.classId === "pyromancer" || p.classId === "cryomancer") {
    const isIce = p.classId === "cryomancer";
    const cost = heavy ? 28 : 12;
    if (p.res < cost) {
      spawnText(p.x, p.y, "มานาไม่พอ! กด Q ชาร์จ", "#70d4ff", 13);
      return;
    }
    p.res -= cost;
    audio.cast(isIce ? "ice" : "fire");
    const col = isIce ? "#70d4ff" : "#ff8642";
    const status = isIce ? { chill: heavy ? 3.5 : 1.8, freeze: heavy && cardRank("m_permafrost") ? 1.8 : 0 } : { burn: heavy ? 12 : 7 };
    if (heavy && !isIce) {
      // Meteor Strike!
      const tgt = nearestEnemy(p.x, p.y, 7.5);
      const tx = tgt ? tgt.x : Math.max(1, Math.min(GRID - 1, p.x + dx * 3.8));
      const ty = tgt ? tgt.y : Math.max(1, Math.min(GRID - 1, p.y + dy * 3.8));
      const drops = cardRank("m_twin_meteor") ? 2 : 1;
      for (let d = 0; d < drops; d++) {
        setTimeout(() => {
          if (!state || paused) return;
          const mx = tx + d * 0.4;
          spawnBeam(mx, ty, "#ff7832", 26, 0.42);
          spawnRing(mx, ty, 2.6, "#ffaa44", 0.4);
          spawnParticles(mx, ty, "#ff7832", 24, 4.8, 22);
          screenShake = Math.max(screenShake, 7.5);
          for (const e of state.enemies) {
            if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= 2.4) {
              dealHit(e, cls.heavyDmg, { heavy: true, noOnHit: d > 0, status, color: col });
            }
          }
        }, d * 180);
      }
    } else {
      spawnProjectile(p.x, p.y, dx, dy, heavy ? 11.5 : 8.8, heavy ? cls.heavyDmg : cls.atkDmg, col, {
        status,
        pierce: heavy && isIce,
        heavy,
        radius: heavy ? 0.52 : 0.36,
      });
    }
    return;
  }

  if (p.classId === "bard_violin") {
    const sym = heavy ? "□" : "△";
    const col = heavy ? "#ffd866" : "#84f2ae";
    audio.note(sym);
    pushBardNote(sym);
    spawnRing(p.x, p.y, heavy ? 1.7 : 1.15, col, 0.25);
    spawnFlare(p.x + dx * 0.4, p.y + dy * 0.4, col, heavy ? 28 : 20, 0.22);
    spawnParticles(p.x + dx * 0.3, p.y + dy * 0.3, col, 7, 2.6);
    spawnProjectile(p.x, p.y, dx, dy, 9.6, heavy ? cls.heavyDmg : cls.atkDmg, col, {
      heavy,
      pierce: heavy,
      radius: 0.45,
      sym: heavy ? "♫" : "♪",
    });
    return;
  }

  // Melee (Oath Knight / Blade Dancer)
  audio.swing(heavy);
  const ang = Math.atan2(dy, dx);
  const range = cls.atkRange * (heavy ? 1.25 : 1);
  let dmg = heavy ? cls.heavyDmg : cls.atkDmg;
  let crit = false;
  if (p.classId === "oath_knight" && heavy && p.res >= p.resMax) {
    p.res = 0;
    dmg *= 2.2;
    crit = true;
    spawnRing(p.x, p.y, range + 0.8, "#ffe074", 0.38);
    spawnBeam(p.x, p.y, "#ffe074", 22, 0.34);
    spawnText(p.x, p.y, "OATH BURST x2.2!", "#ffe074", 16);
  }
  spawnSlash(p.x, p.y, ang, range, cls.color);

  let hitAny = false;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    const dist = Math.hypot(e.x - p.x, e.y - p.y);
    if (dist <= range + e.radius) {
      hitAny = true;
      dealHit(e, dmg, { heavy, crit, color: cls.color });
    }
  }
  if (hitAny) {
    if (p.classId === "oath_knight") p.res = Math.min(p.resMax, p.res + (heavy ? 2 : 1));
    if (p.classId === "blade_dancer") p.res = Math.min(p.resMax, p.res + 1);
  }
}

function pushBardNote(sym) {
  const p = state.player;
  if (state.time - p.lastNoteAt > 4.0 || p.notes.length >= 4) p.notes = [];
  p.lastNoteAt = state.time;
  p.notes.push(sym);
  spawnText(p.x + (Math.random() - 0.5) * 0.3, p.y, sym, sym === "△" ? "#84f2ae" : sym === "□" ? "#ffd866" : "#76d4ff", 14);
  spawnParticles(p.x, p.y, sym === "△" ? "#84f2ae" : sym === "□" ? "#ffd866" : "#76d4ff", 5, 2.0);

  if (p.notes.length < 4) return;
  const code = p.notes.join("");
  p.notes = [];
  const { dx, dy } = getAimDir();
  const encore = cardRank("b_encore") ? cardMult("b_encore") : 0;
  const concertBonus = p.concertUntil > state.time ? 1.35 : 1.0;

  if (code === "△△△□") {
    // CADENCE: +1 Melody + wide piercing golden wave!
    p.res = Math.min(p.resMax, p.res + 1);
    audio.levelUp();
    spawnRing(p.x, p.y, 2.4, "#ffd866", 0.35);
    spawnText(p.x, p.y, "♪ CADENCE! (+1 Melody)", "#ffd866", 16);
    for (let i = -1; i <= 1; i++) {
      const a = Math.atan2(dy, dx) + i * 0.22;
      spawnProjectile(p.x, p.y, Math.cos(a), Math.sin(a), 10.5, Math.round(34 * concertBonus), "#ffd866", { noOnHit: true, pierce: true, heavy: true, radius: 0.5 });
    }
  } else if (code === "△□△□") {
    // STACCATO: +1 Melody + rapid 3-shot homing burst!
    p.res = Math.min(p.resMax, p.res + 1);
    audio.levelUp();
    spawnText(p.x, p.y, "♪ STACCATO! (+1 Melody)", "#84f2ae", 16);
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        if (!state || paused) return;
        const d = getAimDir();
        audio.note("△");
        spawnProjectile(p.x, p.y, d.dx, d.dy, 12, Math.round(24 * concertBonus), "#84f2ae", { noOnHit: true, radius: 0.38 });
      }, i * 110);
    }
  } else if (code === "○△○△") {
    // BALLAD OF NOTES: Orbiting emerald notes around Bard for 6.5s that auto-shoot enemies!
    p.res = Math.min(p.resMax, p.res + 1);
    p.balladUntil = state.time + 6.5;
    audio.levelUp();
    spawnRing(p.x, p.y, 3.0, "#84f2ae", 0.45);
    spawnText(p.x, p.y, "♫ BALLAD OF NOTES! ♫", "#84f2ae", 17);
    spawnParticles(p.x, p.y, "#84f2ae", 18, 3.8);
  } else if (code === "○□○□") {
    // LULLABY: Cyan-lavender dream zone that sleeps/slows enemies & heals Bard!
    p.res = Math.min(p.resMax, p.res + 1);
    audio.cast("ice");
    state.zones.push({ type: "lullaby", x: p.x, y: p.y, r: 3.2, life: 5.5, maxLife: 5.5, tick: 0 });
    spawnRing(p.x, p.y, 3.4, "#88d4ff", 0.5);
    spawnText(p.x, p.y, "♪ LULLABY (หลับ+ฮีล) ♪", "#a2d8ff", 16);
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.1);
  } else if (code === "□○○□") {
    // REQUIEM (ULTIMATE): Consumes Melody -> drops crimson-gold sound pillars from the sky!
    const mel = Math.max(1, Math.floor(p.res));
    p.res = 0;
    audio.reaction();
    screenShake = 9;
    spawnText(p.x, p.y, `★ REQUIEM (x${mel} MELODY)!! ★`, "#ff6688", 18);
    spawnRing(p.x, p.y, 4.5, "#ff6688", 0.55);
    const drops = Math.min(7, 3 + Math.floor(mel * 0.6));
    const dmgPer = Math.round((42 + mel * 8) * concertBonus);
    for (let i = 0; i < drops; i++) {
      setTimeout(() => {
        if (!state || paused) return;
        const alive = state.enemies.filter((e) => e.hp > 0);
        const tgt = alive.length ? alive[i % alive.length] : null;
        const tx = tgt ? tgt.x : Math.max(1.5, Math.min(GRID - 1.5, p.x + (Math.random() - 0.5) * 4));
        const ty = tgt ? tgt.y : Math.max(1.5, Math.min(GRID - 1.5, p.y + (Math.random() - 0.5) * 4));
        audio.reaction();
        spawnBeam(tx, ty, "#ff6688", 24, 0.45);
        spawnRing(tx, ty, 2.5, "#ffd866", 0.42);
        spawnParticles(tx, ty, "#ff6688", 16, 4.0, 22);
        screenShake = Math.max(screenShake, 6);
        for (const e of state.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= 2.4) {
            dealHit(e, dmgPer, { isUlt: true, noOnHit: true, crit: true, color: "#ff6688" });
          }
        }
      }, i * 160);
    }
  } else if (code === "○○○○") {
    // GRAND CONCERT (ULTIMATE): Golden spotlight concert stage around Bard!
    const mel = Math.max(1, Math.floor(p.res));
    p.res = 0;
    const dur = 5.5 + mel * 0.45;
    p.concertUntil = state.time + dur;
    state.zones.push({ type: "concert", x: p.x, y: p.y, r: 4.0, life: dur, maxLife: dur, tick: 0 });
    audio.levelUp();
    screenShake = 8;
    spawnRing(p.x, p.y, 4.5, "#ffe074", 0.55);
    spawnBeam(p.x, p.y, "#ffe074", 34, 0.55);
    spawnText(p.x, p.y, "★ GRAND CONCERT STAGE!! ★", "#ffe074", 18);
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.22);
  } else {
    // Improvised Chord fallback (still rewards player with a crisp AoE pulse!)
    p.res = Math.min(p.resMax, p.res + 0.5);
    spawnRing(p.x, p.y, 2.6, "#84f2ae", 0.35);
    spawnText(p.x, p.y, "♪ CHORD PULSE ♪", "#84f2ae", 14);
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 2.8) {
        dealHit(e, Math.round(28 * concertBonus), { noOnHit: true, color: "#84f2ae" });
      }
    }
  }

  if (encore > 0) {
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.08 * encore);
    const t = nearestEnemy(p.x, p.y, 5.5);
    if (t) {
      spawnBolt(p.x, p.y, t.x, t.y, "#84f2ae");
      dealHit(t, Math.round(26 * encore), { noOnHit: true, status: { shock: 4 }, color: "#84f2ae" });
    }
  }
}

function doRoll() {
  if (!state || paused) return;
  const p = state.player;
  const cls = CLASSES[p.classId];
  if (p.rollCd > 0 || p.rollTime > 0) return;
  p.rollCount++;
  const free = (state.sets.gale || 0) >= 4 && p.rollCount % 3 === 0;
  if (!free && p.stamina < cls.rollCost) return;
  if (!free) p.stamina -= cls.rollCost;
  else spawnText(p.x, p.y, "FREE ROLL!", "#66e6d9", 13);

  const mvx = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + joy.dx;
  const mvy = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) + joy.dy;
  let wx = mvx + mvy;
  let wy = mvy - mvx;
  const len = Math.hypot(wx, wy);
  if (len > 0.1) {
    wx /= len;
    wy /= len;
  } else {
    wx = p.aimX || 1;
    wy = p.aimY || 0;
  }

  p.rollDx = wx;
  p.rollDy = wy;
  p.rollTime = 0.28;
  p.rollCd = 0.55;
  p.iFrame = 0.3 * ((state.sets.shadow || 0) >= 2 ? 1.25 : 1);
  p.lastRollAt = state.time;
  audio.roll();
  spawnParticles(p.x, p.y, "#9be8ff", 10, 2.4);

  if ((state.sets.shadow || 0) >= 4) {
    p.shadowNextReady = true;
    spawnRing(p.x, p.y, 2.3, "#c878ff", 0.35);
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 2.2) {
        dealHit(e, 26, { noOnHit: true, color: "#c878ff" });
      }
    }
  }
  if (cardRank("whirlwind")) {
    spawnRing(p.x, p.y, 2.4, "#66e6d9", 0.32);
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 2.3) {
        dealHit(e, Math.round(24 * cardMult("whirlwind")), { noOnHit: true, color: "#66e6d9" });
      }
    }
  }
  if (cardRank("tempest") || state.duos.arcane_gale) {
    let n = 0;
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 3.5 && n < 2) {
        n++;
        spawnBolt(p.x, p.y, e.x, e.y, "#ffe060");
        dealHit(e, 26, { noOnHit: true, status: { shock: 4 }, color: "#ffe060" });
      }
    }
  }
  if (state.duos.shadow_gale) {
    const sx = p.x;
    const sy = p.y;
    setTimeout(() => {
      if (!state || paused) return;
      spawnRing(sx, sy, 2.5, "#c878ff", 0.38);
      spawnParticles(sx, sy, "#c878ff", 16, 3.8);
      for (const e of state.enemies) {
        if (e.hp > 0 && Math.hypot(e.x - sx, e.y - sy) <= 2.4) {
          dealHit(e, 34, { noOnHit: true, color: "#c878ff" });
        }
      }
    }, 500);
  }
}

function doParry() {
  if (!state || paused) return;
  const p = state.player;
  if (p.parryCd > 0) return;
  p.parryWin = 0.34;
  p.parryCd = 0.85;
  audio.uiClick();
  spawnRing(p.x, p.y, 1.3, "#ffda78", 0.28);
  spawnText(p.x, p.y, "PARRY READY", "#ffda78", 12);
}

function doSkillQ() {
  if (!state || paused) return;
  const p = state.player;
  const cls = CLASSES[p.classId];
  if (p.qCd > 0) return;
  p.qCd = cls.qCd * cdMult(false);

  if ((state.sets.arcane || 0) >= 4) {
    const t = nearestEnemy(p.x, p.y, 7);
    if (t) {
      audio.cast("shock");
      spawnBolt(p.x, p.y, t.x, t.y, "#76b8ff");
      dealHit(t, 34, { noOnHit: true, status: { shock: 4 }, color: "#76b8ff" });
      spawnText(t.x, t.y, "ARCANE BOLT!", "#76b8ff", 13);
    }
  }

  if (p.classId === "oath_knight") {
    p.vowUntil = state.time + 6.5;
    p.res = Math.min(p.resMax, p.res + 2);
    audio.parry();
    spawnRing(p.x, p.y, 2.8, "#f2c660", 0.42);
    spawnBeam(p.x, p.y, "#f2c660", 16, 0.38);
    spawnText(p.x, p.y, "SACRED VOW +35% DMG!", "#f2c660", 14);
    spawnParticles(p.x, p.y, "#f2c660", 16, 3.4);
  } else if (p.classId === "blade_dancer") {
    const { dx, dy } = getAimDir();
    spawnParticles(p.x, p.y, "#da80ff", 10, 2.5);
    p.x = Math.max(0.8, Math.min(GRID - 0.8, p.x + dx * 2.8));
    p.y = Math.max(0.8, Math.min(GRID - 0.8, p.y + dy * 2.8));
    p.iFrame = 0.35;
    p.res = Math.min(p.resMax, p.res + 2);
    audio.swing(true);
    spawnRing(p.x, p.y, 2.4, "#da80ff", 0.35);
    spawnParticles(p.x, p.y, "#da80ff", 16, 3.8);
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 2.3) {
        dealHit(e, 34, { color: "#da80ff" });
      }
    }
  } else if (p.classId === "pyromancer" || p.classId === "cryomancer") {
    p.res = Math.min(p.resMax, p.res + 45);
    audio.levelUp();
    spawnRing(p.x, p.y, 2.2, "#76d4ff", 0.38);
    spawnBeam(p.x, p.y, "#76d4ff", 14, 0.32);
    spawnText(p.x, p.y, "+45 MANA!", "#76d4ff", 14);
    spawnParticles(p.x, p.y, "#76d4ff", 14, 2.8);
  } else {
    // Bard Step Note ○ (dances forward + adds ○ note!)
    audio.note("○");
    const { dx, dy } = getAimDir();
    p.x = Math.max(0.8, Math.min(GRID - 0.8, p.x + dx * 1.45));
    p.y = Math.max(0.8, Math.min(GRID - 0.8, p.y + dy * 1.45));
    p.iFrame = 0.25;
    spawnRing(p.x, p.y, 1.5, "#76d4ff", 0.26);
    pushBardNote("○");
  }
}

function doSkillR() {
  if (!state || paused) return;
  const p = state.player;
  const cls = CLASSES[p.classId];
  // For Bard, R button acts as crisp Note □ (RMB) so mobile players have dedicated △ / □ / ○ buttons!
  if (p.classId === "bard_violin") {
    doAttack(true);
    return;
  }
  if (p.rCd > 0) return;
  p.rCd = cls.rCd * cdMult(true);
  screenShake = 8;
  audio.reaction();

  if (p.classId === "oath_knight") {
    p.duelUntil = state.time + 9;
    spawnBeam(p.x, p.y, "#ffe074", 32, 0.5);
    spawnRing(p.x, p.y, 4.0, "#ffe074", 0.5);
    spawnText(p.x, p.y, "SACRED DUEL ARENA!", "#ffe074", 17);
    spawnParticles(p.x, p.y, "#ffe074", 26, 4.8);
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 3.8) {
        dealHit(e, 64, { isUlt: true, crit: true, color: "#ffe074" });
      }
    }
  } else if (p.classId === "blade_dancer") {
    p.iFrame = 0.8;
    spawnText(p.x, p.y, "THOUSAND STEP!!", "#f56ecd", 17);
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (!state || paused) return;
        spawnRing(p.x, p.y, 3.6, i % 2 === 0 ? "#f56ecd" : "#da80ff", 0.3);
        spawnParticles(p.x, p.y, "#da80ff", 14, 4.2);
        for (const e of state.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 3.6) {
            dealHit(e, 26, { isUlt: true, noOnHit: i > 0, color: "#f56ecd" });
          }
        }
      }, i * 140);
    }
  } else {
    p.cosmicUntil = state.time + 10;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.2);
    p.res = p.resMax;
    spawnBeam(p.x, p.y, "#a8e6ff", 34, 0.55);
    spawnRing(p.x, p.y, 4.6, "#ff9955", 0.55);
    spawnText(p.x, p.y, "COSMIC TRIAD!", "#a8e6ff", 17);
    spawnParticles(p.x, p.y, "#ff9955", 28, 5.0);
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 4.5) {
        dealHit(e, 70, { isUlt: true, crit: true, status: { burn: 10, chill: 3 }, color: "#a8e6ff" });
      }
    }
  }
}

function doFlask() {
  if (!state || paused) return;
  const p = state.player;
  if (p.flasks <= 0 || p.hp >= p.maxHp) return;
  p.flasks--;
  const heal = p.maxHp * (0.38 + (cardRank("deep_flask") ? 0.15 * cardMult("deep_flask") : 0));
  p.hp = Math.min(p.maxHp, p.hp + heal);
  audio.levelUp();
  spawnText(p.x, p.y, `+${Math.round(heal)} HP`, "#7ae892", 15);
  spawnParticles(p.x, p.y, "#7ae892", 12, 2.8);
}

function damagePlayer(amount, attacker) {
  const p = state.player;
  if (p.iFrame > 0) {
    if (cardRank("ghost_step")) {
      p.ghostReady = true;
      spawnText(p.x, p.y, "PERFECT DODGE!", "#74e8d6", 14);
    }
    return;
  }
  if (p.parryWin > 0) {
    p.parryWin = 0;
    p.iFrame = 0.45;
    audio.parry();
    screenShake = 7;
    hitStop = 0.04;
    spawnRing(p.x, p.y, 2.8, "#ffe074", 0.36);
    spawnBeam(p.x, p.y, "#fff0a8", 20, 0.28);
    spawnText(p.x, p.y, "★ PARRY! ★", "#ffe074", 17);
    spawnParticles(p.x, p.y, "#ffe074", 20, 4.4);
    if (p.classId === "oath_knight") p.res = Math.min(p.resMax, p.res + 2);
    if (p.classId === "blade_dancer") p.res = Math.min(p.resMax, p.res + 2);
    if (attacker && attacker.hp > 0) {
      attacker.stagger = 1.3;
      dealHit(attacker, 36, { noOnHit: true, crit: true, color: "#ffe074" });
    }
    if (cardRank("k_riposte_master")) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12 * cardMult("k_riposte_master"));
    }
    if (state.duos.iron_blood) triggerBloodWave();
    return;
  }

  let dmg = amount;
  if (cardRank("thick_skin")) dmg *= Math.max(0.55, 1 - 0.1 * cardMult("thick_skin"));
  if ((state.sets.iron || 0) >= 2) dmg *= 0.92;
  if (cardRank("glass_cannon")) dmg *= 1.45;
  if (state.duos.iron_fortune) {
    dmg *= 1 - Math.min(0.25, Math.floor(state.gold / 35) * 0.01);
  }
  dmg = Math.max(1, Math.round(dmg));
  p.hp -= dmg;
  p.hitFlash = 0.2;
  audio.hurt();
  screenShake = Math.max(screenShake, 5);
  spawnText(p.x, p.y, `-${dmg}`, "#ff564e", 15);

  if (cardRank("thorns") && attacker && attacker.hp > 0) {
    dealHit(attacker, Math.round(dmg * 0.35 * cardMult("thorns")), { noOnHit: true, color: "#d8dce8" });
  }
  if (state.duos.iron_blood) triggerBloodWave();

  if (p.hp <= 0) {
    if (cardRank("second_chance") && !p.secondChanceUsed) {
      p.secondChanceUsed = true;
      p.hp = 1;
      p.iFrame = 1.6;
      audio.parry();
      spawnText(p.x, p.y, "SECOND CHANCE!", "#ffe074", 18);
      return;
    }
    endRun(false);
  }
}

function triggerBloodWave() {
  const p = state.player;
  spawnParticles(p.x, p.y, "#f55c68", 14, 3.6);
  for (const e of state.enemies) {
    if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 2.4) {
      dealHit(e, 26, { noOnHit: true, status: { bleed: 20 }, color: "#f55c68" });
    }
  }
}

function endRun(won) {
  paused = true;
  const h = heatInfo(state.heat);
  const ashEarned = Math.round((25 + state.kills * 3 + state.act * 45 + (won ? 120 : 0)) * h.ashMult);
  profile.ash += ashEarned;
  profile.slots[selectedSlot] = null;
  saveProfile();
  document.getElementById("sumTitle").textContent = won ? "★ พิชิตปราสาทสำเร็จ! ★" : "เปลวไฟมอดดับลง...";
  document.getElementById("sumBody").innerHTML = `
    ด่านที่ไปถึง: <b>Act ${state.act}-${state.zone}</b><br/>
    ศัตรูที่กำจัด: <b>${state.kills}</b> · เลเวล: <b>${state.level}</b><br/>
    ได้รับเถ้าถ่านถาวร: <b style="color:#f5cc66">+${ashEarned} Ash</b> (รวม ${profile.ash} Ash)
  `;
  document.getElementById("summaryModal").classList.add("show");
}

// Type B 3-Card Draft Modal
function highlightKeywords(text) {
  let out = text;
  const found = [];
  for (const kw of KEYWORDS) {
    if (out.includes(kw.key)) {
      found.push(kw);
      out = out.split(kw.key).join(`<b style="color:${kw.color}">${kw.key}</b>`);
    }
  }
  return { html: out, found };
}

function openDraft() {
  paused = true;
  renderDraftOptions();
  document.getElementById("draftModal").classList.add("show");
}

function renderDraftOptions() {
  const p = state.player;
  const pool = CARDS.filter((c) => (c.who === "all" || c.who === p.classId) && (state.cards[c.id] || 0) < MAX_RANK);
  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
  const wrap = document.getElementById("draftCards");
  wrap.innerHTML = "";
  const allFound = new Map();

  for (const c of shuffled) {
    const curRk = state.cards[c.id] || 0;
    const nextRk = curRk + 1;
    const setDef = SETS[c.set];
    const { html, found } = highlightKeywords(c.desc);
    found.forEach((k) => allFound.set(k.key, k));

    const el = document.createElement("div");
    el.className = `draft-card ${c.tier}`;
    el.innerHTML = `
      <div class="draft-badge">
        <span style="color:${setDef.color}">${setDef.name}</span>
        <span style="color:#ffe074">${curRk > 0 ? `Lv.${curRk} → Lv.${nextRk}` : "ใหม่ Lv.1"}</span>
      </div>
      <div class="draft-title">${c.name}</div>
      <div class="draft-desc">${html}</div>
      <div style="font-size:10.5px;color:#a89b89;">2 ชิ้น: ${setDef.b2}</div>
    `;
    el.onclick = () => {
      audio.uiClick();
      state.cards[c.id] = nextRk;
      recalcPlayerStats();
      document.getElementById("draftModal").classList.remove("show");
      paused = false;
    };
    wrap.appendChild(el);
  }

  const gl = document.getElementById("draftGlossary");
  gl.innerHTML = allFound.size
    ? [...allFound.values()].map((k) => `<span><b style="color:${k.color}">${k.key}</b>: ${k.desc}</span>`).join("")
    : "<span>เลือกซ้ำเพื่ออัปเลเวลการ์ดสูงสุด Lv.5 และสะสมครบ 2/4 ชิ้นเพื่อเปิดเซตโบนัส!</span>";
  document.getElementById("btnReroll").textContent = `รีโรล (${state.rerolls})`;
}

// Main Simulation Tick
function update(dt) {
  if (!state || paused) return;
  if (hitStop > 0) {
    hitStop -= dt;
    return;
  }
  state.time += dt;
  const p = state.player;
  const cls = CLASSES[p.classId];

  if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 24);
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.heavyCd = Math.max(0, p.heavyCd - dt);
  p.rollCd = Math.max(0, p.rollCd - dt);
  p.parryCd = Math.max(0, p.parryCd - dt);
  p.qCd = Math.max(0, p.qCd - dt);
  p.rCd = Math.max(0, p.rCd - dt);
  p.iFrame = Math.max(0, p.iFrame - dt);
  p.parryWin = Math.max(0, p.parryWin - dt);
  p.swingTime = Math.max(0, p.swingTime - dt);
  p.hitFlash = Math.max(0, p.hitFlash - dt);

  // Stamina & Mana passive regen
  const stRegen = 34 * (cardRank("pathfinder") ? 1.25 : 1);
  p.stamina = Math.min(p.maxStamina, p.stamina + stRegen * dt);
  if (p.classId === "pyromancer" || p.classId === "cryomancer") {
    p.res = Math.min(p.resMax, p.res + 6 * dt);
  }

  // Blood 4pc periodic Nova when <35% HP
  if ((state.sets.blood || 0) >= 4 && p.hp / p.maxHp < 0.35) {
    p.bloodNovaCd -= dt;
    if (p.bloodNovaCd <= 0) {
      p.bloodNovaCd = 5.5;
      triggerBloodWave();
      spawnText(p.x, p.y, "BLOOD NOVA!", "#f55c68", 14);
    }
  }

  // Movement
  let spd = cls.speed;
  if (cardRank("pathfinder")) spd *= 1 + 0.12 * cardMult("pathfinder");
  if ((state.sets.gale || 0) >= 2) spd *= 1.1;

  if (p.rollTime > 0) {
    p.rollTime -= dt;
    p.x += p.rollDx * spd * 2.2 * dt;
    p.y += p.rollDy * spd * 2.2 * dt;
  } else {
    const mvx = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + joy.dx;
    const mvy = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) + joy.dy;
    let wx = mvx + mvy;
    let wy = mvy - mvx;
    const len = Math.hypot(wx, wy);
    if (len > 0.08) {
      wx /= len;
      wy /= len;
      p.x += wx * spd * dt;
      p.y += wy * spd * dt;
      p.aimX = wx;
      p.aimY = wy;
      p.facing = mvx >= 0 ? 1 : -1;
      p.walkAnim += dt * 9;
    }
  }
  p.x = Math.max(0.7, Math.min(GRID - 0.7, p.x));
  p.y = Math.max(0.7, Math.min(GRID - 0.7, p.y));

  // Portal check (top center of isometric diamond!)
  if (state.portalOpen && Math.hypot(p.x - GRID * 0.5, p.y - 1.2) < 1.15) {
    state.zone++;
    if (state.zone > 4) {
      state.zone = 1;
      state.act++;
      if (state.act > 4) {
        endRun(true);
        return;
      }
    }
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25);
    p.flasks = p.maxFlasks;
    saveCurrentRun();
    spawnZone();
    return;
  }

  // Update Enemies
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.stagger = Math.max(0, e.stagger - dt);
    e.shock = Math.max(0, e.shock - dt);
    e.chill = Math.max(0, e.chill - dt * 0.35);
    e.bleed = Math.max(0, e.bleed - dt * 3);
    if (e.burn > 0) {
      e.burn -= dt;
      e.hp -= e.burnDps * dt;
      if (Math.random() < dt * 4) spawnParticles(e.x, e.y, "#ff8642", 1, 1.2);
      if (e.hp <= 0) {
        onEnemyKilled(e);
        continue;
      }
    }
    if (e.frozen > 0) {
      e.frozen -= dt;
      continue;
    }
    if (e.stagger > 0) continue;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.facing = dx - dy >= 0 ? 1 : -1;
    const slowMult = e.chill > 0 ? 0.65 : 1;

    if (e.state === "windup") {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = "recover";
        e.timer = e.cd;
        if (e.telegraph && e.telegraph.type === "nova") {
          spawnParticles(e.x, e.y, "#ff564e", 20, 4.4);
          if (dist <= e.telegraph.r) damagePlayer(e.dmg * 1.25, e);
        } else if (e.ranged) {
          spawnProjectile(e.x, e.y, dx / dist, dy / dist, 5.4, e.dmg, "#d874ff", { friendly: false, radius: 0.32 });
        } else if (dist <= e.range + 0.55) {
          damagePlayer(e.dmg, e);
        }
        e.telegraph = null;
      }
    } else if (e.state === "recover") {
      e.timer -= dt;
      if (e.timer <= 0) e.state = "chase";
    } else {
      if (e.boss) {
        e.bossSpecialCd -= dt;
        if (e.bossSpecialCd <= 0 && dist < 4.5) {
          e.bossSpecialCd = 5.5;
          e.state = "windup";
          e.timer = 0.85;
          e.telegraph = { type: "nova", r: 2.9 };
          continue;
        }
      }
      if (dist <= e.range) {
        e.state = "windup";
        e.timer = e.windup;
        e.telegraph = { type: "melee", r: e.range };
      } else {
        e.x += (dx / dist) * e.speed * slowMult * dt;
        e.y += (dy / dist) * e.speed * slowMult * dt;
        // Soft separation so enemies fan out cleanly and every Hi-Bit sprite & VFX stays clearly visible!
        for (const o of state.enemies) {
          if (o === e || o.hp <= 0) continue;
          const sx = e.x - o.x;
          const sy = e.y - o.y;
          const sd = Math.hypot(sx, sy);
          if (sd > 0.001 && sd < 0.82) {
            const push = (0.82 - sd) * 2.8 * dt;
            e.x += (sx / sd) * push;
            e.y += (sy / sd) * push;
          }
        }
        e.x = Math.max(0.7, Math.min(GRID - 0.7, e.x));
        e.y = Math.max(0.7, Math.min(GRID - 0.7, e.y));
        e.walkAnim += dt * 6;
      }
    }
  }

  // Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    pr.x += pr.dx * pr.speed * dt;
    pr.y += pr.dy * pr.speed * dt;
    if (pr.trail) {
      pr.trail.push({ x: pr.x, y: pr.y });
      if (pr.trail.length > 8) pr.trail.shift();
    }
    if (pr.life <= 0 || pr.x < 0 || pr.x > GRID || pr.y < 0 || pr.y > GRID) {
      state.projectiles.splice(i, 1);
      continue;
    }
    if (pr.friendly) {
      let remove = false;
      for (const e of state.enemies) {
        if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius) {
          pr.hitIds.add(e.id);
          dealHit(e, pr.dmg, { noOnHit: pr.noOnHit, status: pr.status, heavy: pr.heavy, color: pr.color });
          if (!pr.pierce) {
            remove = true;
            break;
          }
        }
      }
      if (remove) state.projectiles.splice(i, 1);
    } else if (Math.hypot(p.x - pr.x, p.y - pr.y) <= 0.45 + pr.radius) {
      damagePlayer(pr.dmg, null);
      state.projectiles.splice(i, 1);
    }
  }

  // Bard Ballad Orbiting Notes (auto-shoots nearest enemy every 0.55s!)
  if (p.balladUntil > state.time) {
    p.balladTick -= dt;
    if (p.balladTick <= 0) {
      p.balladTick = 0.55;
      const t = nearestEnemy(p.x, p.y, 6.5);
      if (t) {
        const d = Math.hypot(t.x - p.x, t.y - p.y) || 1;
        audio.note("△");
        spawnProjectile(p.x, p.y, (t.x - p.x) / d, (t.y - p.y) / d, 11.5, 22, "#84f2ae", {
          noOnHit: true,
          radius: 0.38,
          sym: "♪",
        });
      }
    }
  }

  // Persistent Ground Zones (Bard Lullaby Sleep/Heal & Grand Concert Stage!)
  for (let i = state.zones.length - 1; i >= 0; i--) {
    const z = state.zones[i];
    z.life -= dt;
    z.tick -= dt;
    if (z.tick <= 0) {
      z.tick = 0.85;
      if (z.type === "lullaby") {
        if (Math.hypot(p.x - z.x, p.y - z.y) <= z.r) {
          p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.03);
        }
        for (const e of state.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - z.x, e.y - z.y) <= z.r) {
            e.chill = Math.min(6, e.chill + 2.5);
            if (!e.boss) e.stagger = Math.max(e.stagger, 0.7);
            spawnText(e.x, e.y, "Zzz", "#a2d8ff", 11);
          }
        }
      } else if (z.type === "concert") {
        if (Math.hypot(p.x - z.x, p.y - z.y) <= z.r) {
          p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.04);
        }
        spawnRing(z.x, z.y, z.r, "#ffe074", 0.45);
        for (const e of state.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - z.x, e.y - z.y) <= z.r) {
            spawnBeam(e.x, e.y, "#ffe074", 16, 0.3);
            dealHit(e, 26, { noOnHit: true, color: "#ffe074" });
          }
        }
      }
    }
    if (z.life <= 0) state.zones.splice(i, 1);
  }

  // Rising sparks from central Ember Brazier
  if (Math.random() < dt * 14) {
    state.particles.push({
      x: GRID * 0.5 + (Math.random() - 0.5) * 0.4,
      y: GRID * 0.5 + (Math.random() - 0.5) * 0.4,
      z: 22,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      vz: 34 + Math.random() * 26,
      color: Math.random() < 0.45 ? "#ff8828" : "#ffe680",
      size: 2.2,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  // Ambient void embers
  for (const em of state.ambientEmbers) {
    em.y -= em.sp * dt;
    em.x += Math.sin(state.time * 1.4 + em.ph) * 0.008 * dt;
    if (em.y < -0.05) {
      em.y = 1.05;
      em.x = Math.random();
    }
  }

  // Particles, Slashes, Rings, Beams, Bolts, Flares, Texts
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z = Math.max(0, pt.z + pt.vz * dt);
    pt.vz -= 120 * dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.slashes.length - 1; i >= 0; i--) {
    state.slashes[i].life -= dt;
    if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    state.rings[i].life -= dt;
    if (state.rings[i].life <= 0) state.rings.splice(i, 1);
  }
  for (let i = state.beams.length - 1; i >= 0; i--) {
    state.beams[i].life -= dt;
    if (state.beams[i].life <= 0) state.beams.splice(i, 1);
  }
  for (let i = state.bolts.length - 1; i >= 0; i--) {
    state.bolts[i].life -= dt;
    if (state.bolts[i].life <= 0) state.bolts.splice(i, 1);
  }
  for (let i = state.flares.length - 1; i >= 0; i--) {
    state.flares[i].life -= dt;
    if (state.flares[i].life <= 0) state.flares.splice(i, 1);
  }
  for (let i = state.texts.length - 1; i >= 0; i--) {
    const tx = state.texts[i];
    tx.life -= dt;
    tx.z += 24 * dt;
    if (tx.life <= 0) state.texts.splice(i, 1);
  }

  // Trim 3s DPS window
  while (state.dpsWindow.length && state.time - state.dpsWindow[0].t > 3.0) {
    state.dpsWindow.shift();
  }
}

// Isometric 2.5D Hi-Bit Pixel Diorama Renderer (Textured Stone Tiles, Detailed Props, Additive Bloom & Explosive VFX!)
function render() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  // Deep purple-midnight void backdrop matching the reference diorama (no harsh black oval!)
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bgGrad.addColorStop(0, "#1c1528");
  bgGrad.addColorStop(0.45, "#110c1a");
  bgGrad.addColorStop(1, "#07050c");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  if (!state) return;
  const biomeIdx = (state.act - 1) % BIOMES.length;
  const biome = BIOMES[biomeIdx];

  // Subtle floating void dust & embers behind the slab
  for (const em of state.ambientEmbers) {
    ctx.fillStyle = state.act === 2 ? "rgba(130, 220, 255, 0.34)" : "rgba(255, 175, 92, 0.34)";
    ctx.fillRect(Math.floor(em.x * w), Math.floor(em.y * h), Math.ceil(em.sz), Math.ceil(em.sz));
  }

  ctx.save();
  if (screenShake > 0) {
    ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  }

  const centerIso = worldToScreen(GRID * 0.5, GRID * 0.5);

  // Soft radial shadow beneath the floating island (smooth feather, zero hard edge!)
  const shadowR = GRID * TILE_W * 0.58 * camScale;
  ctx.save();
  ctx.translate(centerIso.x, centerIso.y + 38 * camScale);
  ctx.scale(1, 0.52);
  const shGrad = ctx.createRadialGradient(0, 0, shadowR * 0.15, 0, 0, shadowR);
  shGrad.addColorStop(0, "rgba(0,0,0,0.62)");
  shGrad.addColorStop(0.65, "rgba(0,0,0,0.28)");
  shGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.arc(0, 0, shadowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 1. Draw Hi-Bit 64x32 Pixel-Art Stone Tiles + Chunky 3D Masonry Cliff Edges
  const slabDepth = 30 * camScale;
  const hw = TILE_W * 0.5 * camScale;
  const hh = TILE_H * 0.5 * camScale;
  const tw = TILE_W * camScale;
  const th = TILE_H * camScale;

  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const p = worldToScreen(x + 0.5, y + 0.5);
      const variant = (x * 7 + y * 13 + state.act * 5) % 6;
      const tileCanvas = getTileSprite(biomeIdx, variant);
      ctx.drawImage(tileCanvas, p.x - hw, p.y - hh, tw + 0.8, th + 0.8);

      // Subtle border curbstone highlight along the outer rim (matches reference stone walkway)
      if (x === 0 || y === 0 || x === GRID - 1 || y === GRID - 1) {
        ctx.fillStyle = "rgba(210, 196, 235, 0.055)";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - hh);
        ctx.lineTo(p.x + hw, p.y);
        ctx.lineTo(p.x, p.y + hh);
        ctx.lineTo(p.x - hw, p.y);
        ctx.closePath();
        ctx.fill();
      }

      // Multi-layered 3D masonry stone cliff walls (front-left & front-right edges)
      if (y === GRID - 1) {
        // Upper bright stone course
        ctx.beginPath();
        ctx.moveTo(p.x - hw, p.y);
        ctx.lineTo(p.x, p.y + hh);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.36);
        ctx.lineTo(p.x - hw, p.y + slabDepth * 0.36);
        ctx.closePath();
        ctx.fillStyle = "#342e42";
        ctx.fill();
        // Middle stone course
        ctx.beginPath();
        ctx.moveTo(p.x - hw, p.y + slabDepth * 0.36);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.36);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.72);
        ctx.lineTo(p.x - hw, p.y + slabDepth * 0.72);
        ctx.closePath();
        ctx.fillStyle = "#241f30";
        ctx.fill();
        // Deep lower bedrock course
        ctx.beginPath();
        ctx.moveTo(p.x - hw, p.y + slabDepth * 0.72);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.72);
        ctx.lineTo(p.x, p.y + hh + slabDepth);
        ctx.lineTo(p.x - hw, p.y + slabDepth);
        ctx.closePath();
        ctx.fillStyle = "#16121f";
        ctx.fill();
        // Vertical stone block seams
        ctx.strokeStyle = "rgba(8,6,14,0.65)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x - hw, p.y);
        ctx.lineTo(p.x - hw, p.y + slabDepth);
        ctx.moveTo(p.x - hw * 0.5, p.y + hh * 0.5);
        ctx.lineTo(p.x - hw * 0.5, p.y + hh * 0.5 + slabDepth * 0.72);
        ctx.stroke();
      }
      if (x === GRID - 1) {
        ctx.beginPath();
        ctx.moveTo(p.x + hw, p.y);
        ctx.lineTo(p.x, p.y + hh);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.36);
        ctx.lineTo(p.x + hw, p.y + slabDepth * 0.36);
        ctx.closePath();
        ctx.fillStyle = "#262032";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p.x + hw, p.y + slabDepth * 0.36);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.36);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.72);
        ctx.lineTo(p.x + hw, p.y + slabDepth * 0.72);
        ctx.closePath();
        ctx.fillStyle = "#1a1524";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p.x + hw, p.y + slabDepth * 0.72);
        ctx.lineTo(p.x, p.y + hh + slabDepth * 0.72);
        ctx.lineTo(p.x, p.y + hh + slabDepth);
        ctx.lineTo(p.x + hw, p.y + slabDepth);
        ctx.closePath();
        ctx.fillStyle = "#0f0c16";
        ctx.fill();
        ctx.strokeStyle = "rgba(6,4,10,0.72)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x + hw, p.y);
        ctx.lineTo(p.x + hw, p.y + slabDepth);
        ctx.moveTo(p.x + hw * 0.5, p.y + hh * 0.5);
        ctx.lineTo(p.x + hw * 0.5, p.y + hh * 0.5 + slabDepth * 0.72);
        ctx.stroke();
      }
    }
  }

  // Etched center arcane diamond & subtle rune markings on floor
  ctx.save();
  ctx.strokeStyle = "rgba(224, 178, 92, 0.2)";
  ctx.lineWidth = 1.6 * camScale;
  ctx.beginPath();
  ctx.ellipse(centerIso.x, centerIso.y, 92 * camScale, 46 * camScale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([6 * camScale, 6 * camScale]);
  ctx.strokeStyle = "rgba(224, 178, 92, 0.14)";
  ctx.beginPath();
  ctx.ellipse(centerIso.x, centerIso.y, 114 * camScale, 57 * camScale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 2. Persistent Ground Magic Zones (Bard Lullaby, Grand Concert Stage, Sacred Duel Arena)
  for (const z of state.zones) {
    const zp = worldToScreen(z.x, z.y);
    const pulse = 1 + Math.sin(state.time * 5.5) * 0.05;
    const rx = z.r * 32 * camScale * pulse;
    const ry = z.r * 16 * camScale * pulse;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const isConcert = z.type === "concert";
    const grad = ctx.createRadialGradient(zp.x, zp.y, 4, zp.x, zp.y, rx);
    grad.addColorStop(0, isConcert ? "rgba(255, 224, 116, 0.36)" : "rgba(136, 212, 255, 0.34)");
    grad.addColorStop(0.7, isConcert ? "rgba(255, 190, 70, 0.14)" : "rgba(100, 180, 255, 0.14)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(zp.x, zp.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isConcert ? "#ffe074" : "#88d4ff";
    ctx.lineWidth = 2.6 * camScale;
    ctx.stroke();
    // Rotating inner dashed rune circle
    ctx.setLineDash([8 * camScale, 6 * camScale]);
    ctx.lineDashOffset = -state.time * 28;
    ctx.lineWidth = 1.6 * camScale;
    ctx.beginPath();
    ctx.ellipse(zp.x, zp.y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (state.player.duelUntil > state.time) {
    const dp = worldToScreen(state.player.x, state.player.y);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#ffe074";
    ctx.fillStyle = "rgba(242, 198, 96, 0.16)";
    ctx.lineWidth = 2.8 * camScale;
    ctx.beginPath();
    ctx.ellipse(dp.x, dp.y, 112 * camScale, 56 * camScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (state.player.balladUntil > state.time) {
    const bp = worldToScreen(state.player.x, state.player.y);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#84f2ae";
    ctx.fillStyle = "rgba(132, 242, 174, 0.14)";
    ctx.lineWidth = 2.4 * camScale;
    ctx.beginPath();
    ctx.ellipse(bp.x, bp.y, 76 * camScale, 38 * camScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([7 * camScale, 6 * camScale]);
    ctx.lineDashOffset = -state.time * 36;
    ctx.lineWidth = 1.6 * camScale;
    ctx.beginPath();
    ctx.ellipse(bp.x, bp.y, 58 * camScale, 29 * camScale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Portal Gate at top of diamond when cleared
  if (state.portalOpen) {
    const pp = worldToScreen(GRID * 0.5, 1.2);
    const pulse = 1 + Math.sin(state.time * 6) * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pg = ctx.createRadialGradient(pp.x, pp.y, 4, pp.x, pp.y, 42 * camScale);
    pg.addColorStop(0, "rgba(160, 255, 200, 0.65)");
    pg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(pp.x, pp.y, 38 * camScale * pulse, 19 * camScale * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#82f5b4";
    ctx.lineWidth = 3 * camScale;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Enemy Telegraph Rings
  for (const e of state.enemies) {
    if (e.hp > 0 && e.telegraph) {
      const ep = worldToScreen(e.x, e.y);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 76, 68, 0.95)";
      ctx.fillStyle = "rgba(255, 62, 54, 0.24)";
      ctx.lineWidth = 2.2 * camScale;
      ctx.beginPath();
      ctx.ellipse(ep.x, ep.y, e.telegraph.r * 32 * camScale, e.telegraph.r * 16 * camScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Ground-Level Lighting Pool Pass (Warm Firelight + Lamp Pools onto Stone Tiles BEFORE units!)
  const flicker = 0.92 + Math.sin(state.time * 14) * 0.08;
  const lampCoords = [[0.85, 3.2], [3.2, 0.85], [GRID - 0.85, 3.2], [3.2, GRID - 0.85]];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const floorLights = [
    { x: GRID * 0.5, y: GRID * 0.5, r: 175 * camScale * flicker, col: "rgba(255, 130, 42, 0.34)" },
    { x: 1.8, y: GRID * 0.5, r: 92 * camScale, col: "rgba(218, 100, 255, 0.24)" },
    { x: GRID - 1.8, y: GRID * 0.5, r: 92 * camScale, col: "rgba(218, 100, 255, 0.24)" },
    ...lampCoords.map(([lx, ly]) => ({ x: lx, y: ly, r: 88 * camScale, col: "rgba(255, 214, 136, 0.22)" })),
  ];
  for (const l of floorLights) {
    const sp = worldToScreen(l.x, l.y);
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.scale(1, 0.55);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, l.r);
    g.addColorStop(0, l.col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, l.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 6. Depth-Sorted 3D Hi-Bit Props & Units (Brazier, Left/Right Spawner Obelisks, 4 Street Lamps, Player, Enemies)
  const drawables = [];
  drawables.push({ depth: GRID, draw: () => drawBrazier(GRID * 0.5, GRID * 0.5) });
  drawables.push({ depth: 1.8 + GRID * 0.5, draw: () => drawObelisk(1.8, GRID * 0.5) });
  drawables.push({ depth: GRID - 1.8 + GRID * 0.5, draw: () => drawObelisk(GRID - 1.8, GRID * 0.5) });
  for (const [lx, ly] of lampCoords) {
    drawables.push({ depth: lx + ly, draw: () => drawLamp(lx, ly) });
  }
  drawables.push({ depth: state.player.x + state.player.y, draw: () => drawPlayer() });
  for (const e of state.enemies) {
    if (e.hp > 0) drawables.push({ depth: e.x + e.y, draw: () => drawEnemy(e) });
  }
  drawables.sort((a, b) => a.depth - b.depth);
  for (const d of drawables) d.draw();

  // 7. Explosive Additive VFX Layer (Shockwave Rings, Sky Beams, Crescent Slashes, Lightning, Ribbon Projectiles, Starburst Flares)
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // Double-layer expanding isometric shockwave rings
  for (const rg of state.rings) {
    const t = 1 - rg.life / rg.maxLife;
    const sp = worldToScreen(rg.x, rg.y);
    const rx = rg.maxR * 32 * t * camScale;
    const ry = rg.maxR * 16 * t * camScale;
    ctx.globalAlpha = Math.max(0, (1 - t) * 0.92);
    ctx.strokeStyle = rg.color;
    ctx.lineWidth = (5.5 - t * 3.5) * camScale;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, (2.2 - t * 1.5) * camScale);
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dramatic Sky-Drop Beams with ground flash halo
  for (const bm of state.beams) {
    const alpha = bm.life / bm.maxLife;
    const sp = worldToScreen(bm.x, bm.y);
    const bw = bm.width * camScale * (0.65 + alpha * 0.65);
    ctx.globalAlpha = alpha * 0.92;
    const bg = ctx.createLinearGradient(sp.x - bw, sp.y, sp.x + bw, sp.y);
    bg.addColorStop(0, "rgba(0,0,0,0)");
    bg.addColorStop(0.3, bm.color);
    bg.addColorStop(0.5, "#ffffff");
    bg.addColorStop(0.7, bm.color);
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(sp.x - bw, sp.y - 300 * camScale, bw * 2, 302 * camScale);
    // Ground impact bloom
    const ig = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, bw * 2.1);
    ig.addColorStop(0, "#ffffff");
    ig.addColorStop(0.35, bm.color);
    ig.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, bw * 2.1, bw * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Multi-layer glowing crescent weapon slashes
  for (const sl of state.slashes) {
    const sp = worldToScreen(sl.x, sl.y, 18);
    const alpha = sl.life / sl.maxLife;
    const r = sl.radius * 28 * camScale;
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = 16 * camScale;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, sl.angle - 1.15, sl.angle + 1.15);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 8 * camScale;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, sl.angle - 1.05, sl.angle + 1.05);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3 * camScale;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, sl.angle - 0.85, sl.angle + 0.85);
    ctx.stroke();
  }

  // Jagged Multi-Segment Lightning Bolts (outer glow + crisp white core)
  for (const bt of state.bolts) {
    const p1 = worldToScreen(bt.x1, bt.y1, 20);
    const p2 = worldToScreen(bt.x2, bt.y2, 20);
    const pts = [p1];
    for (let s = 1; s < 5; s++) {
      const f = s / 5;
      pts.push({
        x: p1.x + (p2.x - p1.x) * f + (Math.random() - 0.5) * 18 * camScale,
        y: p1.y + (p2.y - p1.y) * f + (Math.random() - 0.5) * 12 * camScale,
      });
    }
    pts.push(p2);
    ctx.globalAlpha = bt.life / bt.maxLife;
    ctx.strokeStyle = bt.color;
    ctx.lineWidth = 6 * camScale;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 * camScale;
    ctx.stroke();
  }

  // Glowing Projectiles with Tapered Energy Ribbon Trails + Musical Notes / Star Cores!
  for (const pr of state.projectiles) {
    const sp = worldToScreen(pr.x, pr.y, 18);
    if (pr.trail && pr.trail.length > 1) {
      for (let t = 1; t < pr.trail.length; t++) {
        const a = worldToScreen(pr.trail[t - 1].x, pr.trail[t - 1].y, 18);
        const b = worldToScreen(pr.trail[t].x, pr.trail[t].y, 18);
        const frac = t / pr.trail.length;
        ctx.globalAlpha = frac * 0.72;
        ctx.strokeStyle = pr.color;
        ctx.lineWidth = (pr.heavy ? 10 : 6.5) * frac * camScale;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    const r = (pr.heavy ? 11 : 7.5) * camScale;
    const g = ctx.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, r * 2.4);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.32, pr.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    if (pr.sym) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${Math.round((pr.heavy ? 18 : 14) * camScale)}px monospace`;
      ctx.textAlign = "center";
      ctx.fillText(pr.sym, sp.x, sp.y + 5 * camScale);
    }
  }

  // 4-Point Starburst Impact Flares (crisp Hi-Bit hit feedback!)
  for (const fl of state.flares) {
    const t = fl.life / fl.maxLife;
    const sp = worldToScreen(fl.x, fl.y, 20);
    const sz = fl.size * camScale * (0.55 + (1 - t) * 0.65);
    ctx.globalAlpha = t;
    // Soft bloom disc
    const fg = ctx.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, sz * 0.9);
    fg.addColorStop(0, "#ffffff");
    fg.addColorStop(0.35, fl.color);
    fg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sz * 0.9, 0, Math.PI * 2);
    ctx.fill();
    // Crisp 4-point pixel star spikes
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(sp.x - sz, sp.y - 1.5 * camScale, sz * 2, 3 * camScale);
    ctx.fillRect(sp.x - 1.5 * camScale, sp.y - sz, 3 * camScale, sz * 2);
  }

  // Glowing Additive Spark Particles
  for (const pt of state.particles) {
    const sp = worldToScreen(pt.x, pt.y, pt.z);
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    const s = pt.size * camScale;
    ctx.fillRect(sp.x - s * 0.5, sp.y - s * 0.5, s, s);
  }
  ctx.restore();

  // 8. Crisp Pixel-Outlined Floating Damage Numbers & Reaction Callouts
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  for (const tx of state.texts) {
    const sp = worldToScreen(tx.x, tx.y, tx.z);
    const lifeFrac = tx.life / tx.maxLife;
    const pop = lifeFrac > 0.82 ? 1.22 : 1.0;
    ctx.globalAlpha = Math.min(1, lifeFrac * 1.5);
    ctx.font = `900 ${Math.round(tx.size * camScale * pop)}px "Noto Sans Thai", monospace`;
    ctx.strokeStyle = "#08060d";
    ctx.lineWidth = Math.max(2.5, 3.5 * camScale);
    ctx.strokeText(tx.text, sp.x, sp.y);
    ctx.fillStyle = tx.color;
    ctx.fillText(tx.text, sp.x, sp.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawBrazier(x, y) {
  const sp = worldToScreen(x, y);
  const s = camScale;
  const sprite = getBrazierSprite(Math.floor(state.time * 9) % 3);
  ctx.fillStyle = "rgba(0,0,0,0.52)";
  ctx.beginPath();
  ctx.ellipse(sp.x, sp.y + 3 * s, 18 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const dw = 42 * s;
  const dh = 52 * s;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, sp.x - dw * 0.5, sp.y - dh + 7 * s, dw, dh);
  // Warm flickering fire halo above barrel
  ctx.globalCompositeOperation = "lighter";
  const fg = ctx.createRadialGradient(sp.x, sp.y - 24 * s, 2, sp.x, sp.y - 24 * s, 36 * s);
  fg.addColorStop(0, "rgba(255, 220, 120, 0.55)");
  fg.addColorStop(0.5, "rgba(255, 115, 35, 0.25)");
  fg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y - 24 * s, 36 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawObelisk(x, y) {
  const sp = worldToScreen(x, y);
  const s = camScale;
  const sprite = getObeliskSprite("#c85cff");
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.ellipse(sp.x, sp.y + 4 * s, 26 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const dw = 68 * s;
  const dh = 72 * s;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, sp.x - dw * 0.5, sp.y - dh + 12 * s, dw, dh);
  // Cursed crystal glow
  ctx.globalCompositeOperation = "lighter";
  const pulse = 0.85 + Math.sin(state.time * 4 + x) * 0.15;
  const og = ctx.createRadialGradient(sp.x, sp.y - 34 * s, 2, sp.x, sp.y - 34 * s, 34 * s * pulse);
  og.addColorStop(0, "rgba(235, 145, 255, 0.5)");
  og.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y - 34 * s, 34 * s * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3 Glowing Purple Ritual Pips + Bar above Spawner (iconic silhouette from reference!)
  const by = sp.y - dh + 4 * s;
  ctx.fillStyle = "#100c18";
  ctx.fillRect(sp.x - 16 * s, by, 32 * s, 4 * s);
  ctx.fillStyle = "#a855f7";
  ctx.fillRect(sp.x - 15 * s, by + 1, 30 * s, 2 * s);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = "#e879f9";
    ctx.fillRect(sp.x - 9 * s + i * 7 * s, by - 6 * s, 4 * s, 3 * s);
  }
}

function drawLamp(x, y) {
  const sp = worldToScreen(x, y);
  const s = camScale;
  const flipX = x > GRID * 0.5;
  const sprite = getLampSprite(flipX);
  const dw = 34 * s;
  const dh = 58 * s;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, sp.x - dw * 0.5, sp.y - dh + 6 * s, dw, dh);

  // Bright lantern halo + soft volumetric light wash
  const lx = sp.x + (flipX ? -7 : 7) * s;
  const ly = sp.y - 40 * s;
  ctx.globalCompositeOperation = "lighter";
  const hg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26 * s);
  hg.addColorStop(0, "rgba(255, 245, 195, 0.72)");
  hg.addColorStop(0.45, "rgba(255, 210, 120, 0.25)");
  hg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(lx, ly, 26 * s, 0, Math.PI * 2);
  ctx.fill();

  const cg = ctx.createLinearGradient(lx, ly + 4 * s, lx, sp.y + 10 * s);
  cg.addColorStop(0, "rgba(255, 224, 150, 0.22)");
  cg.addColorStop(1, "rgba(255, 224, 150, 0)");
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(lx - 4 * s, ly + 4 * s);
  ctx.lineTo(lx + 4 * s, ly + 4 * s);
  ctx.lineTo(lx + 24 * s, sp.y + 10 * s);
  ctx.lineTo(lx - 24 * s, sp.y + 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlayer() {
  const p = state.player;
  const cls = CLASSES[p.classId];
  const sp = worldToScreen(p.x, p.y, p.rollTime > 0 ? 7 : 0);
  const s = camScale;

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.58)";
  ctx.beginPath();
  ctx.ellipse(sp.x, sp.y + 3 * s, 16 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Class-colored Hero Radiance Aura (so player pops off the dark stone like the glowing hero in reference!)
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const auraR = (p.vowUntil > state.time || p.balladUntil > state.time || p.cosmicUntil > state.time ? 38 : 28) * s;
  const ag = ctx.createRadialGradient(sp.x, sp.y - 16 * s, 2, sp.x, sp.y - 16 * s, auraR);
  ag.addColorStop(0, cls.color);
  ag.addColorStop(0.5, "rgba(130, 242, 174, 0.14)");
  ag.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y - 16 * s, auraR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const sprite = getHeroSprite(p.classId, Math.floor(p.walkAnim) % 2, p.swingTime > 0);
  const drawSize = 62 * s;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (p.iFrame > 0) ctx.globalAlpha = 0.65;
  ctx.translate(sp.x, sp.y);
  ctx.scale(p.facing, 1);
  ctx.drawImage(sprite, -drawSize * 0.5, -drawSize + 9 * s, drawSize, drawSize);
  ctx.restore();

  // Compact Hero HP bar right above player head (crisp tactical readability)
  const pbx = sp.x - 16 * s;
  const pby = sp.y - drawSize + 2 * s;
  ctx.fillStyle = "#0b0812";
  ctx.fillRect(pbx - 1, pby - 1, 32 * s + 2, 4 * s + 2);
  ctx.fillStyle = "#5eead4";
  ctx.fillRect(pbx, pby, 32 * s * Math.max(0, p.hp / p.maxHp), 4 * s);

  // Bard Orbiting Ballad Notes with additive glow!
  if (p.balladUntil > state.time) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const a = state.time * 4.8 + (i * Math.PI * 2) / 3;
      const nx = sp.x + Math.cos(a) * 32 * s;
      const ny = sp.y - 22 * s + Math.sin(a) * 14 * s;
      const ng = ctx.createRadialGradient(nx, ny, 1, nx, ny, 12 * s);
      ng.addColorStop(0, "rgba(132, 242, 174, 0.85)");
      ng.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, 12 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${Math.round(16 * s)}px monospace`;
      ctx.textAlign = "center";
      ctx.fillText("♪", nx, ny + 5 * s);
    }
    ctx.restore();
  }

  if (p.parryWin > 0) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#ffe074";
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y - 22 * s, 26 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawEnemy(e) {
  const sp = worldToScreen(e.x, e.y);
  const s = camScale;
  const sprite = getEnemySprite(e.kind, Math.floor(e.walkAnim) % 2);
  const drawSize = (e.boss ? 104 : e.kind === "brute" ? 72 : 58) * s;

  ctx.fillStyle = "rgba(0,0,0,0.56)";
  ctx.beginPath();
  ctx.ellipse(sp.x, sp.y + 3 * s, drawSize * 0.28, drawSize * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boss / Elite ominous glow aura!
  if (e.boss || e.elite) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bg = ctx.createRadialGradient(sp.x, sp.y - drawSize * 0.38, 4, sp.x, sp.y - drawSize * 0.38, drawSize * 0.55);
    bg.addColorStop(0, e.boss ? "rgba(255, 110, 180, 0.38)" : "rgba(255, 200, 80, 0.24)");
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y - drawSize * 0.38, drawSize * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(sp.x, sp.y);
  ctx.scale(e.facing, 1);
  if (e.hitFlash > 0) ctx.filter = "brightness(2.4)";
  else if (e.frozen > 0) ctx.filter = "hue-rotate(155deg) brightness(1.3)";
  ctx.drawImage(sprite, -drawSize * 0.5, -drawSize + 8 * s, drawSize, drawSize);
  ctx.restore();

  // Compact Pixel HP Bar + 3 Glowing Purple/Gold Pips for Elites/Bosses
  const bw = (e.boss ? 56 : 32) * s;
  const bh = 4 * s;
  const bx = sp.x - bw * 0.5;
  const by = sp.y - drawSize + 2 * s;
  if (!e.boss) {
    ctx.fillStyle = "#0b0812";
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = e.elite ? "#f2c660" : "#e24a4f";
    ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
  }
  if (e.elite || e.boss) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = e.boss ? "#f072ff" : "#ffe066";
      ctx.fillRect(sp.x - 9 * s + i * 7 * s, by - 6 * s, 4 * s, 3 * s);
    }
  }
}

// HUD Sync
function updateHud() {
  if (!state) return;
  const p = state.player;
  const cls = CLASSES[p.classId];
  const dpsSum = state.dpsWindow.reduce((a, b) => a + b.d, 0);
  document.getElementById("stZone").textContent = `${state.act}-${state.zone}`;
  document.getElementById("stKills").textContent = String(state.kills);
  document.getElementById("stDps").textContent = String(Math.round(dpsSum / 3));
  document.getElementById("stLv").textContent = String(state.level);
  document.getElementById("stGold").textContent = String(state.gold);
  document.getElementById("stHeat").textContent = String(state.heat);

  document.getElementById("hpFill").style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
  document.getElementById("hpText").textContent = `${Math.ceil(p.hp)}/${p.maxHp}`;
  document.getElementById("stFill").style.width = `${(p.stamina / p.maxStamina) * 100}%`;
  document.getElementById("stText").textContent = `${Math.floor(p.stamina)} ST`;
  document.getElementById("resFill").style.width = `${(p.res / p.resMax) * 100}%`;
  document.getElementById("resText").textContent = `${cls.resourceName} ${Math.floor(p.res)}/${p.resMax}`;

  const isBard = p.classId === "bard_violin";
  const bn = document.getElementById("bardNotes");
  document.getElementById("bardFormulaHint").style.display = isBard ? "block" : "none";
  if (isBard) {
    bn.classList.add("show");
    for (let i = 0; i < 4; i++) {
      document.getElementById("bn" + i).textContent = p.notes[i] || "·";
    }
    document.getElementById("lblAtkMain").textContent = "△ โน้ต";
    document.getElementById("lblAtk").textContent = "LMB";
    document.getElementById("lblRMain").textContent = "□ โน้ต";
    document.getElementById("lblR").textContent = "RMB";
    document.getElementById("lblQMain").textContent = "○ โน้ต";
    document.getElementById("lblQ").textContent = "[Q]";
  } else {
    bn.classList.remove("show");
    document.getElementById("lblAtkMain").textContent = "โจมตี";
    document.getElementById("lblAtk").textContent = "LMB";
    document.getElementById("lblRMain").textContent = "R";
    document.getElementById("lblR").textContent = "อัลติ";
    document.getElementById("lblQMain").textContent = "Q";
    document.getElementById("lblQ").textContent = cls.qName;
  }

  // Boss HUD
  const boss = state.enemies.find((e) => e.boss && e.hp > 0);
  const bossBar = document.getElementById("bossBar");
  if (boss) {
    bossBar.classList.add("show");
    document.getElementById("bossName").textContent = boss.name.toUpperCase();
    document.getElementById("bossFill").style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  } else {
    bossBar.classList.remove("show");
  }

  // Action button cooldown masks
  const setCd = (btnId, maskId, cd) => {
    const btn = document.getElementById(btnId);
    const mask = document.getElementById(maskId);
    if (cd > 0.05) {
      btn.classList.add("on-cd");
      mask.textContent = cd.toFixed(1);
    } else {
      btn.classList.remove("on-cd");
    }
  };
  setCd("btnQ", "cdQ", p.qCd);
  setCd("btnR", "cdR", isBard ? p.heavyCd : p.rCd);
  setCd("btnRoll", "cdRoll", p.rollCd);
  setCd("btnParry", "cdParry", p.parryCd);
  document.getElementById("lblFlask").textContent = `ยา ${p.flasks}`;
}

// Lobby & Deck UI Wiring
function hideAllModals() {
  for (const id of ["lobbyModal", "draftModal", "deckModal", "summaryModal"]) {
    document.getElementById(id).classList.remove("show");
  }
}

function renderLobby() {
  document.getElementById("ashVal").textContent = String(profile.ash);
  const hi = heatInfo(selectedHeat);
  document.getElementById("heatLabel").textContent = `Heat ${hi.heat} — ${hi.name} (Ash x${hi.ashMult})`;

  // 3 Save Slots
  const sl = document.getElementById("slotList");
  sl.innerHTML = "";
  for (let i = 1; i <= 3; i++) {
    const sv = profile.slots[i];
    const row = document.createElement("div");
    row.className = "slot-card" + (selectedSlot === i ? " active" : "");
    row.innerHTML = sv
      ? `<div class="slot-info"><b>ช่อง #${i} · ${CLASSES[sv.classId]?.short || sv.classId} (Act ${sv.act}-${sv.zone})</b><small>Lv.${sv.level} · Heat ${sv.heat} · ${sv.gold}g · การ์ด ${sv.cardCount} ใบ</small></div><button class="btn sm danger">ลบ</button>`
      : `<div class="slot-info"><b>ช่อง #${i} — ว่าง</b><small>พร้อมเริ่มรันใหม่</small></div>`;
    row.onclick = (ev) => {
      if (ev.target.tagName === "BUTTON") {
        profile.slots[i] = null;
        saveProfile();
        renderLobby();
        return;
      }
      selectedSlot = i;
      renderLobby();
    };
    sl.appendChild(row);
  }

  const hasSave = !!profile.slots[selectedSlot];
  document.getElementById("btnStartRun").textContent = hasSave ? `▶ เล่นต่อจากเซฟ #${selectedSlot}` : `▶ เริ่มเกมใหม่ (ช่อง #${selectedSlot})`;
  document.getElementById("btnNewRun").style.display = hasSave ? "inline-block" : "none";

  // Meta Upgrades
  const ml = document.getElementById("metaList");
  ml.innerHTML = "";
  for (const m of META_UPGRADES) {
    const lv = profile.meta[m.id] || 0;
    const cost = m.baseCost * (lv + 1);
    const row = document.createElement("div");
    row.className = "slot-card";
    row.innerHTML = `<div class="slot-info"><b>${m.name} (Lv.${lv}/${m.max})</b><small>${m.desc}</small></div>
      <button class="btn sm ${lv >= m.max ? "" : "gold"}">${lv >= m.max ? "MAX" : cost + " Ash"}</button>`;
    row.querySelector("button").onclick = () => {
      if (lv >= m.max || profile.ash < cost) return;
      profile.ash -= cost;
      profile.meta[m.id] = lv + 1;
      saveProfile();
      audio.levelUp();
      renderLobby();
    };
    ml.appendChild(row);
  }

  // 5 Hero Tabs
  const tabs = document.getElementById("heroTabs");
  tabs.innerHTML = "";
  for (const cid of CLASS_ORDER) {
    const c = CLASSES[cid];
    const b = document.createElement("button");
    b.className = "hero-tab" + (selectedClass === cid ? " active" : "");
    b.textContent = c.short;
    if (selectedClass === cid) b.style.background = c.color;
    b.onclick = () => {
      audio.uiClick();
      selectedClass = cid;
      renderLobby();
    };
    tabs.appendChild(b);
  }

  const cur = CLASSES[selectedClass];
  document.getElementById("heroName").textContent = `${cur.name} (${cur.en})`;
  document.getElementById("heroName").style.color = cur.color;
  document.getElementById("heroRole").textContent = cur.role;
  document.getElementById("heroStats").textContent = `HP ${cur.hp} · ความเร็ว ${cur.speed} · Q: ${cur.qName} · R: ${cur.rName}`;
  document.getElementById("heroDesc").textContent = cur.desc;

  const pc = document.getElementById("heroPreviewCanvas");
  const pctx = pc.getContext("2d");
  pctx.clearRect(0, 0, 26, 26);
  pctx.imageSmoothingEnabled = false;
  pctx.drawImage(getHeroSprite(selectedClass, 0, false), 0, 0);
}

function openDeck() {
  if (!state) return;
  paused = true;
  const setsEl = document.getElementById("deckSets");
  const activeSets = Object.entries(state.sets).map(([k, n]) => `<b style="color:${SETS[k].color}">${SETS[k].name} (${n})</b>`);
  const activeDuos = DUOS.filter((d) => state.duos[d.id]).map((d) => `<b style="color:#ffe074">★ ${d.name}</b>`);
  setsEl.innerHTML = `เซต: ${activeSets.join(" · ") || "ยังไม่มี"} ${activeDuos.length ? "<br/>ดูโอ้: " + activeDuos.join(" · ") : ""}`;
  const grid = document.getElementById("deckGrid");
  grid.innerHTML = "";
  const entries = Object.entries(state.cards);
  if (!entries.length) {
    grid.innerHTML = `<div style="color:var(--muted);font-size:12px;">ยังไม่มีการ์ด — กำจัดมอนอัปเลเวลเพื่อดราฟต์การ์ด!</div>`;
  } else {
    for (const [id, rk] of entries) {
      const def = CARDS.find((c) => c.id === id);
      if (!def) continue;
      const item = document.createElement("div");
      item.className = "deck-item";
      item.innerHTML = `<b>${def.name} Lv.${rk}</b><div style="font-size:11px;color:var(--muted);margin-top:3px;">${def.desc}</div>`;
      grid.appendChild(item);
    }
  }
  document.getElementById("deckModal").classList.add("show");
}

// Wire Buttons & Inputs
document.getElementById("heatMinus").onclick = () => { selectedHeat = Math.max(0, selectedHeat - 1); renderLobby(); };
document.getElementById("heatPlus").onclick = () => { selectedHeat = Math.min(10, selectedHeat + 1); renderLobby(); };
document.getElementById("btnStartRun").onclick = () => {
  audio.unlock();
  const sv = profile.slots[selectedSlot];
  createRun(sv ? sv.classId : selectedClass, selectedHeat, sv || null);
};
document.getElementById("btnNewRun").onclick = () => {
  audio.unlock();
  profile.slots[selectedSlot] = null;
  saveProfile();
  createRun(selectedClass, selectedHeat, null);
};
document.getElementById("btnReroll").onclick = () => {
  if (!state || state.rerolls <= 0) return;
  state.rerolls--;
  audio.uiClick();
  renderDraftOptions();
};
document.getElementById("btnDeck").onclick = openDeck;
document.getElementById("btnCloseDeck").onclick = () => {
  document.getElementById("deckModal").classList.remove("show");
  paused = false;
};
document.getElementById("btnSave").onclick = saveCurrentRun;
document.getElementById("btnLobby").onclick = () => {
  paused = true;
  renderLobby();
  document.getElementById("lobbyModal").classList.add("show");
};
document.getElementById("btnBackLobby").onclick = () => {
  document.getElementById("summaryModal").classList.remove("show");
  renderLobby();
  document.getElementById("lobbyModal").classList.add("show");
};
document.getElementById("btnMute").onclick = (ev) => {
  const muted = audio.toggleMute();
  ev.target.textContent = muted ? "🔇" : "🔊";
};

// Touch / Click Action Pad
const bindBtn = (id, fn) => {
  const el = document.getElementById(id);
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    fn();
  });
};
bindBtn("btnQ", doSkillQ);
bindBtn("btnR", doSkillR);
bindBtn("btnFlask", doFlask);
bindBtn("btnParry", doParry);
bindBtn("btnRoll", doRoll);

// Attack button: Tap = Light Attack, Hold >0.28s = Heavy Attack!
const atkEl = document.getElementById("btnAtk");
let atkDownAt = 0;
atkEl.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  audio.unlock();
  atkDownAt = performance.now();
  doAttack(false);
});
atkEl.addEventListener("pointerup", () => {
  if (performance.now() - atkDownAt >= 260) doAttack(true);
});

// Virtual Joystick (Mobile Touch)
const joyZone = document.getElementById("joyZone");
const joyKnob = document.getElementById("joyKnob");
function updateJoy(cx, cy) {
  const r = joyZone.getBoundingClientRect();
  const dx = cx - (r.left + r.width / 2);
  const dy = cy - (r.top + r.height / 2);
  const maxR = r.width * 0.36;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, maxR);
  const nx = dist > 2 ? dx / dist : 0;
  const ny = dist > 2 ? dy / dist : 0;
  joy.dx = nx * (clamped / maxR);
  joy.dy = ny * (clamped / maxR);
  joyKnob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
}
joyZone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  audio.unlock();
  joy.active = true;
  joy.id = e.pointerId;
  joyZone.setPointerCapture(e.pointerId);
  updateJoy(e.clientX, e.clientY);
});
joyZone.addEventListener("pointermove", (e) => {
  if (joy.active && e.pointerId === joy.id) updateJoy(e.clientX, e.clientY);
});
const resetJoy = () => {
  joy.active = false;
  joy.id = null;
  joy.dx = 0;
  joy.dy = 0;
  joyKnob.style.transform = "translate(0, 0)";
};
joyZone.addEventListener("pointerup", resetJoy);
joyZone.addEventListener("pointercancel", resetJoy);

// PC Keyboard & Mouse Controls
window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code === "Space" || e.code === "ShiftLeft") { e.preventDefault(); doRoll(); }
  else if (e.code === "KeyF") doParry();
  else if (e.code === "KeyQ") doSkillQ();
  else if (e.code === "KeyR") doSkillR();
  else if (e.code === "KeyE") doFlask();
  else if (e.code === "KeyT") {
    if (document.getElementById("deckModal").classList.contains("show")) {
      document.getElementById("deckModal").classList.remove("show");
      paused = false;
    } else if (!paused) openDeck();
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
canvas.addEventListener("pointermove", (e) => { mouseWorld = screenToWorld(e.clientX, e.clientY); });
canvas.addEventListener("pointerdown", (e) => {
  if (paused) return;
  audio.unlock();
  mouseWorld = screenToWorld(e.clientX, e.clientY);
  if (e.button === 2) doAttack(true);
  else if (e.button === 0) doAttack(false);
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// Main 60 FPS Loop
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  render();
  updateHud();
  requestAnimationFrame(loop);
}

renderLobby();
requestAnimationFrame(loop);
