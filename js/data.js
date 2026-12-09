// Project Ember — Web/Mobile Isometric Edition: Core Game Data
// Ported from roblox/src/shared/ (5 Classes, 4 Biomes, Enemies/Bosses, 6 Sets, 6 Duos, Cards, Keywords, Ember Heat)

export const RANK_MULTS = [1.0, 1.45, 1.9, 2.35, 2.8];
export const MAX_RANK = 5;

export const CLASSES = {
  oath_knight: {
    id: "oath_knight",
    short: "อัศวิน",
    name: "อัศวินคำสาบาน",
    en: "Oath Knight",
    role: "แทงก์แนวหน้า · แพรี่ & คำสาบาน",
    color: "#f2c660",
    hp: 140,
    speed: 4.3,
    stamina: 100,
    rollCost: 22,
    atkDmg: 22,
    atkRange: 2.35,
    atkCd: 0.38,
    heavyDmg: 44,
    heavyCd: 0.85,
    qName: "Sacred Vow",
    qCd: 9,
    rName: "Sacred Duel",
    rCd: 22,
    resourceName: "Oath",
    resourceMax: 5,
    desc: "ดาบใหญ่หนักแน่น กดแพรี่ [F] เก็บสแต็ก Oath เต็มแล้วตีหนักระเบิดดาเมจ x2.2",
  },
  blade_dancer: {
    id: "blade_dancer",
    short: "นักรำดาบ",
    name: "นักรำดาบเงา",
    en: "Blade Dancer",
    role: "แอสซาซิน · จังหวะ 140 BPM & เงา",
    color: "#da80ff",
    hp: 95,
    speed: 5.5,
    stamina: 130,
    rollCost: 14,
    atkDmg: 16,
    atkRange: 1.95,
    atkCd: 0.24,
    heavyDmg: 34,
    heavyCd: 0.65,
    qName: "Tempo Step",
    qCd: 5.5,
    rName: "Thousand Step",
    rCd: 18,
    resourceName: "Rhythm",
    resourceMax: 10,
    desc: "มีดคู่ความเร็วสูง ตีตรงจังหวะเก็บ Rhythm + พุ่งผ่านศัตรูปล่อยพายุฟันเงา",
  },
  pyromancer: {
    id: "pyromancer",
    short: "เวทย์ไฟ",
    name: "จอมเวทย์เพลิง",
    en: "Pyromancer",
    role: "ระยะไกล · เผาไหม้ & ระเบิดธาตุ",
    color: "#ff803e",
    hp: 100,
    speed: 4.7,
    stamina: 100,
    rollCost: 22,
    atkDmg: 20,
    atkRange: 6.5,
    atkCd: 0.42,
    heavyDmg: 48,
    heavyCd: 3.2,
    qName: "Channel Mana",
    qCd: 1.5,
    rName: "Cosmic Triad",
    rCd: 24,
    resourceName: "Mana",
    resourceMax: 100,
    desc: "คัมภีร์เพลิงลอย ยิงลูกไฟเผาไหม้ + เรียกอุกกาบาต กด Q ชาร์จมานา!",
  },
  cryomancer: {
    id: "cryomancer",
    short: "เวทย์น้ำแข็ง",
    name: "จอมเวทย์เหมันต์",
    en: "Cryomancer",
    role: "คุมฝูงชน · แช่แข็ง & แตกสลาย",
    color: "#70d4ff",
    hp: 100,
    speed: 4.7,
    stamina: 100,
    rollCost: 22,
    atkDmg: 18,
    atkRange: 6.5,
    atkCd: 0.4,
    heavyDmg: 42,
    heavyCd: 2.8,
    qName: "Channel Mana",
    qCd: 1.5,
    rName: "Cosmic Triad",
    rCd: 24,
    resourceName: "Mana",
    resourceMax: 100,
    desc: "คัมภีร์น้ำแข็งลอย ยิงผลึกแช่แข็งศัตรู + หอกน้ำแข็งทะลุแนวทุบ Shatter!",
  },
  bard_violin: {
    id: "bard_violin",
    short: "กวีไวโอลิน",
    name: "กวีไวโอลินเวทย์",
    en: "Arcane Bard",
    role: "สูตร 4 โน้ต (△ □ ○) · เกจ Melody 0–8",
    color: "#84f2ae",
    hp: 92,
    speed: 4.9,
    stamina: 110,
    rollCost: 20,
    atkDmg: 17,
    atkRange: 5.5,
    atkCd: 0.3,
    heavyDmg: 28,
    heavyCd: 0.42,
    qName: "โน้ต ○",
    qCd: 0.45,
    rName: "โน้ต □",
    rCd: 0.42,
    resourceName: "Melody",
    resourceMax: 8,
    desc: "กด △(ตีเบา) □(ตีหนัก) ○(Q) ครบ 4 โน้ต: △△△□ Cadence · △□△□ Staccato · ○△○△ Ballad · ○□○□ Lullaby · □○○□ Requiem · ○○○○ Concert!",
  },
};

