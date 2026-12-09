// 100% Code-Drawn Procedural Pixel-Art Sprite Engine for Project Ember (Isometric 2.5D Diorama)
// Renders crisp nearest-neighbor pixel art onto cached offscreen canvases for 60 FPS mobile performance.

function makePixelCanvas(w, h, drawFn) {
  const inner = document.createElement("canvas");
  inner.width = w;
  inner.height = h;
  const ig = inner.getContext("2d");
  ig.imageSmoothingEnabled = false;
  const px = (x, y, col, rw = 1, rh = 1) => {
    ig.fillStyle = col;
    ig.fillRect(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh));
  };
  drawFn(px, ig, w, h);

  // Add crisp 1px dark outline pass so every pixel character pops off dark stone tiles!
  const out = document.createElement("canvas");
  out.width = w + 2;
  out.height = h + 2;
  const g = out.getContext("2d");
  g.imageSmoothingEnabled = false;
  const src = ig.getImageData(0, 0, w, h).data;
  g.fillStyle = "#0b0910";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[(y * w + x) * 4 + 3] > 20) {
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

const cache = new Map();

function drawHeroFrame(classId, frame, swinging) {
  return makePixelCanvas(26, 26, (px) => {
    const bob = frame === 1 ? 1 : 0;
    const legL = frame === 1 ? 1 : 0;
    const legR = frame === 1 ? 0 : 1;

    // Grounded dark outline & silhouette helper
    if (classId === "oath_knight") {
      // Flowing crimson-gold cape
      px(7, 10 + bob, "#5e1c24", 4, 10);
      px(6, 13 + bob, "#441219", 2, 7);
      // Boots & armored legs
      px(9, 19 + legL, "#3d404c", 3, 4);
      px(13, 19 + legR, "#3d404c", 3, 4);
      px(9, 22 + legL, "#c99a3c", 3, 1);
      px(13, 22 + legR, "#c99a3c", 3, 1);
      // Steel breastplate + antique gold trim
      px(8, 10 + bob, "#7d8494", 9, 9);
      px(9, 11 + bob, "#a4acb8", 7, 4);
      px(8, 10 + bob, "#e2b44c", 9, 1);
      px(12, 11 + bob, "#f5d478", 1, 7); // Oath cross
      px(10, 13 + bob, "#f5d478", 5, 1);
      // Greathelm + golden visor slit
      px(9, 3 + bob, "#9098a8", 7, 7);
      px(10, 2 + bob, "#e2b44c", 5, 1);
      px(10, 6 + bob, "#1b1a22", 5, 2);
      px(11, 6 + bob, "#ffd86b", 3, 1);
      // Oath Greatsword (vertical ready or slashed forward!)
      if (!swinging) {
        px(18, 2 + bob, "#c4cbd8", 2, 12);
        px(19, 3 + bob, "#ffe074", 1, 8); // golden rune fuller
        px(16, 13 + bob, "#e2b44c", 6, 2); // crossguard
        px(18, 15 + bob, "#5a3826", 2, 3); // grip
        px(18, 18 + bob, "#e2b44c", 2, 2); // pommel
      } else {
        px(15, 11 + bob, "#e2b44c", 2, 5);
        px(17, 12 + bob, "#d4dbe8", 9, 3);
        px(18, 13 + bob, "#ffe074", 6, 1);
      }
    } else if (classId === "blade_dancer") {
      // Flowing violet scarf
      px(5, 9 + bob, "#9e48c8", 4, 3);
      px(4, 11 + bob, "#6e2e94", 3, 5);
      // Swift boots
      px(10, 19 + legL, "#281e30", 2, 4);
      px(13, 19 + legR, "#281e30", 2, 4);
      // Slim obsidian-plum tunic + silver trim
      px(9, 10 + bob, "#362844", 7, 9);
      px(10, 11 + bob, "#4d3862", 5, 4);
      px(9, 15 + bob, "#f56ecd", 7, 1); // magenta sash
      // Hooded dancer head + glowing eyes
      px(9, 4 + bob, "#30233d", 7, 6);
      px(10, 3 + bob, "#b996d2", 5, 1);
      px(11, 6 + bob, "#f56ecd", 1, 1);
      px(14, 6 + bob, "#f56ecd", 1, 1);
      // Twin Crescent Daggers (neon magenta edge!)
      if (!swinging) {
        px(5, 14 + bob, "#302a3c", 3, 5);
        px(4, 15 + bob, "#ff74d8", 1, 4);
        px(17, 12 + bob, "#302a3c", 3, 6);
        px(20, 13 + bob, "#ff74d8", 1, 5);
      } else {
        px(16, 11 + bob, "#302a3c", 8, 2);
        px(17, 10 + bob, "#ff74d8", 7, 1);
        px(15, 15 + bob, "#ff74d8", 8, 1);
      }
    } else if (classId === "pyromancer" || classId === "cryomancer") {
      const isIce = classId === "cryomancer";
      const robe = isIce ? "#213f6b" : "#7c231c";
      const robeHi = isIce ? "#34649c" : "#ad3628";
      const trim = isIce ? "#c9dce8" : "#dfa23a";
      const glow = isIce ? "#70e0ff" : "#ff9438";
      const core = isIce ? "#e0fbff" : "#fff1a8";

      // Robe skirt & boots
      px(8, 11 + bob, robe, 9, 11);
      px(9, 12 + bob, robeHi, 7, 6);
      px(8, 20 + bob, trim, 9, 1);
      px(12, 11 + bob, trim, 1, 10);
      // Wizard hood/hat
      px(9, 4 + bob, robe, 7, 7);
      px(8, 5 + bob, robeHi, 9, 2);
      px(10, 2 + bob, robeHi, 5, 3);
      px(10, 7 + bob, "#15121c", 5, 2);
      px(11, 7 + bob, glow, 1, 1);
      px(13, 7 + bob, glow, 1, 1);
      // Floating Orbiting Grimoire (both hands free!)
      const gx = swinging ? 20 : 19;
      const gy = 6 + (frame === 1 ? -1 : 1);
      px(gx - 1, gy, robe, 6, 5);
      px(gx, gy + 1, "#e8dec4", 4, 3);
      px(gx + 1, gy + 1, glow, 2, 2);
      px(gx + 1, gy + 1, core, 1, 1);
      // Casting hand spark
      if (swinging) {
        px(17, 13, glow, 3, 3);
        px(18, 14, core, 1, 1);
      }
    } else {
      // Arcane Bard: emerald-gold virtuoso coat + rosewood violin + glowing bow
      px(9, 19 + legL, "#2a1e18", 2, 4);
      px(13, 19 + legR, "#2a1e18", 2, 4);
      px(8, 10 + bob, "#234a3c", 9, 9);
      px(9, 11 + bob, "#316854", 7, 5);
      px(8, 10 + bob, "#e8be58", 9, 1);
      px(12, 11 + bob, "#e8be58", 1, 8);
      // Feathered bard hat
      px(9, 4 + bob, "#e8c8a4", 7, 6);
      px(8, 3 + bob, "#1f4236", 9, 2);
      px(10, 1 + bob, "#2c5e4b", 5, 2);
      px(15, 0 + bob, "#9af7be", 2, 3); // emerald plume
      px(11, 6 + bob, "#18181f", 1, 1);
      px(14, 6 + bob, "#18181f", 1, 1);
      // Rosewood Violin (left) & Glowing Emerald Bow (right)
      px(4, 11 + bob, "#843a1c", 4, 6);
      px(5, 10 + bob, "#e8be58", 2, 1);
      px(5, 12 + bob, "#9af7be", 2, 4); // glowing strings
      px(17, swinging ? 10 + bob : 12 + bob, "#843a1c", 7, 1);
      px(17, swinging ? 11 + bob : 13 + bob, "#b4ffe0", 7, 1); // bow hair
    }
  });
}

function drawEnemyFrame(kind, frame, elite = false) {
  const size = kind === "boss" ? 36 : kind === "brute" ? 28 : 24;
  return makePixelCanvas(size, size, (px) => {
    const bob = frame === 1 ? 1 : 0;
    const cx = Math.floor(size / 2);

    if (kind === "boss") {
      // Imposing Zone Boss (crowned dark colossus with glowing core & halberd)
      px(cx - 10, 10 + bob, "#3a1622", 20, 18); // cape
      px(cx - 7, 12 + bob, "#524a5e", 14, 14); // heavy plate
      px(cx - 6, 13 + bob, "#70667e", 12, 6);
      px(cx - 2, 15 + bob, "#ff5e3a", 4, 5); // burning ember core
      px(cx - 1, 16 + bob, "#ffe680", 2, 3);
      // Horned Crown Head
      px(cx - 5, 4 + bob, "#2c2633", 10, 8);
      px(cx - 8, 2 + bob, "#e8b448", 3, 5); // left horn
      px(cx + 5, 2 + bob, "#e8b448", 3, 5); // right horn
      px(cx - 3, 7 + bob, "#ff4c4c", 2, 2); // eyes
      px(cx + 1, 7 + bob, "#ff4c4c", 2, 2);
      // Giant Halberd
      px(cx + 9, 3 + bob, "#c8ccd8", 2, 24);
      px(cx + 11, 5 + bob, "#ff7b47", 5, 7);
      px(cx + 12, 6 + bob, "#ffe484", 3, 4);
      // Heavy boots
      px(cx - 6, 26, "#26222c", 4, 6);
      px(cx + 2, 26, "#26222c", 4, 6);
      return;
    }

    if (kind === "grunt") {
      px(cx - 4, 10 + bob, "#4e4954", 8, 9);
      px(cx - 3, 5 + bob, "#6d6674", 6, 5);
      px(cx - 2, 7 + bob, elite ? "#ffd659" : "#ff5a47", 1, 1);
      px(cx + 1, 7 + bob, elite ? "#ffd659" : "#ff5a47", 1, 1);
      px(cx - 3, 19, "#2d2a33", 2, 3);
      px(cx + 1, 19, "#2d2a33", 2, 3);
      px(cx + 4, 9 + bob, "#9da3b0", 2, 8); // rusty blade
    } else if (kind === "hound") {
      // Quadruped crimson-ash hound
      px(cx - 6, 13 + bob, "#5e2b30", 12, 6);
      px(cx - 5, 14 + bob, "#8a3c42", 9, 3);
      px(cx + 4, 11 + bob, "#6e3238", 5, 5); // snout
      px(cx + 6, 12 + bob, "#ffae42", 2, 1); // eye
      px(cx - 5, 19, "#36181c", 2, 3);
      px(cx + 3, 19, "#36181c", 2, 3);
    } else if (kind === "shield") {
      px(cx - 5, 9 + bob, "#444a5c", 10, 10);
      px(cx - 3, 4 + bob, "#5a6278", 6, 5);
      px(cx - 2, 6 + bob, "#82d8ff", 4, 1);
      // Big Tower Shield in front
      px(cx + 3, 9 + bob, "#7a849c", 5, 11);
      px(cx + 4, 10 + bob, "#d4a64a", 3, 9);
      px(cx + 5, 12 + bob, "#2a2e3a", 1, 5);
      px(cx - 4, 19, "#282c38", 3, 3);
      px(cx + 1, 19, "#282c38", 3, 3);
    } else if (kind === "acolyte") {
      px(cx - 4, 10 + bob, "#3b2048", 8, 11);
      px(cx - 3, 4 + bob, "#4e2a60", 6, 6);
      px(cx - 2, 7 + bob, "#d47aff", 1, 1);
      px(cx + 1, 7 + bob, "#d47aff", 1, 1);
      px(cx + 5, 6 + bob, "#725134", 1, 14); // staff
      px(cx + 4, 4 + bob, "#e480ff", 3, 3); // orb
    } else {
      // Hollow Brute
      px(cx - 7, 9 + bob, "#4c3f3d", 14, 12);
      px(cx - 6, 10 + bob, "#6b5954", 12, 5);
      px(cx - 4, 4 + bob, "#3d3332", 8, 6);
      px(cx - 2, 6 + bob, "#ff7847", 4, 1);
      px(cx + 7, 7 + bob, "#7c808c", 4, 14); // giant club
      px(cx - 5, 21, "#2a2322", 4, 4);
      px(cx + 1, 21, "#2a2322", 4, 4);
    }
    if (elite) {
      // Golden elite crown glint
      px(cx - 2, 1 + bob, "#ffd85e", 5, 2);
      px(cx, 0 + bob, "#fff5b8", 1, 2);
    }
  });
}

export function getHeroSprite(classId, frame = 0, swinging = false) {
  const key = `hero_${classId}_${frame ? 1 : 0}_${swinging ? 1 : 0}`;
  if (!cache.has(key)) cache.set(key, drawHeroFrame(classId, frame ? 1 : 0, swinging));
  return cache.get(key);
}

export function getEnemySprite(kind, frame = 0, elite = false) {
  const key = `enemy_${kind}_${frame ? 1 : 0}_${elite ? 1 : 0}`;
  if (!cache.has(key)) cache.set(key, drawEnemyFrame(kind, frame ? 1 : 0, elite));
  return cache.get(key);
}
