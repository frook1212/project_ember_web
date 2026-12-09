// ============================================================================
// Project Ember — Hi-Bit Procedural Pixel-Art Sprite & Tile Engine (48x48 / 64x64)
// 100% Code-Drawn Offscreen Pixel Art with Shading, Rim Highlights & 1px Outlines
// ============================================================================

const cache = new Map();

function makePixelCanvas(w, h, drawFn, outlineColor = "#0a0710") {
  const inner = document.createElement("canvas");
  inner.width = w;
  inner.height = h;
  const ig = inner.getContext("2d");
  ig.imageSmoothingEnabled = false;

  const px = (x, y, col, rw = 1, rh = 1) => {
    ig.fillStyle = col;
    ig.fillRect(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh));
  };
  const disc = (cx, cy, r, col) => {
    ig.fillStyle = col;
    const r2 = r * r;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dy * dy <= r2) {
          ig.fillRect(Math.floor(cx + dx), Math.floor(cy + dy), 1, 1);
        }
      }
    }
  };
  const line = (x0, y0, x1, y1, col, thick = 1) => {
    ig.fillStyle = col;
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      ig.fillRect(x, y, thick, thick);
    }
  };

  drawFn({ px, disc, line, g: ig, w, h });

  if (!outlineColor) return inner;

  const out = document.createElement("canvas");
  out.width = w + 2;
  out.height = h + 2;
  const g = out.getContext("2d");
  g.imageSmoothingEnabled = false;
  const src = ig.getImageData(0, 0, w, h).data;
  g.fillStyle = outlineColor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[(y * w + x) * 4 + 3] > 24) {
        g.fillRect(x, y + 1, 1, 1);
        g.fillRect(x + 2, y + 1, 1, 1);
        g.fillRect(x + 1, y, 1, 1);
        g.fillRect(x + 1, y + 2, 1, 1);
      }
    }
  }
  g.drawImage(inner, 1, 1);
  return out;
}

// Deterministic pseudo-random for pixel dithering & stone grain
function hash2(x, y, seed = 1) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// ============================================================================
// 1. HI-BIT ISOMETRIC STONE TILE TEXTURES (64x34 pixel-art stone slabs)
// ============================================================================
const BIOME_PALETTES = {
  0: { base: "#2f2c3c", mid: "#282534", dark: "#1e1b29", hi: "#423e54", crack: "#13101a", accent: "#4c3234" }, // Ash Citadel
  1: { base: "#263140", mid: "#202936", dark: "#161d28", hi: "#3a4c62", crack: "#0f141e", accent: "#2b4d52" }, // Sunken Abyss
  2: { base: "#322534", mid: "#291e2b", dark: "#1d1420", hi: "#4a374d", crack: "#120b15", accent: "#5a282c" }, // Crimson Sanctum
  3: { base: "#2c2838", mid: "#24202e", dark: "#191622", hi: "#443d56", crack: "#100d17", accent: "#4c3c28" }, // Clockwork Vault
};

export function getTileSprite(biomeIdx, variant) {
  const b = biomeIdx % 4;
  const v = variant % 6;
  const key = `tile_${b}_${v}`;
  if (cache.has(key)) return cache.get(key);

  const pal = BIOME_PALETTES[b];
  const W = 64;
  const H = 32;
  const c = makePixelCanvas(
    W,
    H,
    ({ px }) => {
      const cx = W / 2;
      const cy = H / 2;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = Math.abs(x + 0.5 - cx) / (W / 2);
          const dy = Math.abs(y + 0.5 - cy) / (H / 2);
          if (dx + dy > 1.0) continue;

          const edgeDist = 1.0 - (dx + dy);
          const r = hash2(x, y, b * 31 + v * 17 + 7);
          const brickNoise = hash2(Math.floor(x / 2), Math.floor(y / 2), v * 13 + 3);

          let col = pal.base;
          if (r < 0.28) col = pal.mid;
          else if (r > 0.84) col = pal.hi;
          else if (brickNoise < 0.22) col = pal.dark;

          // Subtle bevel on top-left edges, deep shadow on bottom-right edges
          if (edgeDist < 0.085) {
            if (y < cy) col = pal.hi;
            else col = pal.crack;
          } else if (edgeDist < 0.14 && y < cy && r > 0.45) {
            col = pal.hi;
          }

          // Paving stone mortar cross lines inside the tile
          if (v % 2 === 0 && Math.abs((x - cx) * 0.5 - (y - cy)) < 0.65 && edgeDist > 0.14) {
            col = pal.dark;
          }
          if (v % 3 === 1 && Math.abs((x - cx) * 0.5 + (y - cy)) < 0.65 && edgeDist > 0.14) {
            col = pal.dark;
          }

          // Cracks & weathered stains (like the gritty stone street in reference)
          if (v === 2 || v === 5) {
            const cDist = Math.hypot((x - cx + 4) * 0.6, y - cy - 1);
            if (cDist < 6.5 && r < 0.48) col = pal.accent;
          }
          if (v === 3 || v === 4) {
            if (Math.abs(x - cx - (y - cy) * 1.4) < 0.8 && Math.abs(y - cy) < 7) {
              col = pal.crack;
            }
          }
          px(x, y, col);
        }
      }
    },
    null
  );

  cache.set(key, c);
  return c;
}