export const CLASS_ORDER = ["oath_knight", "blade_dancer", "pyromancer", "cryomancer", "bard_violin"];

export const BIOMES = [
  {
    act: 1,
    name: "ป่ากลวง (Hollow Wood)",
    tileA: "#2a2730",
    tileB: "#24212a",
    edge: "#17141c",
    accent: "#4a5e42",
    torchColor: "rgba(255, 148, 56, 0.34)",
    boss: "ashen_drakeguard",
    bossName: "Ashen Drakeguard",
  },
  {
    act: 2,
    name: "เหมันต์เงียบงัน (Silent Frost)",
    tileA: "#252f3d",
    tileB: "#1f2835",
    edge: "#121822",
    accent: "#6aa8d6",
    torchColor: "rgba(110, 210, 255, 0.32)",
    boss: "pendulum_warden",
    bossName: "Pendulum Warden",
  },
  {
    act: 3,
    name: "บึงโลหิต (Crimson Mire)",
    tileA: "#332229",
    tileB: "#2b1c22",
    edge: "#1a1014",
    accent: "#9e3c46",
    torchColor: "rgba(255, 86, 72, 0.34)",
    boss: "sunken_sovereign",
    bossName: "Sunken Sovereign",
  },
  {
    act: 4,
    name: "ปราสาทมอร์โรว์ (Castle Morrow)",
    tileA: "#2d2836",
    tileB: "#26222e",
    edge: "#15121b",
    accent: "#d4a64a",
    torchColor: "rgba(255, 200, 96, 0.36)",
    boss: "mother_of_night",
    bossName: "Mother of Night",
  },
];

export const ENEMIES = {
  grunt: { name: "Ash Grunt", hp: 58, dmg: 12, speed: 2.1, range: 1.35, windup: 0.45, cd: 1.3, gold: 8, xp: 16, radius: 0.48, sprite: "grunt" },
  hound: { name: "Bloat Hound", hp: 44, dmg: 14, speed: 3.1, range: 1.25, windup: 0.32, cd: 1.05, gold: 9, xp: 18, radius: 0.44, sprite: "hound" },
  shield: { name: "Shield Knight", hp: 96, dmg: 16, speed: 1.7, range: 1.55, windup: 0.58, cd: 1.6, gold: 14, xp: 26, radius: 0.54, sprite: "shield", frontalGuard: true },
  acolyte: { name: "Cult Acolyte", hp: 50, dmg: 13, speed: 1.9, range: 5.2, windup: 0.62, cd: 1.9, gold: 12, xp: 22, radius: 0.46, sprite: "acolyte", ranged: true },
  brute: { name: "Hollow Brute", hp: 130, dmg: 22, speed: 1.5, range: 1.8, windup: 0.72, cd: 2.0, gold: 18, xp: 34, radius: 0.62, sprite: "brute" },
  boss: { name: "Zone Boss", hp: 460, dmg: 26, speed: 2.2, range: 2.1, windup: 0.72, cd: 1.65, gold: 75, xp: 110, radius: 0.82, sprite: "boss", boss: true },
};

