(function () {
  "use strict";

  const TILE_SIZE = 24;

  const PARTY_TEMPLATES = [
    {
      id: "kael", name: "Kael", role: "Hero",
      body: "#991b1b", trim: "#fde68a", cape: "#b91c1c", hair: "#3b2314", weapon: "sword",
      hp: 42, mp: 14, atk: 7, def: 4, spd: 6,
      growth: { hp: 7, mp: 2, atk: 2, def: 1 },
      skills: [
        { id: "hero_slash", name: "Heroic Slash", cost: 4, desc: "4 MP • 1.8× Damage" },
        { id: "rally", name: "Rally Tim", cost: 5, desc: "5 MP • +3 ATK tim (3 giliran)" }
      ]
    },
    {
      id: "bram", name: "Bram", role: "Tank",
      body: "#475569", trim: "#fbbf24", cape: "#334155", hair: "#78350f", beard: true, weapon: "shield",
      hp: 58, mp: 10, atk: 5, def: 7, spd: 3,
      growth: { hp: 10, mp: 1, atk: 1, def: 2 },
      skills: [
        { id: "taunt", name: "Taunt", cost: 2, desc: "2 MP • Paksa musuh serang Bram & +6 Shield" },
        { id: "shield_wall", name: "Shield Wall", cost: 4, desc: "4 MP • +6 Shield seluruh party" }
      ]
    },
    {
      id: "lyra", name: "Lyra", role: "Mage",
      body: "#6b21a8", trim: "#c084fc", cape: "#4c1d95", hair: "#e2e8f0", hat: "mage", weapon: "staff",
      hp: 30, mp: 24, atk: 8, def: 2, spd: 5,
      growth: { hp: 4, mp: 4, atk: 3, def: 1 },
      skills: [
        { id: "fireball", name: "Fireball", cost: 4, desc: "4 MP • Sihir api kuat ke 1 musuh" },
        { id: "party_heal", name: "Holy Heal", cost: 5, desc: "5 MP • Pulihkan HP semua rekan" }
      ]
    },
    {
      id: "vex", name: "Vex", role: "Rogue",
      body: "#1f2937", trim: "#34d399", cape: "#14532d", hair: "#1e293b", hat: "hood", weapon: "dagger",
      hp: 34, mp: 16, atk: 8, def: 3, spd: 9,
      growth: { hp: 5, mp: 2, atk: 3, def: 1 },
      skills: [
        { id: "backstab", name: "Backstab", cost: 4, desc: "4 MP • Serangan Crit 2×" },
        { id: "pilfer", name: "Steal & Slash", cost: 3, desc: "3 MP • Serang & curi Gold" }
      ]
    }
  ];

  const NPC_APPEARANCES = {
    aldric: { id: "aldric", body: "#1e3a8a", trim: "#fbbf24", cape: "#1e40af", hair: "#cbd5e1", beard: true, weapon: "sword" },
    clara: { id: "clara", body: "#be123c", trim: "#fecdd3", cape: "#9f1239", hair: "#fbbf24" },
    torin: { id: "torin", body: "#7c2d12", trim: "#fdba74", hair: "#451a03", beard: true, weapon: "sword" },
    mira: { id: "mira", body: "#0f766e", trim: "#99f6e4", hair: "#7c2d12" },
    berta: { id: "berta", body: "#92400e", trim: "#fde68a", hair: "#a16207" },
    leo: { id: "leo", body: "#3f6212", trim: "#d9f99d", hair: "#713f12" },
    guard: { id: "guard", body: "#475569", trim: "#e2e8f0", hair: "#334155", weapon: "shield" },
    miner: { id: "miner", body: "#78350f", trim: "#fbbf24", hair: "#475569" },
    scout: { id: "scout", body: "#166534", trim: "#bbf7d0", hair: "#1e293b", hat: "hood" }
  };

  const ITEMS = {
    hp_potion: { id: "hp_potion", name: "HP Potion", desc: "Pulihkan +24 HP 1 karakter", price: 18, healHp: 24 },
    mp_potion: { id: "mp_potion", name: "MP Potion", desc: "Pulihkan +12 MP 1 karakter", price: 16, healMp: 12 },
    party_herb: { id: "party_herb", name: "Royal Herb", desc: "Pulihkan +16 HP seluruh party", price: 32, partyHeal: 16 },
    revive_feather: { id: "revive_feather", name: "Phoenix Leaf", desc: "Bangkitkan rekan pingsan (50% HP)", price: 40, revive: true }
  };

  const MONSTERS = {
    slime: { id: "slime", name: "Forest Slime", hp: 22, atk: 6, def: 1, spd: 4, gold: 12, exp: 12 },
    goblin: { id: "goblin", name: "Goblin Raider", hp: 28, atk: 8, def: 2, spd: 6, gold: 16, exp: 16 },
    bat: { id: "bat", name: "Cursed Bat", hp: 32, atk: 9, def: 2, spd: 8, gold: 20, exp: 20 },
    skeleton: { id: "skeleton", name: "Crystal Skeleton", hp: 42, atk: 11, def: 4, spd: 5, gold: 26, exp: 26 },
    vaelor: { id: "vaelor", name: "Jenderal Iblis Vaelor", hp: 115, atk: 15, def: 5, spd: 7, gold: 90, exp: 75, isBoss: true, flag: "vaelor_defeated" },
    imp: { id: "imp", name: "Abyss Imp", hp: 48, atk: 13, def: 4, spd: 8, gold: 32, exp: 32 },
    malakor: { id: "malakor", name: "Raja Iblis Malakor", hp: 190, atk: 18, def: 6, spd: 7, gold: 250, exp: 200, isBoss: true, flag: "malakor_defeated" }
  };

  const CHAR_TO_TILE = {
    ".": "grass",
    ",": "flower",
    "p": "path",
    "c": "cobble",
    "w": "wall",
    "r": "roof",
    "o": "wood",
    "t": "tree",
    "~": "water",
    "=": "bridge",
    "d": "cave_floor",
    "#": "cave_wall",
    "*": "crystal",
    "g": "gate_closed",
    "h": "hell_floor",
    "H": "hell_wall",
    "l": "lava",
    "P": "portal"
  };

  const SOLID_TILES = new Set(["wall", "roof", "tree", "water", "cave_wall", "crystal", "gate_closed", "hell_wall", "lava"]);

  // Each map is 28 cols x 18 rows
  const MAPS = {
    town: {
      id: "town",
      name: "Kota Kerajaan Eldoria",
      dark: false,
      labels: [
        { text: "KOTA ELDORIA", x: 14, y: 8.6, kind: "city" },
        { text: "GUILD PETUALANG", x: 13.5, y: 0.5, kind: "building" },
        { text: "PANDAI BESI", x: 4.5, y: 1.5, kind: "building" },
        { text: "TOKO ITEM", x: 23.5, y: 1.5, kind: "building" },
        { text: "PENGINAPAN (INN)", x: 4.5, y: 10.6, kind: "building" },
        { text: "GERBANG HUTAN v", x: 14, y: 16.4, kind: "exit" }
      ],
      waypoints: [
        { name: "Alun-Alun Kota", x: 13, y: 10 },
        { name: "Guild Petualang", x: 13, y: 4 },
        { name: "Pandai Besi Torin", x: 4, y: 6 },
        { name: "Toko Pedagang Mira", x: 23, y: 6 },
        { name: "Inn Berta", x: 4, y: 14 }
      ],
      grid: [
        "ttttttttttwwwwwwwwtttttttttt",
        "t..rrrr..woooooooow..rrrr..t",
        "t..r..r..woooooooow..r..r..t",
        "t.ww..ww.woooooooow.ww..ww.t",
        "t.woooow.woooooooow.woooow.t",
        "t.wwooww.wwwwccwwww.wwooww.t",
        "t...cc.......cc.......cc...t",
        "t,cccccccccc.cc.cccccccccc,t",
        "t.cccccccccccccccccccccccc.t",
        "t.cccccccccccccccccccccccc.t",
        "t.cccccccccccccccccccccccc.t",
        "t.rrrr..cccc.cc.cccc..~~~~.t",
        "t.woow..c,cc.cc.cc,c..~~~~.t",
        "t.wocw..cccc.cc.cccc.......t",
        "t...cc.......cc.......,,,,.t",
        "tt..pppppppppppppppppp....tt",
        "ttt..........pp..........ttt",
        "tttttttttttttppptttttttttttt"
      ],
      portals: [
        { x: 13, y: 17, to: "forest", tx: 13, ty: 1 },
        { x: 14, y: 17, to: "forest", tx: 14, ty: 1 },
        { x: 15, y: 17, to: "forest", tx: 14, ty: 1 }
      ],
      npcs: [
        { id: "aldric", name: "Guild Master Aldric", x: 13, y: 2, dir: "down", role: "guild" },
        { id: "clara", name: "Resepsionis Clara", x: 15, y: 4, dir: "down", role: "clara" },
        { id: "torin", name: "Pandai Besi Torin", x: 4, y: 5, dir: "down", role: "blacksmith" },
        { id: "mira", name: "Pedagang Mira", x: 23, y: 5, dir: "down", role: "shop" },
        { id: "berta", name: "Pemilik Inn Berta", x: 4, y: 13, dir: "down", role: "inn" },
        { id: "leo", name: "Warga Leo", x: 20, y: 10, dir: "left", role: "leo" },
        { id: "guard", name: "Penjaga Gerbang", x: 12, y: 15, dir: "right", role: "guard" }
      ],
      objects: [
        { id: "town_chest", kind: "chest", x: 25, y: 13, gold: 25, item: "hp_potion" }
      ],
      spawns: []
    },
    forest: {
      id: "forest",
      name: "Hutan Perbatasan",
      dark: false,
      labels: [
        { text: "HUTAN PERBATASAN", x: 14, y: 3.0, kind: "city" },
        { text: "^ KOTA ELDORIA", x: 14, y: 0.6, kind: "exit" },
        { text: "JEMBATAN SUNGAI", x: 18.5, y: 7.4, kind: "building" },
        { text: "GUA TERKUTUK ->", x: 24.5, y: 12.6, kind: "exit" }
      ],
      waypoints: [
        { name: "Gerbang Utara (Kota)", x: 14, y: 2 },
        { name: "Jembatan Sungai", x: 18, y: 7 },
        { name: "Pintu Gua Terkutuk", x: 25, y: 13 }
      ],
      grid: [
        "tttttttttttttppptttttttttttt",
        "tt.....,.....ppp.....,....tt",
        "t..tt........ppp..tt.......t",
        "t..tt..ppppppppp..tt..,,,..t",
        "t......pp.........t........t",
        "t..,,,.pp..ttttt.....tt....t",
        "t......pp..ttttt..pppppp...t",
        "t......pp.........pp..pp...t",
        "~~~~~~~~~~~~~~~~~~==~~~~~~~~",
        "~~~~~~~~~~~~~~~~~~==~~~~~~~~",
        "t...,,,.....pppppppp.......t",
        "t..tt.......pp....pp..tt...t",
        "t..tt.......pp....pp..tt...t",
        "t......ttt..pp....pppppppppp",
        "t..,,,.ttt..pp............pp",
        "t...........pppppp........tt",
        "tt....,.............,,,...tt",
        "tttttttttttttttttttttttttttt"
      ],
      portals: [
        { x: 13, y: 0, to: "town", tx: 13, ty: 16 },
        { x: 14, y: 0, to: "town", tx: 14, ty: 16 },
        { x: 15, y: 0, to: "town", tx: 14, ty: 16 },
        { x: 27, y: 13, to: "cavern", tx: 1, ty: 9 },
        { x: 27, y: 14, to: "cavern", tx: 1, ty: 9 }
      ],
      npcs: [
        { id: "miner", name: "Penambang Riko", x: 21, y: 12, dir: "left", role: "miner" }
      ],
      objects: [
        { id: "forest_chest_1", kind: "chest", x: 5, y: 2, gold: 30, item: "party_herb" },
        { id: "forest_chest_2", kind: "chest", x: 5, y: 14, gold: 25, item: "mp_potion" }
      ],
      spawns: [
        { uid: "f_slime1", monster: "slime", x: 8, y: 5 },
        { uid: "f_slime2", monster: "slime", x: 19, y: 5 },
        { uid: "f_slime3", monster: "slime", x: 8, y: 12 },
        { uid: "f_goblin1", monster: "goblin", x: 21, y: 11 }
      ]
    },
    cavern: {
      id: "cavern",
      name: "Gua Terkutuk",
      dark: true,
      labels: [
        { text: "GUA TERKUTUK", x: 7, y: 0.7, kind: "city" },
        { text: "<- HUTAN", x: 2.2, y: 8.2, kind: "exit" },
        { text: "TUAS GERBANG", x: 9, y: 1.4, kind: "building" },
        { text: "GERBANG BESI", x: 14, y: 6.4, kind: "building" },
        { text: "PORTAL DUNIA BAWAH ->", x: 23.2, y: 8.0, kind: "exit" }
      ],
      waypoints: [
        { name: "Pintu Masuk Gua", x: 2, y: 9 },
        { name: "Area Tuas Kuno", x: 9, y: 3 }
      ],
      grid: [
        "############################",
        "#dddd*dddddddd#ddddddd*dddd#",
        "#ddddddddddddddd*dddddddddd#",
        "#ddd*ddd####dd#dddd###ddddd#",
        "#dddddd#dddddd#dddd#ddddddd#",
        "####ddd#dd*ddd######ddd*ddd#",
        "#dddddd#ddddddddddddddddddd#",
        "#dd*ddd#######g#############",
        "#ddddddddddddd#dddddddddddd#",
        "ddddddddddddddgdddddddddPPd#",
        "#ddddddddddddd#dddddddddddd#",
        "#ddd*dd#######g#############",
        "#dddddd#dddddddd*dddddddddd#",
        "#dddddd#ddd*dddddddd*dddddd#",
        "#dd#####ddddddddddddddddddd#",
        "#dddddddd*ddddd####dddd*ddd#",
        "#dddddddddddddddddddddddddd#",
        "############################"
      ],
      portals: [
        { x: 0, y: 9, to: "forest", tx: 26, ty: 13 },
        { x: 24, y: 9, to: "underworld", tx: 1, ty: 9, reqFlag: "vaelor_defeated" },
        { x: 25, y: 9, to: "underworld", tx: 1, ty: 9, reqFlag: "vaelor_defeated" }
      ],
      npcs: [
        { id: "scout", name: "Pengintai Kaelen", x: 3, y: 8, dir: "right", role: "scout" }
      ],
      objects: [
        { id: "cavern_switch", kind: "switch", x: 9, y: 2, label: "Tuas Gerbang Gua" },
        { id: "cavern_ore_1", kind: "ore", x: 3, y: 13, amount: 2 },
        { id: "cavern_ore_2", kind: "ore", x: 20, y: 15, amount: 2 },
        { id: "cavern_chest", kind: "chest", x: 25, y: 2, gold: 45, item: "revive_feather" }
      ],
      spawns: [
        { uid: "c_bat1", monster: "bat", x: 10, y: 6 },
        { uid: "c_skel1", monster: "skeleton", x: 11, y: 14 },
        { uid: "c_bat2", monster: "bat", x: 20, y: 4 },
        { uid: "c_vaelor", monster: "vaelor", x: 21, y: 9, stationary: true }
      ]
    },
    underworld: {
      id: "underworld",
      name: "Dunia Bawah — Benteng Iblis",
      dark: false,
      labels: [
        { text: "DUNIA BAWAH", x: 8, y: 2.0, kind: "city" },
        { text: "<- GUA TERKUTUK", x: 2.8, y: 8.2, kind: "exit" },
        { text: "ALTAR SUCI", x: 15, y: 7.2, kind: "building" },
        { text: "SINGGASANA RAJA IBLIS", x: 23.2, y: 7.6, kind: "building" }
      ],
      waypoints: [
        { name: "Portal Masuk", x: 2, y: 9 },
        { name: "Altar Suci", x: 14, y: 8 }
      ],
      grid: [
        "HHHHHHHHHHHHHHHHHHHHHHHHHHHH",
        "HhhhhhhhhllllllhhhhhhhhhhhhH",
        "HhhhhhhhhllllllhhhhhhhhhhhhH",
        "HhhHHHHhhllllllhhHHHHhhhhhhH",
        "HhhHhhhllllllllllhhhHhhhhhhH",
        "HhhhhhhllllllllllhhhhhhhhhhH",
        "HhhhhhhhhhhllhhhhhhhhhhhhhhH",
        "HhhhhhhhhhhllhhhhhhhhhhhhhhH",
        "HhhhhhhhhhhhhhhhhhhhhhhhhhhH",
        "PhhhhhhhhhhhhhhhhhhhhhhhhhhH",
        "HhhhhhhhhhhhhhhhhhhhhhhhhhhH",
        "HhhhhhhhhhhllhhhhhhhhhhhhhhH",
        "HhhhhhhhhhhllhhhhhhhhhhhhhhH",
        "HhhhhhhllllllllllhhhhhhhhhhH",
        "HhhHhhhllllllllllhhhHhhhhhhH",
        "HhhHHHHhhllllllhhHHHHhhhhhhH",
        "HhhhhhhhhllllllhhhhhhhhhhhhH",
        "HHHHHHHHHHHHHHHHHHHHHHHHHHHH"
      ],
      portals: [
        { x: 0, y: 9, to: "cavern", tx: 23, ty: 9 }
      ],
      npcs: [],
      objects: [
        { id: "hell_shrine", kind: "shrine", x: 15, y: 8 },
        { id: "hell_chest", kind: "chest", x: 24, y: 2, gold: 75, item: "party_herb" }
      ],
      spawns: [
        { uid: "u_imp1", monster: "imp", x: 8, y: 9 },
        { uid: "u_skel1", monster: "skeleton", x: 16, y: 10 },
        { uid: "u_malakor", monster: "malakor", x: 24, y: 9, stationary: true }
      ]
    }
  };

  window.WorldData = {
    TILE_SIZE,
    PARTY_TEMPLATES,
    NPC_APPEARANCES,
    ITEMS,
    MONSTERS,
    CHAR_TO_TILE,
    SOLID_TILES,
    MAPS
  };
})();