// ============================================================================
// 2. HI-BIT 48x48 HERO SPRITES (5 Classes, Detailed Shading + Iconic Weapons)
// ============================================================================
function drawHeroFrame(classId, frame, swinging) {
  return makePixelCanvas(48, 48, ({ px, disc, line }) => {
    const bob = frame === 1 ? 1 : 0;
    const stride = frame === 1 ? 2 : -1;

    if (classId === "oath_knight") {
      // Flowing crimson-burgundy war cape
      px(11, 18 + bob, "#4e141c", 9, 18);
      px(13, 19 + bob, "#7a1f2b", 6, 15);
      px(10, 26 + bob, "#3b0e15", 5, 11);
      px(11, 35 + bob, "#d4a442", 7, 1); // gold hem

      // Armored sabatons & greaves
      px(17 + (stride > 0 ? 1 : 0), 34, "#363b4a", 5, 9);
      px(18 + (stride > 0 ? 1 : 0), 35, "#5c6478", 3, 6);
      px(17 + (stride > 0 ? 1 : 0), 41, "#d9aa46", 5, 2);

      px(24 - (stride > 0 ? 1 : 0), 34, "#2d3240", 5, 9);
      px(25 - (stride > 0 ? 1 : 0), 35, "#4c5468", 3, 6);
      px(24 - (stride > 0 ? 1 : 0), 41, "#b88a32", 5, 2);

      // Steel cuirass + gilded pauldrons + tabard
      px(16, 18 + bob, "#565e72", 14, 16);
      px(18, 19 + bob, "#8a94aa", 10, 9);
      px(19, 20 + bob, "#bac4d8", 6, 4);
      // Tabard + Oath Cross
      px(19, 28 + bob, "#6b1b26", 8, 8);
      px(22, 20 + bob, "#f5d478", 2, 13);
      px(19, 24 + bob, "#f5d478", 8, 2);
      // Belt
      px(16, 29 + bob, "#3b2418", 14, 2);
      px(21, 29 + bob, "#ffd866", 4, 2);
      // Pauldrons
      px(13, 17 + bob, "#7c869c", 6, 6);
      px(14, 17 + bob, "#d9aa46", 5, 2);
      px(27, 17 + bob, "#7c869c", 6, 6);
      px(27, 17 + bob, "#d9aa46", 5, 2);

      // Greathelm + golden crest + glowing visor
      px(17, 6 + bob, "#687084", 12, 12);
      px(18, 7 + bob, "#9ea8be", 9, 6);
      px(20, 4 + bob, "#e2b44c", 6, 3);
      px(22, 2 + bob, "#ffdf78", 2, 3);
      px(19, 11 + bob, "#15131c", 9, 3);
      px(20, 12 + bob, "#ffe074", 7, 1);

      // Oath Greatsword (massive runed blade!)
      if (!swinging) {
        px(33, 3 + bob, "#9aa4b8", 4, 22);
        px(34, 4 + bob, "#dce4f2", 2, 20);
        px(35, 6 + bob, "#ffe074", 1, 15); // glowing rune fuller
        px(29, 24 + bob, "#e2b44c", 12, 3); // ornate crossguard
        px(30, 25 + bob, "#fff0a8", 10, 1);
        px(34, 27 + bob, "#5a3420", 3, 6);
        px(33, 33 + bob, "#e2b44c", 5, 3);
      } else {
        px(27, 21 + bob, "#e2b44c", 3, 9);
        px(30, 23 + bob, "#b8c2d6", 16, 5);
        px(31, 24 + bob, "#eef4ff", 14, 3);
        px(32, 25 + bob, "#ffe074", 11, 1);
      }
    } else if (classId === "blade_dancer") {
      // Flowing neon-violet silk scarf trailing behind
      px(6, 17 + bob, "#7e32a8", 10, 5);
      px(4, 21 + bob, "#561f7a", 8, 7);
      px(8, 18 + bob, "#c86ef2", 6, 2);

      // Agile dark boots with magenta straps
      px(18 + (stride > 0 ? 1 : 0), 34, "#241930", 4, 9);
      px(18 + (stride > 0 ? 1 : 0), 37, "#f56ecd", 4, 1);
      px(24 - (stride > 0 ? 1 : 0), 34, "#1c1326", 4, 9);
      px(24 - (stride > 0 ? 1 : 0), 37, "#c94ea6", 4, 1);

      // Sleek obsidian-plum assassin coat + silver/magenta trim
      px(17, 18 + bob, "#2c203b", 12, 16);
      px(19, 19 + bob, "#45325c", 8, 10);
      px(17, 28 + bob, "#f56ecd", 12, 2); // glowing sash
      px(21, 30 + bob, "#ff96e0", 4, 6);
      px(15, 19 + bob, "#3b2a4f", 4, 8);
      px(27, 19 + bob, "#3b2a4f", 4, 8);

      // Hooded head + silver hair wisps + glowing magenta eyes
      px(17, 7 + bob, "#251a33", 12, 11);
      px(18, 6 + bob, "#45325c", 10, 4);
      px(19, 11 + bob, "#130d1c", 9, 5);
      px(20, 12 + bob, "#ff74d8", 2, 2);
      px(25, 12 + bob, "#ff74d8", 2, 2);
      px(21, 12 + bob, "#ffffff", 1, 1);
      px(26, 12 + bob, "#ffffff", 1, 1);

      // Twin Crescent Daggers with neon-pink plasma edge
      if (!swinging) {
        line(13, 25 + bob, 7, 35 + bob, "#342a44", 3);
        line(12, 26 + bob, 6, 35 + bob, "#ff74d8", 2);
        line(31, 22 + bob, 39, 32 + bob, "#342a44", 3);
        line(33, 22 + bob, 41, 32 + bob, "#ff74d8", 2);
      } else {
        line(26, 22 + bob, 44, 18 + bob, "#ff74d8", 3);
        line(27, 23 + bob, 43, 19 + bob, "#ffffff", 1);
        line(24, 28 + bob, 43, 30 + bob, "#da80ff", 3);
      }
    } else if (classId === "pyromancer" || classId === "cryomancer") {
      const isIce = classId === "cryomancer";
      const robeDark = isIce ? "#152a4a" : "#4f1512";
      const robe = isIce ? "#214678" : "#87251d";
      const robeHi = isIce ? "#3a72b8" : "#bd3b2b";
      const trim = isIce ? "#cce6f7" : "#e5ab3e";
      const glow = isIce ? "#6be4ff" : "#ff8d30";
      const core = isIce ? "#e6fcff" : "#fff4b8";

      // Layered arcane robe + mantle
      px(15, 20 + bob, robeDark, 16, 21);
      px(17, 21 + bob, robe, 12, 19);
      px(19, 22 + bob, robeHi, 8, 12);
      px(15, 38 + bob, trim, 16, 2);
      px(22, 21 + bob, trim, 2, 18);
      // Pointed wizard hat / hood
      px(16, 10 + bob, robeDark, 14, 10);
      px(18, 8 + bob, robe, 10, 8);
      px(13, 13 + bob, robeHi, 20, 3); // hat brim
      px(19, 4 + bob, robe, 7, 5);
      px(21, 2 + bob, robeHi, 4, 3);
      px(18, 12 + bob, trim, 10, 1);
      // Shadowed face + glowing arcane eyes
      px(19, 15 + bob, "#120d18", 8, 4);
      px(20, 16 + bob, glow, 2, 2);
      px(24, 16 + bob, glow, 2, 2);
      px(20, 16 + bob, core, 1, 1);
      px(24, 16 + bob, core, 1, 1);

      // Floating Grimoire beside hand with glowing rune pages & aura!
      const gx = swinging ? 34 : 32;
      const gy = 17 + (frame === 1 ? -1 : 1);
      disc(gx + 5, gy + 6, 7, isIce ? "rgba(107,228,255,0.28)" : "rgba(255,141,48,0.28)");
      px(gx, gy, "#2a1b14", 11, 12);
      px(gx + 1, gy + 1, robeHi, 9, 10);
      px(gx + 2, gy + 2, "#f2e6cf", 7, 8);
      px(gx + 5, gy + 2, "#8a785c", 1, 8); // spine
      px(gx + 3, gy + 4, glow, 2, 4);
      px(gx + 6, gy + 4, glow, 2, 4);
      px(gx + 4, gy + 5, core, 3, 2);
      // Floating elemental sparks above grimoire
      px(gx + 4, gy - 3, glow, 2, 2);
      px(gx + 8, gy - 2, core, 2, 2);
      px(gx + 1, gy - 1, glow, 1, 2);
    } else {
      // Arcane Bard — Emerald/Gold Maestro Coat + Glowing Arcane Violin & Bow!
      // Flowing emerald-gold cape
      px(12, 19 + bob, "#124234", 8, 17);
      px(13, 20 + bob, "#1d6b52", 6, 14);
      px(12, 34 + bob, "#f2c660", 7, 1);

      // Boots
      px(18 + (stride > 0 ? 1 : 0), 35, "#2b2019", 4, 8);
      px(24 - (stride > 0 ? 1 : 0), 35, "#211812", 4, 8);
      px(18 + (stride > 0 ? 1 : 0), 36, "#f2c660", 4, 1);
      px(24 - (stride > 0 ? 1 : 0), 36, "#f2c660", 4, 1);

      // Maestro tailored coat
      px(16, 18 + bob, "#195c46", 14, 17);
      px(18, 19 + bob, "#278766", 10, 12);
      px(22, 20 + bob, "#f4e8ce", 2, 10); // cravat
      px(16, 29 + bob, "#f2c660", 14, 2); // gold belt
      px(17, 19 + bob, "#f2c660", 2, 10);
      px(27, 19 + bob, "#f2c660", 2, 10);

      // Feathered tricorn maestro hat + face
      px(18, 11 + bob, "#f2d6b6", 10, 7);
      px(20, 13 + bob, "#1b1a24", 2, 2);
      px(25, 13 + bob, "#1b1a24", 2, 2);
      px(20, 13 + bob, "#84f2ae", 1, 1);
      px(25, 13 + bob, "#84f2ae", 1, 1);
      px(14, 9 + bob, "#154f3c", 18, 4); // hat brim
      px(17, 5 + bob, "#1f6e54", 12, 5);
      px(16, 10 + bob, "#f2c660", 14, 1);
      // Bright emerald-gold feather plume
      px(28, 3 + bob, "#84f2ae", 4, 4);
      px(30, 1 + bob, "#d4ffea", 3, 3);

      // Arcane Violin & Bow (glowing emerald strings!)
      const vx = swinging ? 30 : 28;
      const vy = 19 + bob;
      px(vx + 2, vy - 2, "#6b381d", 2, 6); // scroll/neck
      px(vx, vy + 3, "#9e4f24", 6, 9); // violin body
      px(vx + 1, vy + 4, "#cf7438", 4, 7);
      px(vx + 2, vy + 4, "#84f2ae", 2, 7); // glowing emerald strings
      // Arcane bow drawn across
      if (!swinging) {
        line(vx - 3, vy + 9, vx + 11, vy + 2, "#ffe074", 2);
        line(vx - 2, vy + 10, vx + 11, vy + 3, "#84f2ae", 1);
      } else {
        line(vx - 2, vy + 2, vx + 14, vy + 12, "#84f2ae", 2);
        line(vx - 1, vy + 1, vx + 14, vy + 11, "#ffffff", 1);
      }
    }
  });
}