export const SETS = {
  blood: { name: "เซตโลหิต", color: "#f55c68", b2: "ดูดเลือด +4%", b4: "HP < 35%: ดาเมจ +40% + ระเบิดเลือด" },
  iron: { name: "เซตเหล็กกล้า", color: "#b2b8c7", b2: "รับดาเมจ -8%", b4: "HP > 50%: ไม่ติดชะงัก + เกราะสะท้อน" },
  gale: { name: "เซตสายลม", color: "#66e6d9", b2: "วิ่งเร็ว +10%", b4: "กลิ้งทุกครั้งที่ 3 ฟรี + เร่งความเร็ว" },
  shadow: { name: "เซตเงา", color: "#c878ff", b2: "อมตะตอนกลิ้ง +25%", b4: "กลิ้งระเบิดเงา + On-Hit ถัดไป +60%" },
  fortune: { name: "เซตโชคลาภ", color: "#ffd959", b2: "ทอง +25%", b4: "ทุก 5 On-Hit: ระเบิดเหรียญ +6g" },
  arcane: { name: "เซตเวทมนตร์", color: "#76b8ff", b2: "ลด CD สกิล -12%", b4: "กด Q เรียกสายฟ้าช็อตศัตรูใกล้สุด" },
};

export const DUOS = [
  { id: "blood_shadow", a: "blood", b: "shadow", name: "Crimson Phantom", desc: "ตีหลังกลิ้ง 2 วิ ดูดเลือด 12%" },
  { id: "arcane_gale", a: "arcane", b: "gale", name: "Storm Strider", desc: "กลิ้งช็อตสายฟ้าใส่ศัตรู 2 ตัว" },
  { id: "iron_blood", a: "iron", b: "blood", name: "Juggernaut", desc: "โดนตี/แพรี่ ปล่อยคลื่นเลือดรอบตัว" },
  { id: "fortune_arcane", a: "fortune", b: "arcane", name: "Alchemist", desc: "เก็บทองลด CD สกิล Q/R -0.35s" },
  { id: "shadow_gale", a: "shadow", b: "gale", name: "Phantom Gale", desc: "กลิ้งทิ้งร่างเงาระเบิดใน 0.5s" },
  { id: "iron_fortune", a: "iron", b: "fortune", name: "Gilded Bulwark", desc: "ทองทุก 35g ลดดาเมจที่รับ -1% (สูงสุด 25%)" },
];

export const KEYWORDS = [
  { key: "On-Hit", color: "#82e8ff", desc: "ติดเมื่อโจมตีโดนโดยตรง (ไม่วนลูปจากสกิลรอง)" },
  { key: "เผาไหม้", color: "#ff8642", desc: "ติดไฟทำดาเมจต่อเนื่อง (ผสมน้ำแข็ง=Melt / ช็อต=Overload)" },
  { key: "แช่แข็ง", color: "#76d4ff", desc: "หน่วงความเร็วและแช่แข็งหยุดนิ่ง (ตีหนัก=Shatter)" },
  { key: "เลือดไหล", color: "#f55c68", desc: "สะสมครบเกจระเบิดดาเมจ % เลือด" },
  { key: "ช็อต", color: "#ffe060", desc: "ไฟฟ้าชิ่ง + ทำปฏิกิริยา Overload / Superconduct" },
  { key: "ดูดเลือด", color: "#7ae892", desc: "ฟื้น HP ตามดาเมจที่ทำได้" },
  { key: "แพรี่", color: "#ffda78", desc: "กด [F] จังหวะศัตรูฟาดเพื่อปัดสวนและสะท้อน" },
  { key: "กลิ้ง", color: "#74e8d6", desc: "พุ่งหลบพร้อมช่วงอมตะ (i-frame)" },
];