export function getHeroSprite(classId, frame = 0, swinging = false) {
  const key = `hero48_${classId}_${frame % 2}_${swinging ? 1 : 0}`;
  if (!cache.has(key)) cache.set(key, drawHeroFrame(classId, frame % 2, swinging));
  return cache.get(key);
}

// ============================================================================
// 3. HI-BIT 48x48 ENEMY & 64x64 BOSS SPRITES
// ============================================================================
function drawEnemyFrame(typeId, frame) {
  const isBoss = typeId.startsWith("boss_");
  const size = isBoss ? 64 : 48;
  return makePixelCanvas(size, size, ({ px, disc, line }) => {
    const bob = frame === 1 ? 2 : 0;
    const step = frame === 1 ? 2 : -1;

    if (typeId === "hound") {
      // Dark Ember Wolf-Hound (4 legs, arched back, glowing fangs & crimson eyes)
      // Tail
      line(8, 22 + bob, 14, 25 + bob, "#592622", 3);
      line(6, 20 + bob, 10, 22 + bob, "#ff6830", 2);
      // Legs
      px(14 + step, 31, "#451b18", 4, 11);
      px(20 - step, 32, "#361412", 4, 10);
      px(27 + step, 31, "#451b18", 4, 11);
      px(32 - step, 32, "#361412", 4, 10);
      // Muscular torso + ember spine spikes
      px(13, 21 + bob, "#6e2c26", 22, 12);
      px(15, 22 + bob, "#913b32", 16, 7);
      px(16, 19 + bob, "#ff7433", 3, 3);
      px(22, 18 + bob, "#ff7433", 3, 3);
      px(28, 19 + bob, "#ff7433", 3, 3);
      // Snarling wolf head
      px(31, 15 + bob, "#7a3028", 11, 11);
      px(33, 12 + bob, "#59221d", 3, 4); // ear
      px(38, 12 + bob, "#59221d", 3, 4);
      px(38, 20 + bob, "#9e4236", 6, 5); // snout
      px(36, 18 + bob, "#ffea66", 3, 2); // glowing eye
      px(37, 18 + bob, "#ffffff", 1, 1);
      px(40, 24 + bob, "#fff2e0", 1, 2); // fang
      px(42, 24 + bob, "#fff2e0", 1, 2);
    } else if (typeId === "shield") {
      // Iron Tower-Shield Sentinel
      px(17 + step, 34, "#353948", 5, 9);
      px(25 - step, 34, "#292d3a", 5, 9);
      px(16, 16 + bob, "#4e5568", 15, 19);
      px(18, 17 + bob, "#768098", 11, 10);
      px(18, 6 + bob, "#5c6478", 11, 10);
      px(20, 10 + bob, "#15131c", 7, 3);
      px(21, 11 + bob, "#ff5c4a", 5, 1); // crimson visor
      // Spear behind
      line(11, 5 + bob, 14, 34 + bob, "#7c8496", 2);
      px(9, 2 + bob, "#dce4f2", 4, 6);
      // Huge Tower Shield in front
      px(27, 14 + bob, "#3c4252", 14, 24);
      px(29, 16 + bob, "#7c869c", 10, 20);
      px(31, 18 + bob, "#a6b2c8", 6, 14);
      px(27, 14 + bob, "#d4a442", 14, 2);
      px(27, 36 + bob, "#d4a442", 14, 2);
      px(33, 21 + bob, "#ff6842", 3, 8); // ember sigil
    } else if (typeId === "acolyte") {
      // Cursed Void Acolyte
      px(15, 18 + bob, "#2c1842", 16, 23);
      px(17, 19 + bob, "#4a2870", 12, 18);
      px(15, 38 + bob, "#b06eff", 16, 2);
      px(17, 7 + bob, "#3b205c", 12, 11);
      px(19, 11 + bob, "#11091c", 8, 5);
      px(20, 12 + bob, "#d982ff", 2, 2);
      px(24, 12 + bob, "#d982ff", 2, 2);
      // Glowing Void Staff
      px(33, 10 + bob, "#4d365c", 3, 30);
      disc(34, 9 + bob, 5, "#b05eff");
      disc(34, 9 + bob, 2, "#ffffff");
    } else if (typeId === "bloat") {
      // Toxic Plague Boomer with glowing pustules
      px(15 + step, 35, "#3d4a26", 6, 8);
      px(26 - step, 35, "#313c1d", 6, 8);
      disc(24, 25 + bob, 14, "#4b5e28");
      disc(23, 23 + bob, 11, "#6b8536");
      // Glowing green toxic sacs
      disc(18, 22 + bob, 4, "#a8f244");
      disc(29, 25 + bob, 5, "#a8f244");
      disc(23, 19 + bob, 3, "#d8ff78");
      px(19, 10 + bob, "#596e2f", 10, 8);
      px(21, 13 + bob, "#d8ff66", 2, 2);
      px(25, 13 + bob, "#d8ff66", 2, 2);
    } else if (typeId === "lurker") {
      // Shadow Stalker with twin purple claws
      px(18 + step, 34, "#1a1326", 4, 9);
      px(25 - step, 34, "#130d1c", 4, 9);
      px(16, 17 + bob, "#241936", 14, 17);
      px(18, 19 + bob, "#3a2857", 10, 10);
      px(17, 7 + bob, "#211630", 12, 10);
      px(19, 11 + bob, "#f556b8", 3, 2);
      px(24, 11 + bob, "#f556b8", 3, 2);
      // Glowing shadow claws
      line(15, 24 + bob, 7, 33 + bob, "#d866ff", 2);
      line(13, 26 + bob, 6, 35 + bob, "#ff8ce0", 1);
      line(31, 24 + bob, 40, 33 + bob, "#d866ff", 2);
      line(33, 26 + bob, 41, 35 + bob, "#ff8ce0", 1);
    } else if (typeId === "brute") {
      // Armored Blood-Iron Brute with massive cleaver
      px(13 + step, 34, "#3b2323", 7, 10);
      px(26 - step, 34, "#2d1a1a", 7, 10);
      px(11, 14 + bob, "#5c2a2a", 24, 21);
      px(14, 16 + bob, "#853d3d", 18, 12);
      px(11, 14 + bob, "#7a8090", 7, 7); // spiked shoulders
      px(28, 14 + bob, "#7a8090", 7, 7);
      px(17, 5 + bob, "#4d2323", 12, 10);
      px(15, 4 + bob, "#d8d0c0", 3, 5); // horns
      px(28, 4 + bob, "#d8d0c0", 3, 5);
      px(19, 9 + bob, "#ff5242", 3, 2);
      px(24, 9 + bob, "#ff5242", 3, 2);
      // Giant Cleaver Axe
      px(36, 4 + bob, "#634028", 3, 32);
      px(38, 6 + bob, "#a4aebf", 8, 14);
      px(44, 7 + bob, "#ff6852", 2, 12);
    } else if (typeId === "boss_drakeguard") {
      // ASHEN DRAKEGUARD (64x64) — Winged Dragon Knight with Blazing Greatsword!
      // Dragon wings
      line(18, 22 + bob, 3, 10 + bob, "#6e1c16", 5);
      line(18, 26 + bob, 5, 22 + bob, "#8f261d", 4);
      line(44, 22 + bob, 59, 10 + bob, "#6e1c16", 5);
      line(44, 26 + bob, 57, 22 + bob, "#8f261d", 4);
      px(6, 13 + bob, "#c43e25", 10, 9);
      px(46, 13 + bob, "#c43e25", 10, 9);
      // Armored legs
      px(21 + step, 45, "#362222", 7, 13);
      px(35 - step, 45, "#2b1a1a", 7, 13);
      px(21 + step, 54, "#e2a43c", 7, 3);
      px(35 - step, 54, "#e2a43c", 7, 3);
      // Heavy crimson-obsidian drake plate
      px(18, 20 + bob, "#4d1a1a", 28, 26);
      px(21, 22 + bob, "#7d2824", 22, 17);
      px(27, 24 + bob, "#ff9638", 10, 8); // furnace core
      px(29, 26 + bob, "#fff0a8", 6, 4);
      // Horned Dragon Helm
      px(23, 8 + bob, "#5c201e", 18, 13);
      px(18, 4 + bob, "#e2b44c", 6, 6);
      px(40, 4 + bob, "#e2b44c", 6, 6);
      px(26, 14 + bob, "#ffe066", 4, 3);
      px(34, 14 + bob, "#ffe066", 4, 3);
      // Blazing Flame Greatsword
      px(49, 4 + bob, "#ff7828", 6, 36);
      px(51, 6 + bob, "#fff2a8", 2, 32);
      px(44, 38 + bob, "#e2b44c", 16, 4);
    } else if (typeId === "boss_pendulum") {
      // PENDULUM WARDEN (64x64) — Golden Clockwork Titan with Scythe
      px(22 + step, 46, "#453a2a", 7, 12);
      px(35 - step, 46, "#362d20", 7, 12);
      px(18, 20 + bob, "#635236", 28, 27);
      px(21, 22 + bob, "#9e8250", 22, 20);
      // Glowing Clock Face on Chest
      disc(32, 31 + bob, 8, "#211a14");
      disc(32, 31 + bob, 6, "#f2d27a");
      line(32, 31 + bob, 32, 26 + bob, "#1a1310", 2);
      line(32, 31 + bob, 36, 31 + bob, "#ff6842", 2);
      // Crowned Clockwork Head
      px(24, 7 + bob, "#8a7042", 16, 13);
      px(22, 4 + bob, "#ffe074", 20, 4);
      px(27, 12 + bob, "#70e8ff", 10, 3);
      // Chrono Scythe
      px(49, 6 + bob, "#b8964c", 3, 46);
      line(49, 8 + bob, 60, 18 + bob, "#70e8ff", 4);
      line(48, 10 + bob, 58, 20 + bob, "#ffffff", 2);
    } else if (typeId === "boss_sunken") {
      // SUNKEN SOVEREIGN (64x64) — Abyssal Sea King
      px(14, 24 + bob, "#163d4a", 36, 28);
      px(18, 22 + bob, "#24667a", 28, 24);
      // Tentacles
      line(14, 42 + bob, 5, 55, "#1b4d5c", 5);
      line(22, 46 + bob, 16, 58, "#297387", 5);
      line(42, 46 + bob, 48, 58, "#297387", 5);
      line(50, 42 + bob, 58, 55, "#1b4d5c", 5);
      // Coral Crown & Glowing Abyssal Eyes
      px(23, 8 + bob, "#2a788c", 18, 14);
      px(20, 3 + bob, "#70f0ff", 4, 7);
      px(30, 2 + bob, "#70f0ff", 4, 8);
      px(40, 3 + bob, "#70f0ff", 4, 7);
      px(26, 14 + bob, "#88f7ff", 4, 3);
      px(34, 14 + bob, "#88f7ff", 4, 3);
      // Abyssal Trident
      px(52, 6 + bob, "#5ce6ff", 3, 44);
      px(47, 4 + bob, "#9ef7ff", 13, 4);
      px(47, 1 + bob, "#ffffff", 2, 6);
      px(52, 0 + bob, "#ffffff", 3, 7);
      px(58, 1 + bob, "#ffffff", 2, 6);
    } else {
      // MOTHER OF NIGHT (64x64) — Final Eclipse Empress
      // Giant Bat-Demon Wings
      line(20, 22 + bob, 2, 8 + bob, "#3b124d", 6);
      line(18, 28 + bob, 4, 36 + bob, "#5e1d7a", 5);
      line(44, 22 + bob, 61, 8 + bob, "#3b124d", 6);
      line(46, 28 + bob, 60, 36 + bob, "#5e1d7a", 5);
      px(7, 13 + bob, "#7a269e", 12, 16);
      px(45, 13 + bob, "#7a269e", 12, 16);
      // Royal Void Gown
      px(19, 20 + bob, "#2d0e3b", 26, 36);
      px(22, 22 + bob, "#521a6e", 20, 30);
      px(29, 24 + bob, "#ff64d8", 6, 22);
      // Horned Eclipse Halo & Crown
      disc(32, 11 + bob, 10, "#ff4ec4");
      disc(32, 11 + bob, 7, "#1a0824");
      px(25, 10 + bob, "#3b124d", 14, 11);
      px(27, 14 + bob, "#ff99e6", 3, 3);
      px(34, 14 + bob, "#ff99e6", 3, 3);
      px(28, 14 + bob, "#ffffff", 1, 1);
      px(35, 14 + bob, "#ffffff", 1, 1);
    }
  });
}

export function getEnemySprite(typeId, frame = 0) {
  const key = `enemy48_${typeId}_${frame % 2}`;
  if (!cache.has(key)) cache.set(key, drawEnemyFrame(typeId, frame % 2));
  return cache.get(key);
}

// ============================================================================
// 4. HI-BIT DIORAMA PROPS (Ember Brazier, Gothic Lamps, Cursed Spawner Obelisks)
// ============================================================================
export function getBrazierSprite(frame = 0) {
  const f = frame % 3;
  const key = `prop_brazier_${f}`;
  if (cache.has(key)) return cache.get(key);

  const c = makePixelCanvas(36, 44, ({ px, disc }) => {
    // Stone base pedestal
    px(8, 34, "#302c3c", 20, 7);
    px(10, 33, "#494359", 16, 4);
    // Iron ribbed fire barrel / brazier
    px(10, 21, "#3b231c", 16, 14);
    px(12, 22, "#5c3426", 12, 12);
    px(10, 23, "#261816", 16, 2); // iron bands
    px(10, 30, "#261816", 16, 2);
    // Glowing ember slits inside barrel
    px(14, 25, "#ff7828", 2, 5);
    px(18, 25, "#ffae38", 2, 5);
    px(22, 25, "#ff7828", 2, 5);
    // Roaring 3-frame pixel fire!
    const sway = f === 0 ? 0 : f === 1 ? -2 : 2;
    disc(18, 19, 8, "#e6481c");
    disc(18 + sway * 0.5, 16, 6, "#ff8c24");
    disc(18 + sway, 13, 4, "#ffd84d");
    px(17 + sway, 7 + (f === 1 ? 1 : 0), "#ff9933", 3, 5);
    px(18 + sway, 10, "#fff8cc", 2, 6);
    // Floating sparks
    px(13 - sway, 5 + f * 2, "#ffe066", 2, 2);
    px(23 + sway, 4 + (2 - f) * 2, "#ff9438", 2, 2);
  });
  cache.set(key, c);
  return c;
}