export const CARDS = [
  // General Augments across all 6 Sets
  { id: "vampiric_edge", name: "คมเขี้ยวโลหิต", set: "blood", tier: "silver", who: "all", desc: "ดูดเลือด +3% จากดาเมจที่ทำ" },
  { id: "bleeding_edge", name: "คมมีดเลือดไหล", set: "blood", tier: "silver", who: "all", desc: "On-Hit: โอกาส 25% แปะ เลือดไหล" },
  { id: "bloodlust", name: "กระหายเลือด", set: "blood", tier: "gold", who: "all", desc: "ฆ่าศัตรู ฟื้นเลือด 6% Max HP" },
  { id: "berserker_soul", name: "วิญญาณเบอร์เซิร์ก", set: "blood", tier: "prismatic", who: "all", desc: "HP ยิ่งน้อยยิ่งแรง (+4% ต่อทุก 10% ที่หาย)" },

  { id: "thick_skin", name: "เกราะเหล็กหนา", set: "iron", tier: "silver", who: "all", desc: "ลดดาเมจที่ได้รับ -10%" },
  { id: "iron_will", name: "จิตใจเหล็กกล้า", set: "iron", tier: "silver", who: "all", desc: "Max HP +15%" },
  { id: "thorns", name: "เกราะหนามสะท้อน", set: "iron", tier: "gold", who: "all", desc: "สะท้อนดาเมจระยะประชิด 35%" },
  { id: "second_chance", name: "โอกาสครั้งที่สอง", set: "iron", tier: "prismatic", who: "all", desc: "กันตายเหลือ 1 HP + อมตะ 1.5s (1 ครั้ง/ด่าน)" },

  { id: "quick_hands", name: "มือไวดุจลม", set: "gale", tier: "silver", who: "all", desc: "โจมตีเร็วขึ้น +14%" },
  { id: "pathfinder", name: "ย่างก้าววายุ", set: "gale", tier: "silver", who: "all", desc: "วิ่งเร็วขึ้น +12% + ฟื้น Stamina +25%" },
  { id: "whirlwind", name: "พายุกลิ้งฟาด", set: "gale", tier: "gold", who: "all", desc: "กลิ้ง ผ่านศัตรูทำดาเมจพายุรอบตัว" },
  { id: "tempest", name: "รอยพายุสายฟ้า", set: "gale", tier: "prismatic", who: "all", desc: "กลิ้ง ทิ้งสายฟ้า ช็อต ศัตรูด้านหลัง" },

  { id: "first_blood", name: "หยดเลือดแรก", set: "shadow", tier: "silver", who: "all", desc: "ดาเมจ +20% ใส่ศัตรูที่เลือดเต็ม" },
  { id: "battle_rhythm", name: "จังหวะสังหาร", set: "shadow", tier: "silver", who: "all", desc: "ทุก 4 On-Hit: ดาเมจ +25% + ติด ช็อต" },
  { id: "ghost_step", name: "ก้าววิญญาณ", set: "shadow", tier: "gold", who: "all", desc: "กลิ้ง หลบพ้นการตี: On-Hit ถัดไปแรง x2" },
  { id: "cull_the_weak", name: "ประหารผู้อ่อนแอ", set: "shadow", tier: "gold", who: "all", desc: "มอนธรรมดาเลือดต่ำกว่า 12% ตายทันที" },

  { id: "scavenger", name: "นักล่าขุมทรัพย์", set: "fortune", tier: "silver", who: "all", desc: "ได้รับทอง +30% จากมอนและหีบ" },
  { id: "deep_flask", name: "ขวดยาลึกพิเศษ", set: "fortune", tier: "silver", who: "all", desc: "ขวดยา +1 ชาร์จ + ฮีลแรงขึ้น +15%" },
  { id: "hunters_mark", name: "ตราล่าบอส", set: "fortune", tier: "gold", who: "all", desc: "ดาเมจ +22% ใส่ Elite และ บอส" },
  { id: "glass_cannon", name: "ปืนใหญ่แก้ว", set: "fortune", tier: "prismatic", who: "all", desc: "ดาเมจ +75% · แต่รับดาเมจแรงขึ้น +45%" },

  { id: "ember_touch", name: "สัมผัสเปลวเพลิง", set: "arcane", tier: "silver", who: "all", desc: "On-Hit: โอกาส 35% ติด เผาไหม้" },
  { id: "frost_touch", name: "สัมผัสเหมันต์", set: "arcane", tier: "silver", who: "all", desc: "On-Hit: โอกาส 35% ติด แช่แข็ง" },
  { id: "static_charge", name: "ประจุสายฟ้าชิ่ง", set: "arcane", tier: "gold", who: "all", desc: "ทุก 5 On-Hit: สายฟ้า ช็อต ชิ่งใส่ศัตรู 3 ตัว" },
  { id: "elemental_surge", name: "คลื่นธาตุปะทุ", set: "arcane", tier: "gold", who: "all", desc: "ดาเมจ +20% ใส่เป้าที่ติด เผาไหม้ / แช่แข็ง / เลือดไหล" },
  { id: "ascension", name: "จุติเทพอัลติ", set: "arcane", tier: "prismatic", who: "all", desc: "ลด CD อัลติ [R] -35% + อัลติแรง +35%" },

  // Class-Specific Signature Weapon Tree Cards!
  { id: "k_judgement", name: "JUDGEMENT", set: "iron", tier: "prismatic", who: "oath_knight", desc: "ทุก 6 On-Hit: เรียกดาบแสงยักษ์ฟาดใส่ศัตรูที่แกร่งสุด!" },
  { id: "k_riposte_master", name: "ปรมาจารย์แพรี่", set: "iron", tier: "gold", who: "oath_knight", desc: "แพรี่ สำเร็จ: ฮีล 12% HP + ปล่อยคลื่นแสงรอบตัว" },
  { id: "d_whirling_blades", name: "ใบมีดหมุนวายุ", set: "shadow", tier: "gold", who: "blade_dancer", desc: "ทุก 5 On-Hit: ขว้างใบมีดหมุนพุ่งทะลุศัตรู" },
  { id: "d_symphony_bell", name: "SYMPHONY BELL", set: "gale", tier: "prismatic", who: "blade_dancer", desc: "ทุก 6 On-Hit: เรียกระฆังทองยักษ์หล่นทับ AoE!" },
  { id: "m_twin_meteor", name: "อุกกาบาตคู่", set: "arcane", tier: "gold", who: "pyromancer", desc: "เวทย์หนัก RMB ปล่อยอุกกาบาตไฟซ้ำ 2 ลูก เผาไหม้ รอบวง" },
  { id: "m_permafrost", name: "เหมันต์นิรันดร์", set: "arcane", tier: "gold", who: "cryomancer", desc: "หอกน้ำแข็ง RMB แช่แข็ง ทันที + แตก Shatter แรงขึ้น +40%" },
  { id: "b_encore", name: "ออร์เคสตราก้องกังวาน", set: "fortune", tier: "gold", who: "bard_violin", desc: "ทุกสูตร 4 โน้ต: ฮีล 8% HP + คลื่นเสียง ช็อต ศัตรูรอบตัว" },
];

export const META_UPGRADES = [
  { id: "vitality", name: "พลังชีวิตถาวร", desc: "+10 Max HP ต่อขั้น", max: 5, baseCost: 60 },
  { id: "might", name: "คมอาวุธถาวร", desc: "+6% ดาเมจทุกชนิดต่อขั้น", max: 5, baseCost: 75 },
  { id: "greed", name: "พรแห่งโชคลาภ", desc: "+15% ทองเริ่มต้นและดรอปต่อขั้น", max: 4, baseCost: 65 },
  { id: "reroll", name: "ลูกเต๋าโชคชะตา", desc: "+1 สิทธิ์รีโรลการ์ดต่อรัน", max: 3, baseCost: 90 },
];

export function heatInfo(heat) {
  const h = Math.max(0, Math.min(10, heat | 0));
  const names = ["Normal", "Kindled", "Smoldering", "Scorched", "Blazing", "Ashen", "Cinder Lord", "Cataclysm", "Eclipse", "Abyssal", "Eternal Ember"];
  return {
    heat: h,
    name: names[h] || "Normal",
    hpMult: 1 + h * 0.14,
    dmgMult: 1 + h * 0.1,
    ashMult: +(1 + h * 0.15).toFixed(2),
  };
}