export function getLampSprite(flipX = false) {
  const key = `prop_lamp_${flipX ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);

  const c = makePixelCanvas(28, 48, ({ px }) => {
    const dir = flipX ? -1 : 1;
    const poleX = flipX ? 18 : 8;
    // Pedestal base
    px(poleX - 3, 40, "#383447", 9, 6);
    px(poleX - 2, 39, "#544f69", 7, 3);
    // Tall gothic iron post
    px(poleX, 9, "#2d2a3a", 3, 31);
    px(poleX + 1, 9, "#4e4963", 1, 31);
    // Curved arm
    px(flipX ? poleX - 8 : poleX, 7, "#3a364a", 11, 3);
    px(flipX ? poleX - 8 : poleX + 8, 9, "#3a364a", 3, 3);
    // Glowing lantern housing
    const lx = flipX ? poleX - 10 : poleX + 6;
    px(lx, 11, "#2a2638", 7, 8);
    px(lx + 1, 12, "#ffdf82", 5, 6);
    px(lx + 2, 13, "#fff9dc", 3, 4);
    px(lx - 1, 10, "#4b455e", 9, 2);
    void dir;
  });
  cache.set(key, c);
  return c;
}

export function getObeliskSprite(accent = "#c85cff") {
  const key = `prop_obelisk_${accent}`;
  if (cache.has(key)) return cache.get(key);

  const c = makePixelCanvas(54, 58, ({ px, disc }) => {
    // Cracked stone altar base + fleshy/cursed corruption mound (matching reference diorama!)
    disc(27, 41, 18, "#30283d");
    disc(27, 39, 15, "#4a3854");
    disc(21, 41, 9, "#6e324a");
    disc(33, 42, 8, "#5c2b46");
    // Glowing cursed pustules / ember nodes on the mound
    disc(18, 42, 4, "#e6a832");
    disc(18, 41, 2, "#fff2a8");
    disc(34, 43, 4, "#e6a832");
    disc(34, 42, 2, "#fff2a8");
    disc(27, 45, 3, accent);

    // Tall carved stone monolith / spawner pillar rising from the mound
    px(21, 10, "#2b2538", 12, 32);
    px(23, 12, "#453d59", 8, 28);
    px(22, 8, "#5c5275", 10, 4);
    px(24, 5, "#786c96", 6, 4);
    // Glowing runic crystal core embedded in pillar
    px(25, 14, accent, 4, 14);
    px(26, 15, "#ffffff", 2, 10);
    px(24, 19, accent, 6, 4);
  });
  cache.set(key, c);
  return c;
}
