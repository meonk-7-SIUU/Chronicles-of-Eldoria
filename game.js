(function () {
  "use strict";

  const SAVE_KEY = "eldoria_openworld_v1";
  const D = window.WorldData;
  const S = window.PixelSprites;
  const A = window.DiceAudio;

  const $ = (id) => document.getElementById(id);

  let state = null;
  let currentScreen = "title";
  let keys = {};
  let touchDir = null;
  let animTick = 0;
  let lastTime = 0;

  // Dialog state
  let dialogQueue = [];
  let dialogCallback = null;

  // Map runtime entities
  let enemies = [];
  let battleCooldown = 0;
  let moveTarget = null;
  let camPos = { x: 0, y: 0 };

  // Battle state
  let battle = null;

  function createNewState() {
    return {
      mapId: "town",
      x: 13 * D.TILE_SIZE + 12,
      y: 10 * D.TILE_SIZE + 12,
      dir: "up",
      trail: [],
      gold: 35,
      ore: 0,
      partyJoined: false,
      party: D.PARTY_TEMPLATES.map((t) => ({
        id: t.id,
        name: t.name,
        role: t.role,
        level: 1,
        exp: 0,
        nextExp: 25,
        hp: t.hp,
        maxHp: t.hp,
        mp: t.mp,
        maxMp: t.mp,
        atk: t.atk,
        def: t.def,
        spd: t.spd,
        weaponLv: 1,
        armorLv: 1
      })),
      inventory: { hp_potion: 3, mp_potion: 2, party_herb: 1, revive_feather: 1 },
      flags: {
        guild_accepted: false,
        leo_quest: 0, // 0=not started, 1=active, 2=done
        slimes_killed: 0,
        miner_quest: 0, // 0=not, 1=active, 2=done
        cavern_gate_open: false,
        vaelor_defeated: false,
        malakor_defeated: false
      },
      visitedMaps: ["town"],
      openedObjects: []
    };
  }

  function saveGame() {
    if (!state) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    $("btn-continue").disabled = false;
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getActiveParty() {
    return state.partyJoined ? state.party : [state.party[0]];
  }

  function getHeroTpl(id) {
    return D.PARTY_TEMPLATES.find((t) => t.id === id);
  }

  function getQuestSummary() {
    const f = state.flags;
    if (!f.guild_accepted) return "Bicara ke Guild Master Aldric di Gedung Guild (Utara)";
    if (!f.cavern_gate_open) return "Pergi ke Selatan Hutan -> Gua Terkutuk, cari Tuas Gerbang";
    if (!f.vaelor_defeated) return "Kalahkan Jenderal Iblis Vaelor di Gua Terkutuk";
    if (!f.malakor_defeated) return "Masuki Portal Dunia Bawah & kalahkan Raja Iblis Malakor!";
    return "Kerajaan Eldoria telah diselamatkan!";
  }

  function showScreen(name) {
    currentScreen = name;
    document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
    $("screen-" + name).classList.add("active");
  }

  /* ---------------- MODAL ---------------- */
  function openModal(title, bodyHtml, actions) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = bodyHtml;
    const act = $("modal-actions");
    act.innerHTML = "";
    actions.forEach((a) => {
      const btn = document.createElement("button");
      btn.className = "btn " + (a.cls || "btn-secondary");
      btn.textContent = a.label;
      if (a.disabled) btn.disabled = true;
      btn.onclick = () => {
        A.click();
        if (a.close !== false) closeModal();
        if (a.onClick) a.onClick();
      };
      act.appendChild(btn);
    });
    $("modal-overlay").classList.remove("hidden");
  }

  function closeModal() {
    $("modal-overlay").classList.add("hidden");
  }

  /* ---------------- DIALOG ---------------- */
  function startDialog(lines, onDone = null) {
    dialogQueue = [...lines];
    dialogCallback = onDone;
    $("dialog-box").classList.remove("hidden");
    showNextDialog();
  }

  function showNextDialog() {
    if (dialogQueue.length === 0) {
      $("dialog-box").classList.add("hidden");
      const cb = dialogCallback;
      dialogCallback = null;
      if (cb) cb();
      return;
    }
    const line = dialogQueue.shift();
    A.blip();
    $("dialog-speaker").textContent = line.speaker;
    $("dialog-text").textContent = line.text;
    const cfg = line.portrait || getHeroTpl("kael");
    S.drawPortrait($("dialog-portrait"), cfg, line.expr || "normal");
  }

  /* ---------------- MAP LOADING & COLLISION ---------------- */
  function enterMap(mapId, px = null, py = null) {
    state.mapId = mapId;
    if (!state.visitedMaps) state.visitedMaps = ["town"];
    if (!state.visitedMaps.includes(mapId)) state.visitedMaps.push(mapId);
    moveTarget = null;
    if (px !== null && py !== null) {
      state.x = px;
      state.y = py;
      state.trail = [];
    }
    const map = D.MAPS[mapId];
    enemies = map.spawns
      .filter((sp) => {
        const m = D.MONSTERS[sp.monster];
        return !(m.flag && state.flags[m.flag]);
      })
      .map((sp) => ({
        uid: sp.uid,
        monster: sp.monster,
        x: sp.x * D.TILE_SIZE + 12,
        y: sp.y * D.TILE_SIZE + 12,
        homeX: sp.x * D.TILE_SIZE + 12,
        homeY: sp.y * D.TILE_SIZE + 12,
        stationary: !!sp.stationary,
        dirAngle: Math.random() * Math.PI * 2,
        moveTimer: 1 + Math.random() * 2,
        deadUntil: 0
      }));
    updateWorldHud();
    saveGame();
  }

  function getTileAt(map, tx, ty) {
    if (ty < 0 || ty >= map.grid.length || tx < 0 || tx >= map.grid[0].length) return "wall";
    const ch = map.grid[ty][tx];
    let t = D.CHAR_TO_TILE[ch] || "grass";
    if (t === "gate_closed" && state.flags.cavern_gate_open) return "cave_floor";
    return t;
  }

  function isBlocked(map, wx, wy) {
    const r = 7;
    const pts = [
      [wx - r, wy - r + 4],
      [wx + r, wy - r + 4],
      [wx - r, wy + r],
      [wx + r, wy + r]
    ];
    for (const [px, py] of pts) {
      const tx = Math.floor(px / D.TILE_SIZE);
      const ty = Math.floor(py / D.TILE_SIZE);
      if (D.SOLID_TILES.has(getTileAt(map, tx, ty))) return true;
    }
    return false;
  }

  function updateWorldHud() {
    const map = D.MAPS[state.mapId];
    $("hud-zone-name").textContent = map.name;
    $("hud-gold").textContent = `${state.gold} G`;
    $("hud-ore").textContent = `Ore: ${state.ore}`;
    $("hud-quest").textContent = "Misi: " + getQuestSummary();

    const mini = $("hud-party-mini");
    mini.innerHTML = "";
    getActiveParty().forEach((h) => {
      const div = document.createElement("div");
      div.className = "mini-hero-chip";
      div.innerHTML = `<strong>${h.name} Lv.${h.level}</strong>HP ${h.hp}/${h.maxHp}<br>MP ${h.mp}/${h.maxMp}`;
      mini.appendChild(div);
    });
  }

  /* ---------------- INTERACTIONS ---------------- */
  function findNearestInteractable() {
    const map = D.MAPS[state.mapId];
    let best = null;
    let bestDist = 34;

    map.npcs.forEach((n) => {
      const nx = n.x * D.TILE_SIZE + 12;
      const ny = n.y * D.TILE_SIZE + 12;
      const d = Math.hypot(nx - state.x, ny - state.y);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: "npc", data: n, label: `[E] Bicara: ${n.name}` };
      }
    });

    map.objects.forEach((o) => {
      const ox = o.x * D.TILE_SIZE + 12;
      const oy = o.y * D.TILE_SIZE + 12;
      const d = Math.hypot(ox - state.x, oy - state.y);
      if (d < bestDist) {
        if (o.kind === "chest" && state.openedObjects.includes(o.id)) return;
        if (o.kind === "ore" && state.openedObjects.includes(o.id)) return;
        if (o.kind === "switch" && state.flags.cavern_gate_open) return;
        bestDist = d;
        const lbl = o.kind === "chest" ? "[E] Buka Peti" : o.kind === "ore" ? "[E] Tambang Ore" : o.kind === "switch" ? "[E] Tarik Tuas" : "[E] Altar Pemulihan";
        best = { kind: "obj", data: o, label: lbl };
      }
    });

    return best;
  }

  function handleInteract() {
    if (currentScreen !== "world") return;
    if (!$("modal-overlay").classList.contains("hidden")) return;
    if (!$("dialog-box").classList.contains("hidden")) {
      showNextDialog();
      return;
    }

    const target = findNearestInteractable();
    if (!target) return;

    if (target.kind === "npc") interactNpc(target.data);
    else if (target.kind === "obj") interactObject(target.data);
  }

  function interactObject(obj) {
    if (obj.kind === "chest") {
      A.coin();
      state.openedObjects.push(obj.id);
      state.gold += obj.gold;
      state.inventory[obj.item] = (state.inventory[obj.item] || 0) + 1;
      const item = D.ITEMS[obj.item];
      updateWorldHud();
      saveGame();
      startDialog([{ speaker: "Peti Harta", portrait: getHeroTpl("kael"), expr: "happy", text: `Menemukan +${obj.gold} Gold dan 1 ${item.name}!` }]);
    } else if (obj.kind === "ore") {
      A.coin();
      state.openedObjects.push(obj.id);
      state.ore += obj.amount;
      updateWorldHud();
      saveGame();
      startDialog([{ speaker: "Kael", portrait: getHeroTpl("kael"), expr: "happy", text: `Menambang +${obj.amount} Cursed Ore! Pandai Besi Torin di kota bisa memakainya.` }]);
    } else if (obj.kind === "switch") {
      A.quest();
      state.flags.cavern_gate_open = true;
      updateWorldHud();
      saveGame();
      startDialog([
        { speaker: "Vex", portrait: getHeroTpl("vex"), expr: "happy", text: "Klik! Mekanisme tuas kuno terbuka. Gerbang besi di tengah gua sekarang sudah terbuka!" }
      ]);
    } else if (obj.kind === "shrine") {
      A.heal();
      state.party.forEach((h) => { h.hp = h.maxHp; h.mp = h.maxMp; });
      updateWorldHud();
      saveGame();
      startDialog([{ speaker: "Lyra", portrait: getHeroTpl("lyra"), expr: "happy", text: "Cahaya suci altar memulihkan penuh HP dan MP seluruh party sebelum melawan Raja Iblis!" }]);
    }
  }

  function interactNpc(npc) {
    const f = state.flags;
    const pNpc = D.NPC_APPEARANCES[npc.id];

    if (npc.role === "guild") {
      if (!f.guild_accepted) {
        startDialog([
          { speaker: "Guild Master Aldric", portrait: pNpc, text: "Selamat datang di Guild Eldoria, nak. Namamu Kael, bukan? Anak desa yang datang tanpa sihir." },
          { speaker: "Kael", portrait: getHeroTpl("kael"), text: "Benar, Tuan! Tanah desa kami layu karena hawa gelap Gua Terkutuk. Aku ingin membantu menghentikannya." },
          { speaker: "Bram (Tank)", portrait: getHeroTpl("bram"), expr: "happy", text: "Haha, aku suka nyalinya! Perisaiku siap melindungimu, bocah. Aku Bram." },
          { speaker: "Lyra (Mage)", portrait: getHeroTpl("lyra"), text: "Dan aku Lyra. Aku ingin meneliti sumber kutukan di dalam gua itu." },
          { speaker: "Vex (Rogue)", portrait: getHeroTpl("vex"), text: "Selama bayarannya sepadan, belatiku ikut. Aku Vex—jangan sampai tertinggal di belakangku." },
          { speaker: "Guild Master Aldric", portrait: pNpc, expr: "alert", text: "Bagus! Kalian berempat resmi satu tim. Pergilah ke Selatan melewati Hutan Perbatasan menuju Gua Terkutuk!" }
        ], () => {
          A.quest();
          f.guild_accepted = true;
          state.partyJoined = true;
          updateWorldHud();
          saveGame();
        });
      } else if (f.malakor_defeated) {
        startDialog([{ speaker: "Guild Master Aldric", portrait: pNpc, expr: "happy", text: "Luar biasa, Pahlawan Eldoria! Raja Iblis telah tumbang dan Kerajaan kembali damai!" }]);
      } else if (f.vaelor_defeated) {
        startDialog([{ speaker: "Guild Master Aldric", portrait: pNpc, expr: "alert", text: "Kalian menumbangkan Jenderal Iblis! Masuklah ke Portal Dunia Bawah di ujung Gua Terkutuk dan kalahkan Raja Iblis Malakor!" }]);
      } else {
        startDialog([{ speaker: "Guild Master Aldric", portrait: pNpc, text: "Temukan tuas pembuka gerbang di Gua Terkutuk bagian selatan, lalu hentikan dalang kutukan itu!" }]);
      }
      return;
    }

    if (npc.role === "clara") {
      startDialog([
        { speaker: "Resepsionis Clara", portrait: pNpc, expr: "happy", text: "Tips Guild: Jangan lupa kunjungi Pandai Besi Torin di kiri alun-alun untuk menempa senjata pakai Cursed Ore dari gua!" }
      ]);
      return;
    }

    if (npc.role === "guard") {
      startDialog([
        { speaker: "Penjaga Gerbang", portrait: pNpc, text: f.guild_accepted ? "Hati-hati di luar tembok, Kael. Slime dan Goblin berkeliaran di Hutan Perbatasan!" : "Sebelum keluar gerbang selatan, temui dulu Guild Master Aldric di Gedung Guild utara." }
      ]);
      return;
    }

    if (npc.role === "leo") {
      if (f.leo_quest === 0) {
        startDialog([
          { speaker: "Warga Leo", portrait: pNpc, expr: "alert", text: "Tolong! 3 Forest Slime merusak kebun di Hutan Perbatasan. Maukah timmu membasmi 3 Slime?" }
        ], () => {
          f.leo_quest = 1;
          saveGame();
        });
      } else if (f.leo_quest === 1) {
        if (f.slimes_killed >= 3) {
          A.quest();
          f.leo_quest = 2;
          state.gold += 45;
          state.inventory.party_herb = (state.inventory.party_herb || 0) + 1;
          updateWorldHud();
          saveGame();
          startDialog([
            { speaker: "Warga Leo", portrait: pNpc, expr: "happy", text: "Terima kasih banyak! Kebunku aman sekarang. Ini hadiah +45 Gold dan 1 Royal Herb untukmu!" }
          ]);
        } else {
          startDialog([{ speaker: "Warga Leo", portrait: pNpc, text: `Progres: ${f.slimes_killed}/3 Forest Slime dikalahkan di Hutan Perbatasan.` }]);
        }
      } else {
        startDialog([{ speaker: "Warga Leo", portrait: pNpc, expr: "happy", text: "Semoga berhasil di Gua Terkutuk, Pahlawan!" }]);
      }
      return;
    }

    if (npc.role === "miner") {
      if (f.miner_quest === 0) {
        startDialog([
          { speaker: "Penambang Riko", portrait: pNpc, expr: "alert", text: "Di dalam Gua Terkutuk gerbang besinya terkunci! Aku lihat ada tuas kuno di lorong utara gua, tapi bat-nya ganas!" }
        ], () => { f.miner_quest = 1; saveGame(); });
      } else if (f.cavern_gate_open && f.miner_quest === 1) {
        A.quest();
        f.miner_quest = 2;
        state.gold += 40;
        updateWorldHud();
        saveGame();
        startDialog([{ speaker: "Penambang Riko", portrait: pNpc, expr: "happy", text: "Gerbang gua sudah terbuka?! Hebat! Ini +40 Gold bekal perjalanan kalian!" }]);
      } else {
        startDialog([{ speaker: "Penambang Riko", portrait: pNpc, text: "Tambang Ore biru di dalam gua untuk menempa senjata di kota!" }]);
      }
      return;
    }

    if (npc.role === "scout") {
      startDialog([
        { speaker: "Pengintai Kaelen", portrait: pNpc, expr: "alert", text: "Kael, waspadalah! Jenderal Iblis Vaelor menjaga gerbang portal menuju Dunia Bawah di sebelah timur. Gunakan Taunt Bram dan Heal Lyra!" }
      ]);
      return;
    }

    if (npc.role === "inn") {
      openModal(
        "Penginapan (Inn)",
        `<p>Beristirahat semalam memulihkan <strong>seluruh HP &amp; MP</strong> semua anggota party.</p><p style="margin-top:6px">Biaya: <strong>15 Gold</strong> (Gold kamu: ${state.gold} G)</p>`,
        [
          {
            label: "Menginap (15 G)",
            cls: "btn-primary",
            disabled: state.gold < 15,
            onClick: () => {
              A.heal();
              state.gold -= 15;
              state.party.forEach((h) => { h.hp = h.maxHp; h.mp = h.maxMp; });
              updateWorldHud();
              saveGame();
            }
          },
          { label: "Batal", cls: "btn-ghost" }
        ]
      );
      return;
    }

    if (npc.role === "shop") {
      openShopModal();
      return;
    }

    if (npc.role === "blacksmith") {
      openBlacksmithModal();
    }
  }

  function openShopModal() {
    const render = () => {
      let html = `<p>Gold kamu: <strong style="color:#fbbf24">${state.gold} G</strong></p>`;
      Object.values(D.ITEMS).forEach((it) => {
        const owned = state.inventory[it.id] || 0;
        html += `<div class="modal-row">
          <div><strong>${it.name}</strong> (Punya: ${owned})<br><small style="color:#94a3b8">${it.desc}</small></div>
          <button class="btn btn-xs btn-primary buy-item" data-id="${it.id}" ${state.gold < it.price ? "disabled" : ""}>Beli ${it.price} G</button>
        </div>`;
      });
      openModal("Toko Pedagang Mira", html, [{ label: "Tutup", cls: "btn-secondary" }]);
      document.querySelectorAll(".buy-item").forEach((b) => {
        b.onclick = () => {
          const it = D.ITEMS[b.dataset.id];
          if (state.gold >= it.price) {
            A.coin();
            state.gold -= it.price;
            state.inventory[it.id] = (state.inventory[it.id] || 0) + 1;
            updateWorldHud();
            saveGame();
            render();
          }
        };
      });
    };
    render();
  }

  function openBlacksmithModal() {
    const render = () => {
      let html = `<p>Gold: <strong style="color:#fbbf24">${state.gold} G</strong> • Ore: <strong style="color:#a78bfa">${state.ore}</strong></p>`;
      getActiveParty().forEach((h) => {
        const costG = 20 + h.weaponLv * 15;
        const costOre = h.weaponLv >= 2 ? 1 : 0;
        const can = state.gold >= costG && state.ore >= costOre;
        html += `<div class="modal-row">
          <div><strong>${h.name} (${h.role})</strong> • Senjata Lv.${h.weaponLv}<br><small style="color:#94a3b8">ATK ${h.atk} (+2 ATK, +1 DEF) | Biaya: ${costG}G${costOre ? ` + ${costOre} Ore` : ""}</small></div>
          <button class="btn btn-xs btn-primary forge-btn" data-id="${h.id}" ${can ? "" : "disabled"}>Tempa</button>
        </div>`;
      });
      openModal("Pandai Besi Torin", html, [{ label: "Tutup", cls: "btn-secondary" }]);
      document.querySelectorAll(".forge-btn").forEach((b) => {
        b.onclick = () => {
          const h = state.party.find((p) => p.id === b.dataset.id);
          const costG = 20 + h.weaponLv * 15;
          const costOre = h.weaponLv >= 2 ? 1 : 0;
          if (state.gold >= costG && state.ore >= costOre) {
            A.quest();
            state.gold -= costG;
            state.ore -= costOre;
            h.weaponLv += 1;
            h.atk += 2;
            h.def += 1;
            updateWorldHud();
            saveGame();
            render();
          }
        };
      });
    };
    render();
  }

  /* ---------------- OVERWORLD LOOP ---------------- */
  function updateWorld(dt) {
    if (battleCooldown > 0) battleCooldown -= dt;
    const modalOpen = !$("modal-overlay").classList.contains("hidden");
    const dialogOpen = !$("dialog-box").classList.contains("hidden");
    if (modalOpen || dialogOpen) return;

    let dx = 0;
    let dy = 0;
    if (keys.ArrowUp || keys.KeyW || touchDir === "up") dy -= 1;
    if (keys.ArrowDown || keys.KeyS || touchDir === "down") dy += 1;
    if (keys.ArrowLeft || keys.KeyA || touchDir === "left") dx -= 1;
    if (keys.ArrowRight || keys.KeyD || touchDir === "right") dx += 1;

    const map = D.MAPS[state.mapId];
    if (dx !== 0 || dy !== 0) {
      moveTarget = null;
    } else if (moveTarget) {
      const mdx = moveTarget.x - state.x;
      const mdy = moveTarget.y - state.y;
      const dist = Math.hypot(mdx, mdy);
      if (dist <= 5) {
        moveTarget = null;
      } else {
        dx = mdx;
        dy = mdy;
      }
    }

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      if (Math.abs(dx) > Math.abs(dy)) state.dir = dx < 0 ? "left" : "right";
      else state.dir = dy < 0 ? "up" : "down";

      const speed = 96;
      const nx = state.x + dx * speed * dt;
      const ny = state.y + dy * speed * dt;

      let moved = false;
      if (!isBlocked(map, nx, state.y)) { state.x = nx; moved = true; }
      if (!isBlocked(map, state.x, ny)) { state.y = ny; moved = true; }

      if (!moved) moveTarget = null;
      if (moved) {
        animTick += dt * 8;
        state.trail.unshift({ x: state.x, y: state.y, dir: state.dir });
        if (state.trail.length > 60) state.trail.pop();
      }
    }

    // Portal check
    const ptx = Math.floor(state.x / D.TILE_SIZE);
    const pty = Math.floor(state.y / D.TILE_SIZE);
    const portal = map.portals.find((p) => p.x === ptx && p.y === pty);
    if (portal) {
      if (portal.reqFlag && !state.flags[portal.reqFlag]) {
        state.x -= 16;
        startDialog([{ speaker: "Lyra", portrait: getHeroTpl("lyra"), expr: "alert", text: "Portal ini tersegel kekuatan Jenderal Iblis Vaelor! Kita harus mengalahkannya dulu." }]);
      } else {
        A.portal();
        enterMap(portal.to, portal.tx * D.TILE_SIZE + 12, portal.ty * D.TILE_SIZE + 12);
        return;
      }
    }

    // Enemy patrol & contact
    const now = performance.now();
    for (const en of enemies) {
      if (en.deadUntil > now) continue;
      if (!en.stationary) {
        en.moveTimer -= dt;
        if (en.moveTimer <= 0) {
          en.dirAngle = Math.random() * Math.PI * 2;
          en.moveTimer = 1.2 + Math.random() * 1.6;
        }
        const ex = en.x + Math.cos(en.dirAngle) * 24 * dt;
        const ey = en.y + Math.sin(en.dirAngle) * 24 * dt;
        if (Math.hypot(ex - en.homeX, ey - en.homeY) < 42 && !isBlocked(map, ex, ey)) {
          en.x = ex;
          en.y = ey;
        } else {
          en.dirAngle += Math.PI;
        }
      }
      if (battleCooldown <= 0 && Math.hypot(en.x - state.x, en.y - state.y) < 17) {
        startBattle(en);
        return;
      }
    }

    // Interact prompt
    const inter = findNearestInteractable();
    const prompt = $("interact-prompt");
    if (inter) {
      $("interact-label").textContent = inter.label;
      prompt.classList.remove("hidden");
    } else {
      prompt.classList.add("hidden");
    }
  }

  function renderWorld() {
    const canvas = $("world-canvas");
    const g = canvas.getContext("2d");
    const map = D.MAPS[state.mapId];
    const mapW = map.grid[0].length * D.TILE_SIZE;
    const mapH = map.grid.length * D.TILE_SIZE;

    let camX = Math.round(state.x - canvas.width / 2);
    let camY = Math.round(state.y - canvas.height / 2);
    camX = Math.max(0, Math.min(mapW - canvas.width, camX));
    camY = Math.max(0, Math.min(mapH - canvas.height, camY));
    camPos.x = camX;
    camPos.y = camY;

    g.clearRect(0, 0, canvas.width, canvas.height);

    // Draw tiles
    for (let y = 0; y < map.grid.length; y++) {
      for (let x = 0; x < map.grid[0].length; x++) {
        const type = getTileAt(map, x, y);
        const tileImg = S.buildTile(type);
        g.drawImage(tileImg, x * D.TILE_SIZE - camX, y * D.TILE_SIZE - camY);
      }
    }

    // Draw click-to-move marker
    if (moveTarget) {
      const mx = Math.round(moveTarget.x - camX);
      const my = Math.round(moveTarget.y - camY);
      g.strokeStyle = "#fde047";
      g.lineWidth = 1;
      g.strokeRect(mx - 5, my - 5, 10, 10);
    }

    // Draw objects
    map.objects.forEach((o) => {
      const sx = o.x * D.TILE_SIZE - camX;
      const sy = o.y * D.TILE_SIZE - camY;
      if (o.kind === "chest") {
        const open = state.openedObjects.includes(o.id);
        g.fillStyle = open ? "#475569" : "#b45309";
        g.fillRect(sx + 4, sy + 6, 16, 12);
        g.fillStyle = open ? "#94a3b8" : "#fbbf24";
        g.fillRect(sx + 4, sy + 6, 16, 3);
        g.fillRect(sx + 10, sy + 9, 4, 4);
      } else if (o.kind === "ore" && !state.openedObjects.includes(o.id)) {
        g.fillStyle = "#38bdf8";
        g.fillRect(sx + 6, sy + 6, 12, 12);
        g.fillStyle = "#bae6fd";
        g.fillRect(sx + 8, sy + 8, 5, 6);
      } else if (o.kind === "switch") {
        g.fillStyle = "#78350f";
        g.fillRect(sx + 6, sy + 12, 12, 6);
        g.fillStyle = state.flags.cavern_gate_open ? "#22c55e" : "#ef4444";
        g.fillRect(sx + 10, sy + 4, 4, 10);
      } else if (o.kind === "shrine") {
        g.fillStyle = "#cbd5e1";
        g.fillRect(sx + 5, sy + 5, 14, 15);
        g.fillStyle = "#38bdf8";
        g.fillRect(sx + 9, sy + 7, 6, 8);
      }
    });

    // Draw NPCs
    map.npcs.forEach((n) => {
      const sp = S.buildCharSprite(D.NPC_APPEARANCES[n.id], n.dir || "down", 0);
      const sx = n.x * D.TILE_SIZE + 2 - camX;
      const sy = n.y * D.TILE_SIZE + 2 - camY;
      g.drawImage(sp, sx, sy);
      // Quest marker
      if (n.role === "guild" && !state.flags.guild_accepted) {
        g.fillStyle = "#fbbf24";
        g.fillRect(sx + 8, sy - 7, 3, 5);
        g.fillRect(sx + 8, sy - 1, 3, 2);
      }
    });

    // Draw Enemies
    const now = performance.now();
    enemies.forEach((en) => {
      if (en.deadUntil > now) return;
      const sp = S.buildMonsterSprite(en.monster);
      g.drawImage(sp, Math.round(en.x - 12 - camX), Math.round(en.y - 12 - camY));
    });

    // Draw Party (trailing) + Kael
    const activeParty = getActiveParty();
    const frame = Math.floor(animTick) % 2;
    for (let i = activeParty.length - 1; i >= 1; i--) {
      const idx = Math.min(state.trail.length - 1, i * 11);
      const pos = state.trail[idx] || { x: state.x - i * 16, y: state.y, dir: state.dir };
      const sp = S.buildCharSprite(getHeroTpl(activeParty[i].id), pos.dir, frame);
      g.drawImage(sp, Math.round(pos.x - 10 - camX), Math.round(pos.y - 12 - camY));
    }
    const kaelSp = S.buildCharSprite(getHeroTpl("kael"), state.dir, frame);
    g.drawImage(kaelSp, Math.round(state.x - 10 - camX), Math.round(state.y - 12 - camY));

    // Cave torchlight darkness
    if (map.dark) {
      const px = state.x - camX;
      const py = state.y - camY;
      const grad = g.createRadialGradient(px, py, 36, px, py, 165);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(4,4,12,0.88)");
      g.fillStyle = grad;
      g.fillRect(0, 0, canvas.width, canvas.height);
    }

    drawWorldLabels(g, map, camX, camY);
    renderMinimap(map, now);
  }

  function drawPixelSign(g, text, cx, cy, kind) {
    g.font = kind === "city" ? "bold 10px 'Courier New', monospace" : "bold 8px 'Courier New', monospace";
    const w = Math.ceil(g.measureText(text).width) + 8;
    const h = kind === "city" ? 14 : 12;
    const x = Math.round(cx - w / 2);
    const y = Math.round(cy - h / 2);

    g.fillStyle = kind === "city" ? "rgba(15, 23, 42, 0.9)" : "rgba(15, 23, 42, 0.78)";
    g.fillRect(x, y, w, h);
    g.strokeStyle = kind === "city" ? "#fbbf24" : kind === "exit" ? "#38bdf8" : "#c9a25e";
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#000000";
    g.fillText(text, Math.round(cx) + 1, Math.round(cy) + 1);
    g.fillStyle = kind === "city" ? "#fde047" : kind === "exit" ? "#bae6fd" : "#fef3c7";
    g.fillText(text, Math.round(cx), Math.round(cy));
  }

  function drawWorldLabels(g, map, camX, camY) {
    if (!map.labels) return;
    map.labels.forEach((lbl) => {
      const sx = lbl.x * D.TILE_SIZE - camX;
      const sy = lbl.y * D.TILE_SIZE - camY;
      drawPixelSign(g, lbl.text, sx, sy, lbl.kind);
    });
  }

  const MINIMAP_COLORS = {
    grass: "#4d8c3f",
    flower: "#4d8c3f",
    path: "#b8935c",
    cobble: "#94a3b8",
    wall: "#1e293b",
    roof: "#7f1d1d",
    wood: "#78492a",
    tree: "#166534",
    water: "#2563eb",
    bridge: "#92400e",
    cave_floor: "#3f3f46",
    cave_wall: "#18181b",
    crystal: "#6d28d9",
    gate_closed: "#b91c1c",
    hell_floor: "#451a3e",
    hell_wall: "#170917",
    lava: "#dc2626",
    portal: "#a855f7"
  };

  function renderMinimap(map, now) {
    const mc = $("minimap-canvas");
    if (!mc) return;
    const mg = mc.getContext("2d");
    const s = 4; // 28*4=112, 18*4=72
    mg.clearRect(0, 0, mc.width, mc.height);

    for (let y = 0; y < map.grid.length; y++) {
      for (let x = 0; x < map.grid[0].length; x++) {
        const type = getTileAt(map, x, y);
        mg.fillStyle = MINIMAP_COLORS[type] || "#334155";
        mg.fillRect(x * s, y * s, s, s);
      }
    }

    // Portals (cyan)
    mg.fillStyle = "#38bdf8";
    map.portals.forEach((p) => mg.fillRect(p.x * s, p.y * s, s, s));

    // Unopened chests/ore/switch (yellow)
    mg.fillStyle = "#fbbf24";
    map.objects.forEach((o) => {
      if ((o.kind === "chest" || o.kind === "ore") && state.openedObjects.includes(o.id)) return;
      if (o.kind === "switch" && state.flags.cavern_gate_open) return;
      mg.fillRect(o.x * s, o.y * s, s, s);
    });

    // NPCs (green)
    mg.fillStyle = "#4ade80";
    map.npcs.forEach((n) => mg.fillRect(n.x * s, n.y * s, s, s));

    // Alive enemies (red)
    mg.fillStyle = "#ef4444";
    enemies.forEach((en) => {
      if (en.deadUntil > now) return;
      mg.fillRect(Math.floor(en.x / D.TILE_SIZE) * s, Math.floor(en.y / D.TILE_SIZE) * s, s, s);
    });

    // Player Kael (bright white dot)
    const kx = Math.floor(state.x / D.TILE_SIZE) * s;
    const ky = Math.floor(state.y / D.TILE_SIZE) * s;
    mg.fillStyle = "#000000";
    mg.fillRect(kx - 1, ky - 1, s + 2, s + 2);
    mg.fillStyle = "#ffffff";
    mg.fillRect(kx, ky, s, s);
  }

  /* ---------------- TURN-BASED 4-HERO BATTLE ---------------- */
  function startBattle(enemyEntity) {
    A.slash();
    const tmpl = D.MONSTERS[enemyEntity.monster];
    const foes = [{ ...tmpl, maxHp: tmpl.hp, uid: 0, flash: 0 }];
    // Add extra minion for normal encounters
    if (!tmpl.isBoss && Math.random() < 0.55) {
      foes.push({ ...tmpl, name: tmpl.name + " B", maxHp: tmpl.hp, uid: 1, flash: 0 });
    }

    battle = {
      entity: enemyEntity,
      foes,
      partyState: getActiveParty().map((h) => ({ id: h.id, shield: 0, atkBuff: 0, lunge: 0, flash: 0 })),
      tauntTargetId: null,
      turnIndex: 0,
      busy: false,
      fleeing: false
    };

    $("battle-zone-label").textContent = tmpl.isBoss ? `BOSS: ${tmpl.name}` : `Pertempuran di ${D.MAPS[state.mapId].name}`;
    showScreen("battle");
    renderBattleUI(`${foes[0].name} menghadang!`);
    advanceToAliveHero();
  }

  function advanceToAliveHero() {
    const active = getActiveParty();
    while (battle.turnIndex < active.length && active[battle.turnIndex].hp <= 0) {
      battle.turnIndex++;
    }
    if (battle.turnIndex >= active.length) {
      runEnemiesTurn();
    } else {
      const h = active[battle.turnIndex];
      $("battle-turn-label").textContent = `Giliran: ${h.name} (${h.role})`;
      renderBattleCommands(h);
    }
  }

  function renderBattleUI(logMsg = null) {
    if (logMsg) $("battle-log").textContent = logMsg;
    const statusBox = $("battle-party-status");
    statusBox.innerHTML = "";
    const active = getActiveParty();
    active.forEach((h, i) => {
      const ps = battle.partyState[i];
      const card = document.createElement("div");
      card.className = "b-hero-card" + (i === battle.turnIndex && !battle.busy ? " active-turn" : "") + (h.hp <= 0 ? " dead" : "");
      card.innerHTML = `
        <div class="b-hero-top">
          <span>${h.name} ${ps.shield > 0 ? `<small style="color:#38bdf8">[+${ps.shield}]</small>` : ""}</span>
          <span class="role">${h.role}</span>
        </div>
        <div class="bar"><div class="bar-fill hp" style="width:${(h.hp / h.maxHp) * 100}%"></div><span class="bar-label">HP ${h.hp}/${h.maxHp}</span></div>
        <div class="bar"><div class="bar-fill mp" style="width:${(h.mp / h.maxMp) * 100}%"></div><span class="bar-label">MP ${h.mp}/${h.maxMp}</span></div>
      `;
      statusBox.appendChild(card);
    });
  }

  function renderBattleCommands(hero) {
    const tpl = getHeroTpl(hero.id);
    const box = $("battle-actions");
    box.innerHTML = "";
    const cmds = [
      { label: "SERANG", desc: "Serangan fisik", cost: 0, fn: () => heroAction(hero, "attack") },
      ...tpl.skills.map((sk) => ({ label: sk.name, desc: sk.desc, cost: sk.cost, fn: () => heroAction(hero, sk.id, sk.cost) })),
      { label: "BERTAHAN", desc: `+${hero.def + 3} Shield & +3 MP`, cost: 0, fn: () => heroAction(hero, "guard") },
      { label: "TAS (ITEM)", desc: "Potion / Leaf", cost: 0, fn: () => openBattleItemModal(hero) },
      { label: "KABUR", desc: "Keluar battle", cost: 0, disabled: battle.foes.some((f) => f.isBoss), fn: () => fleeBattle() }
    ];
    cmds.forEach((c) => {
      const b = document.createElement("button");
      b.className = "cmd-btn";
      b.disabled = battle.busy || !!c.disabled || hero.mp < c.cost;
      b.innerHTML = `<strong>${c.label}</strong><span>${c.desc}</span>`;
      b.onclick = () => { A.click(); c.fn(); };
      box.appendChild(b);
    });
    renderBattleUI();
  }

  function getAliveFoe() {
    return battle.foes.find((f) => f.hp > 0);
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function heroAction(hero, act, cost = 0) {
    if (battle.busy) return;
    battle.busy = true;
    const idx = getActiveParty().findIndex((h) => h.id === hero.id);
    const ps = battle.partyState[idx];
    const target = getAliveFoe();
    hero.mp = Math.max(0, hero.mp - cost);

    const atkTotal = hero.atk + ps.atkBuff;

    if (act === "attack") {
      const dmg = Math.max(2, atkTotal + Math.floor(Math.random() * 4) - Math.floor(target.def / 2));
      target.hp = Math.max(0, target.hp - dmg);
      target.flash = 0.25;
      ps.lunge = 0.22;
      A.slash();
      renderBattleUI(`${hero.name} menyerang ${target.name} sebesar ${dmg} damage!`);
    } else if (act === "hero_slash") {
      const dmg = Math.round(atkTotal * 1.8) + 2;
      target.hp = Math.max(0, target.hp - dmg);
      target.flash = 0.25;
      ps.lunge = 0.25;
      A.crit();
      renderBattleUI(`Kael melepaskan Heroic Slash (${dmg} damage)!`);
    } else if (act === "rally") {
      battle.partyState.forEach((p) => { p.atkBuff += 3; });
      A.quest();
      renderBattleUI(`Kael menyemangati tim! Seluruh party mendapat +3 ATK!`);
    } else if (act === "taunt") {
      ps.shield += 6 + hero.def;
      battle.tauntTargetId = hero.id;
      A.shield();
      renderBattleUI(`Bram memukul perisainya! Musuh dipaksa menyerang Bram (+${6 + hero.def} Shield).`);
    } else if (act === "shield_wall") {
      battle.partyState.forEach((p) => { p.shield += 6; });
      A.shield();
      renderBattleUI(`Bram membentuk Shield Wall! Seluruh party mendapat +6 Shield.`);
    } else if (act === "fireball") {
      const dmg = atkTotal * 2 + 5;
      target.hp = Math.max(0, target.hp - dmg);
      target.flash = 0.3;
      ps.lunge = 0.2;
      A.magic();
      renderBattleUI(`Lyra menembakkan Fireball sebesar ${dmg} damage ke ${target.name}!`);
    } else if (act === "party_heal") {
      A.heal();
      getActiveParty().forEach((h) => {
        if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + 14 + Math.floor(hero.atk / 2));
      });
      renderBattleUI(`Lyra merapalkan Holy Heal! HP semua rekan pulih.`);
    } else if (act === "backstab") {
      const dmg = atkTotal * 2 + 3;
      target.hp = Math.max(0, target.hp - dmg);
      target.flash = 0.28;
      ps.lunge = 0.25;
      A.crit();
      renderBattleUI(`Vex menusuk titik lemah ${target.name} sebesar ${dmg} CRITICAL damage!`);
    } else if (act === "pilfer") {
      const dmg = atkTotal + 2;
      const stolen = 10 + Math.floor(Math.random() * 10);
      target.hp = Math.max(0, target.hp - dmg);
      state.gold += stolen;
      target.flash = 0.25;
      ps.lunge = 0.22;
      A.coin();
      renderBattleUI(`Vex menyerang (${dmg} dmg) dan mencuri +${stolen} Gold!`);
    } else if (act === "guard") {
      const sh = hero.def + 3;
      ps.shield += sh;
      hero.mp = Math.min(hero.maxMp, hero.mp + 3);
      A.shield();
      renderBattleUI(`${hero.name} bertahan (+${sh} Shield, +3 MP).`);
    }

    await sleep(420);
    if (!getAliveFoe()) {
      await handleBattleWin();
      return;
    }

    battle.busy = false;
    battle.turnIndex++;
    advanceToAliveHero();
  }

  function openBattleItemModal(hero) {
    let html = "";
    Object.values(D.ITEMS).forEach((it) => {
      const cnt = state.inventory[it.id] || 0;
      if (cnt <= 0) return;
      html += `<div class="modal-row">
        <div><strong>${it.name} ×${cnt}</strong><br><small style="color:#94a3b8">${it.desc}</small></div>
        <button class="btn btn-xs btn-primary b-use-item" data-id="${it.id}">Pakai</button>
      </div>`;
    });
    if (!html) html = "<p>Tas kosong.</p>";
    openModal("Pakai Item", html, [{ label: "Batal", cls: "btn-ghost" }]);
    document.querySelectorAll(".b-use-item").forEach((b) => {
      b.onclick = async () => {
        const it = D.ITEMS[b.dataset.id];
        state.inventory[it.id] -= 1;
        closeModal();
        battle.busy = true;
        A.heal();
        if (it.healHp) hero.hp = Math.min(hero.maxHp, hero.hp + it.healHp);
        if (it.healMp) hero.mp = Math.min(hero.maxMp, hero.mp + it.healMp);
        if (it.partyHeal) getActiveParty().forEach((h) => { if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + it.partyHeal); });
        if (it.revive) {
          const fallen = getActiveParty().find((h) => h.hp <= 0);
          if (fallen) fallen.hp = Math.ceil(fallen.maxHp * 0.5);
        }
        renderBattleUI(`${hero.name} memakai ${it.name}!`);
        await sleep(360);
        battle.busy = false;
        battle.turnIndex++;
        advanceToAliveHero();
      };
    });
  }

  async function runEnemiesTurn() {
    battle.busy = true;
    $("battle-turn-label").textContent = "Giliran Musuh!";
    renderBattleUI();
    await sleep(350);

    const active = getActiveParty();
    for (const foe of battle.foes) {
      if (foe.hp <= 0) continue;
      const alive = active.filter((h) => h.hp > 0);
      if (alive.length === 0) break;

      let target = null;
      if (battle.tauntTargetId) {
        target = alive.find((h) => h.id === battle.tauntTargetId) || null;
      }
      if (!target) {
        target = alive[Math.floor(Math.random() * alive.length)];
      }
      const tIdx = active.findIndex((h) => h.id === target.id);
      const ps = battle.partyState[tIdx];

      const raw = foe.atk + Math.floor(Math.random() * 4);
      const dmgAfterDef = Math.max(1, raw - Math.floor(target.def / 2));
      const blocked = Math.min(ps.shield, dmgAfterDef);
      ps.shield -= blocked;
      const net = dmgAfterDef - blocked;
      target.hp = Math.max(0, target.hp - net);
      ps.flash = 0.25;
      net > 0 ? A.hit() : A.shield();
      renderBattleUI(`${foe.name} menyerang ${target.name} (${net} dmg${blocked ? `, ${blocked} ditahan` : ""})!`);
      await sleep(450);
    }

    battle.tauntTargetId = null;
    if (active.every((h) => h.hp <= 0)) {
      A.defeat();
      openModal(
        "Party Tumbang!",
        "<p>Semua anggota party pingsan. Penduduk membawa kalian kembali ke Penginapan Kota Eldoria dengan setengah HP.</p>",
        [
          {
            label: "Bangkit di Kota Eldoria",
            cls: "btn-primary",
            onClick: () => {
              state.party.forEach((h) => { h.hp = Math.ceil(h.maxHp * 0.6); h.mp = h.maxMp; });
              battleCooldown = 2.0;
              enterMap("town", 13 * D.TILE_SIZE + 12, 10 * D.TILE_SIZE + 12);
              showScreen("world");
            }
          }
        ]
      );
      return;
    }

    battle.turnIndex = 0;
    battle.busy = false;
    advanceToAliveHero();
  }

  async function fleeBattle() {
    battleCooldown = 2.2;
    showScreen("world");
    updateWorldHud();
  }

  async function handleBattleWin() {
    A.victory();
    let totalGold = 0;
    let totalExp = 0;
    let slimeKills = 0;
    battle.foes.forEach((f) => {
      totalGold += f.gold;
      totalExp += f.exp;
      if (f.id === "slime") slimeKills++;
      if (f.flag) state.flags[f.flag] = true;
    });

    state.gold += totalGold;
    if (state.flags.leo_quest === 1) state.flags.slimes_killed += slimeKills;

    // Respawn normal field enemies after 25s
    if (!battle.foes.some((f) => f.isBoss)) {
      battle.entity.deadUntil = performance.now() + 25000;
    }

    const levelUps = [];
    getActiveParty().forEach((h) => {
      const tpl = getHeroTpl(h.id);
      h.exp += totalExp;
      while (h.exp >= h.nextExp) {
        h.exp -= h.nextExp;
        h.level += 1;
        h.nextExp = Math.round(h.nextExp * 1.4);
        h.maxHp += tpl.growth.hp;
        h.hp = h.maxHp;
        h.maxMp += tpl.growth.mp;
        h.mp = h.maxMp;
        h.atk += tpl.growth.atk;
        h.def += tpl.growth.def;
        levelUps.push(`${h.name} Lv.${h.level}`);
      }
    });

    saveGame();

    if (state.flags.malakor_defeated) {
      openModal(
        "RAJA IBLIS DIKALAHKAN!",
        `<p><strong>Kael, Bram, Lyra, dan Vex</strong> berhasil menumbangkan <strong>Raja Iblis Malakor</strong>!</p>
         <p style="margin-top:8px">Segel Gua Terkutuk pulih, cahaya kembali menyinari Kerajaan Eldoria, dan nama kalian dikenang sebagai Pahlawan Legendaris!</p>`,
        [
          {
            label: "Kembali ke Kota Eldoria (Free Roam)",
            cls: "btn-primary",
            onClick: () => {
              enterMap("town", 13 * D.TILE_SIZE + 12, 10 * D.TILE_SIZE + 12);
              showScreen("world");
            }
          }
        ]
      );
      return;
    }

    openModal(
      "Kemenangan!",
      `<p>Musuh dikalahkan! Hadiah: <strong style="color:#fbbf24">+${totalGold} Gold</strong>, <strong>+${totalExp} EXP</strong>.</p>
       ${levelUps.length ? `<p style="color:#4ade80;margin-top:6px"><strong>LEVEL UP:</strong> ${levelUps.join(", ")}</p>` : ""}`,
      [
        {
          label: "Lanjut Eksplorasi",
          cls: "btn-primary",
          onClick: () => {
            battleCooldown = 1.6;
            if (battle.foes.some((f) => f.id === "vaelor")) {
              enterMap("cavern");
            }
            showScreen("world");
            updateWorldHud();
          }
        }
      ]
    );
  }

  function renderBattleCanvas(dt) {
    const canvas = $("battle-canvas");
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);

    // Arena background per zone
    const bgMap = { forest: "#1a2e1a", cavern: "#181426", underworld: "#291019", town: "#1e293b" };
    g.fillStyle = bgMap[state.mapId] || "#181426";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(0, 125, canvas.width, 105);

    const active = getActiveParty();
    active.forEach((h, i) => {
      const ps = battle.partyState[i];
      if (ps.lunge > 0) ps.lunge = Math.max(0, ps.lunge - dt);
      if (ps.flash > 0) ps.flash = Math.max(0, ps.flash - dt);

      const x = 95 + (i % 2) * 58 + (ps.lunge > 0 ? 18 : 0);
      const y = 78 + i * 32;
      const pose = ps.lunge > 0 ? "attack" : "idle";
      const sp = S.buildCharSprite(getHeroTpl(h.id), "right", 0, pose);
      g.globalAlpha = h.hp <= 0 ? 0.35 : 1;
      g.drawImage(sp, x, y, 42, 42);
      g.globalAlpha = 1;
      if (ps.shield > 0) {
        g.strokeStyle = "#38bdf8";
        g.lineWidth = 2;
        g.strokeRect(x + 2, y + 2, 38, 38);
      }
    });

    battle.foes.forEach((f, i) => {
      if (f.hp <= 0) return;
      if (f.flash > 0) f.flash = Math.max(0, f.flash - dt);
      const x = 445 + i * 56 + (f.flash > 0 ? 5 : 0);
      const y = 85 + i * 44;
      const size = f.isBoss ? 78 : 54;
      const sp = S.buildMonsterSprite(f.id);
      g.drawImage(sp, x, y, size, size);

      // Enemy HP bar on canvas
      g.fillStyle = "#090d16";
      g.fillRect(x, y - 10, size, 6);
      g.fillStyle = "#ef4444";
      g.fillRect(x, y - 10, Math.round(size * (f.hp / f.maxHp)), 6);
    });
  }

  /* ---------------- UI MODALS (MAP / QUEST / PARTY / SETTINGS) ---------------- */
  function openInteractiveMapModal(selectedMapId = state.mapId) {
    const visited = state.visitedMaps || ["town"];
    const m = D.MAPS[selectedMapId] || D.MAPS[state.mapId];
    const isHere = selectedMapId === state.mapId;

    let tabsHtml = `<div class="world-map-tabs">`;
    Object.values(D.MAPS).forEach((mp) => {
      const unlocked = visited.includes(mp.id);
      const activeCls = mp.id === selectedMapId ? "btn-primary" : "btn-ghost";
      tabsHtml += `<button class="btn btn-xs ${activeCls} map-tab-btn" data-id="${mp.id}" ${unlocked ? "" : "disabled"}>${unlocked ? mp.name.split("—")[0].trim() : "???"}</button>`;
    });
    tabsHtml += `</div>`;

    let wpHtml = `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><small style="color:#94a3b8">Fast Travel:</small>`;
    (m.waypoints || []).forEach((wp, idx) => {
      wpHtml += `<button class="btn btn-xs btn-secondary map-wp-btn" data-idx="${idx}">${wp.name}</button>`;
    });
    wpHtml += `</div>`;

    const bodyHtml = `
      ${tabsHtml}
      <div class="world-map-canvas-wrap">
        <canvas id="interactive-map-canvas" width="448" height="288"></canvas>
      </div>
      <div id="map-hover-info" style="font-size:12px;color:#fef08a">Klik area di peta untuk berjalan/fast-travel ke titik tersebut!</div>
      ${wpHtml}
    `;

    openModal(`Peta Dunia — ${m.name}`, bodyHtml, [{ label: "Tutup", cls: "btn-primary" }]);

    const imc = $("interactive-map-canvas");
    const ig = imc.getContext("2d");
    const s = 16; // 28*16 = 448, 18*16 = 288

    for (let y = 0; y < m.grid.length; y++) {
      for (let x = 0; x < m.grid[0].length; x++) {
        const t = getTileAt(m, x, y);
        ig.fillStyle = MINIMAP_COLORS[t] || "#334155";
        ig.fillRect(x * s, y * s, s, s);
      }
    }

    // Portals, objects, NPCs
    ig.fillStyle = "#38bdf8";
    m.portals.forEach((p) => ig.fillRect(p.x * s + 3, p.y * s + 3, s - 6, s - 6));

    ig.fillStyle = "#fbbf24";
    m.objects.forEach((o) => {
      if ((o.kind === "chest" || o.kind === "ore") && state.openedObjects.includes(o.id)) return;
      if (o.kind === "switch" && state.flags.cavern_gate_open) return;
      ig.fillRect(o.x * s + 4, o.y * s + 4, s - 8, s - 8);
    });

    ig.fillStyle = "#4ade80";
    m.npcs.forEach((n) => ig.fillRect(n.x * s + 4, n.y * s + 4, s - 8, s - 8));

    if (isHere) {
      ig.fillStyle = "#ef4444";
      enemies.forEach((en) => {
        if (en.deadUntil > performance.now()) return;
        ig.fillRect(Math.floor(en.x / D.TILE_SIZE) * s + 4, Math.floor(en.y / D.TILE_SIZE) * s + 4, s - 8, s - 8);
      });
      const kx = Math.floor(state.x / D.TILE_SIZE) * s + 3;
      const ky = Math.floor(state.y / D.TILE_SIZE) * s + 3;
      ig.fillStyle = "#000";
      ig.fillRect(kx - 1, ky - 1, s - 4, s - 4);
      ig.fillStyle = "#fff";
      ig.fillRect(kx, ky, s - 6, s - 6);
    }

    // Building & city names on interactive map
    (m.labels || []).forEach((lbl) => {
      drawPixelSign(ig, lbl.text, lbl.x * s, lbl.y * s, lbl.kind);
    });

    imc.onclick = (ev) => {
      const rect = imc.getBoundingClientRect();
      const tx = Math.floor(((ev.clientX - rect.left) / rect.width) * 28);
      const ty = Math.floor(((ev.clientY - rect.top) / rect.height) * 18);
      const npc = m.npcs.find((n) => Math.abs(n.x - tx) <= 1 && Math.abs(n.y - ty) <= 1);
      const tileType = getTileAt(m, tx, ty);
      if (m.id === "cavern" && !state.flags.cavern_gate_open && tx >= 14) {
        $("map-hover-info").textContent = "Gerbang besi gua masih terkunci! Buka tuas di sisi kiri dulu.";
        return;
      }
      if (D.SOLID_TILES.has(tileType)) {
        $("map-hover-info").textContent = npc ? `NPC: ${npc.name} (klik lantai di dekatnya untuk menuju ke sana)` : "Area terhalang dinding/air/pohon.";
        return;
      }
      A.portal();
      closeModal();
      enterMap(m.id, tx * D.TILE_SIZE + 12, ty * D.TILE_SIZE + 12);
    };

    document.querySelectorAll(".map-tab-btn").forEach((b) => {
      b.onclick = () => { A.click(); openInteractiveMapModal(b.dataset.id); };
    });
    document.querySelectorAll(".map-wp-btn").forEach((b) => {
      b.onclick = () => {
        const wp = m.waypoints[Number(b.dataset.idx)];
        A.portal();
        closeModal();
        enterMap(m.id, wp.x * D.TILE_SIZE + 12, wp.y * D.TILE_SIZE + 12);
      };
    });
  }

  function openQuestModal() {
    const f = state.flags;
    const html = `
      <div class="modal-row"><div><strong>Misi Utama: Ekspedisi Gua Terkutuk</strong><br><small style="color:#fef08a">${getQuestSummary()}</small></div></div>
      <div class="modal-row"><div><strong>Side Quest: Hama Kebun Leo</strong><br><small style="color:#94a3b8">${f.leo_quest === 0 ? "Belum diambil (Bicara ke Warga Leo di Kota)" : f.leo_quest === 1 ? `Aktif: ${f.slimes_killed}/3 Forest Slime` : "Selesai!"}</small></div></div>
      <div class="modal-row"><div><strong>Side Quest: Gerbang Penambang Riko</strong><br><small style="color:#94a3b8">${f.miner_quest === 0 ? "Bicara ke Riko di dekat pintu Gua Terkutuk" : f.miner_quest === 1 ? "Buka Tuas Gerbang Gua lalu lapor ke Riko" : "Selesai!"}</small></div></div>
    `;
    openModal("Buku Misi (Quest Log)", html, [{ label: "Tutup", cls: "btn-primary" }]);
  }

  function openPartyModal() {
    let html = `<p><strong>Anggota Party (${getActiveParty().length}/4)</strong></p>`;
    getActiveParty().forEach((h) => {
      html += `<div class="modal-row">
        <div><strong>${h.name} (${h.role}) — Lv.${h.level}</strong><br><small style="color:#94a3b8">HP ${h.hp}/${h.maxHp} • MP ${h.mp}/${h.maxMp} • ATK ${h.atk} • DEF ${h.def} • Senjata Lv.${h.weaponLv}</small></div>
      </div>`;
    });
    html += `<p style="margin-top:6px"><strong>Tas (Inventory)</strong></p>`;
    Object.values(D.ITEMS).forEach((it) => {
      const cnt = state.inventory[it.id] || 0;
      if (cnt <= 0) return;
      html += `<div class="modal-row">
        <div><strong>${it.name} ×${cnt}</strong><br><small style="color:#94a3b8">${it.desc}</small></div>
        <button class="btn btn-xs btn-primary world-use-item" data-id="${it.id}" ${it.revive ? "disabled" : ""}>Pakai</button>
      </div>`;
    });
    openModal("Party & Tas", html, [{ label: "Tutup", cls: "btn-secondary" }]);
    document.querySelectorAll(".world-use-item").forEach((b) => {
      b.onclick = () => {
        const it = D.ITEMS[b.dataset.id];
        state.inventory[it.id] -= 1;
        A.heal();
        if (it.partyHeal) getActiveParty().forEach((h) => { h.hp = Math.min(h.maxHp, h.hp + it.partyHeal); });
        else if (it.healHp) {
          const low = [...getActiveParty()].sort((a, b2) => (a.hp / a.maxHp) - (b2.hp / b2.maxHp))[0];
          low.hp = Math.min(low.maxHp, low.hp + it.healHp);
        } else if (it.healMp) {
          const low = [...getActiveParty()].sort((a, b2) => (a.mp / a.maxMp) - (b2.mp / b2.maxMp))[0];
          low.mp = Math.min(low.maxMp, low.mp + it.healMp);
        }
        updateWorldHud();
        saveGame();
        openPartyModal();
      };
    });
  }

  function openSettingsModal() {
    openModal(
      "Pengaturan",
      `<div class="modal-row"><span>Efek Suara (SFX)</span><button id="m-sfx" class="btn btn-xs btn-secondary">${A.isMuted() ? "Mati" : "Nyala"}</button></div>
       <div class="modal-row"><span>Data Save</span><button id="m-reset" class="btn btn-xs btn-danger">Hapus Save</button></div>`,
      [{ label: "Tutup", cls: "btn-primary" }]
    );
    $("m-sfx").onclick = () => {
      A.setMuted(!A.isMuted());
      $("m-sfx").textContent = A.isMuted() ? "Mati" : "Nyala";
      if (!A.isMuted()) A.click();
    };
    $("m-reset").onclick = () => {
      localStorage.removeItem(SAVE_KEY);
      $("btn-continue").disabled = true;
      closeModal();
      showScreen("title");
    };
  }

  /* ---------------- MAIN LOOP & INIT ---------------- */
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTime) / 1000 || 0.016);
    lastTime = ts;
    if (currentScreen === "world") {
      updateWorld(dt);
      renderWorld();
    } else if (currentScreen === "battle" && battle) {
      renderBattleCanvas(dt);
    }
    requestAnimationFrame(loop);
  }

  function toggleFullscreen() {
    const target = $("app");
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fsEl) {
      if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
      else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    }
  }

  function syncFullscreenButtons() {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const titleBtn = $("btn-title-fs");
    if (titleBtn) titleBtn.textContent = isFs ? "⛶ KELUAR LAYAR PENUH" : "⛶ LAYAR PENUH";
    [$("btn-hud-fs"), $("btn-battle-fs")].forEach((b) => {
      if (b) b.textContent = isFs ? "🗗" : "⛶";
    });
  }

  function init() {
    // Draw 4 hero previews on Title Screen
    const prev = $("title-party-preview");
    D.PARTY_TEMPLATES.forEach((tpl) => {
      const c = document.createElement("canvas");
      c.width = 20;
      c.height = 20;
      c.getContext("2d").drawImage(S.buildCharSprite(tpl, "down", 0), 0, 0);
      prev.appendChild(c);
    });

    $("btn-continue").disabled = !loadGame();

    $("btn-new-game").onclick = () => {
      A.click();
      state = createNewState();
      enterMap("town");
      showScreen("world");
      startDialog([
        { speaker: "Kael", portrait: getHeroTpl("kael"), text: "Akhirnya aku tiba di Kota Eldoria. Aku harus segera menemui Guild Master Aldric di Gedung Guild (utara alun-alun)!" }
      ]);
    };

    $("btn-continue").onclick = () => {
      A.click();
      const loaded = loadGame();
      if (loaded) {
        state = loaded;
        enterMap(state.mapId);
        showScreen("world");
      }
    };

    $("btn-howto").onclick = () => {
      A.click();
      openModal(
        "Kontrol & Panduan",
        `<p>• <strong>Gerak:</strong> WASD / Panah (atau D-Pad kiri bawah di HP).</p>
         <p>• <strong>Interaksi NPC / Peti / Tuas:</strong> Tekan <strong>E</strong> / <strong>Spasi</strong> / Tombol <strong>AKSI</strong>.</p>
         <p>• <strong>Misi & Party:</strong> Tekan <strong>Q</strong> (Buku Misi) dan <strong>I</strong> (Party & Tas).</p>
         <p>• <strong>Alur Utama:</strong> Guild Eldoria -> Hutan Perbatasan -> Gua Terkutuk (buka tuas & kalahkan Vaelor) -> Dunia Bawah (Raja Iblis Malakor).</p>`,
        [{ label: "Siap!", cls: "btn-primary" }]
      );
    };

    $("btn-settings").onclick = () => { A.click(); openSettingsModal(); };
    $("btn-title-fs").onclick = () => { A.click(); toggleFullscreen(); };
    $("btn-hud-fs").onclick = () => { A.click(); toggleFullscreen(); };
    $("btn-battle-fs").onclick = () => { A.click(); toggleFullscreen(); };
    document.addEventListener("fullscreenchange", syncFullscreenButtons);
    document.addEventListener("webkitfullscreenchange", syncFullscreenButtons);
    $("modal-close-x").onclick = () => { A.click(); closeModal(); };
    $("dialog-box").onclick = () => showNextDialog();
    $("interact-prompt").onclick = () => handleInteract();
    $("btn-touch-interact").onclick = () => handleInteract();
    $("minimap-wrap").onclick = () => { A.click(); openInteractiveMapModal(state.mapId); };
    $("btn-hud-map").onclick = () => { A.click(); openInteractiveMapModal(state.mapId); };
    $("btn-hud-quest").onclick = () => { A.click(); openQuestModal(); };
    $("world-canvas").onclick = (ev) => {
      if (currentScreen !== "world") return;
      if (!$("modal-overlay").classList.contains("hidden")) return;
      if (!$("dialog-box").classList.contains("hidden")) {
        showNextDialog();
        return;
      }
      const c = $("world-canvas");
      const rect = c.getBoundingClientRect();
      const wx = ((ev.clientX - rect.left) / rect.width) * c.width + camPos.x;
      const wy = ((ev.clientY - rect.top) / rect.height) * c.height + camPos.y;

      // If clicking near an NPC/object within interact range, interact immediately
      const inter = findNearestInteractable();
      if (inter) {
        const ix = inter.data.x * D.TILE_SIZE + 12;
        const iy = inter.data.y * D.TILE_SIZE + 12;
        if (Math.hypot(wx - ix, wy - iy) < 22) {
          handleInteract();
          return;
        }
      }
      moveTarget = { x: wx, y: wy };
    };
    $("btn-hud-party").onclick = () => { A.click(); openPartyModal(); };
    $("btn-hud-menu").onclick = () => {
      A.click();
      openModal("Menu Permainan", "<p>Progres tersimpan otomatis.</p>", [
        { label: "Pengaturan", cls: "btn-secondary", onClick: openSettingsModal },
        { label: "Title Screen", cls: "btn-secondary", onClick: () => showScreen("title") },
        { label: "Lanjut", cls: "btn-primary" }
      ]);
    };

    document.querySelectorAll(".dpad-btn").forEach((btn) => {
      const dir = btn.dataset.dir;
      const start = (e) => { e.preventDefault(); touchDir = dir; };
      const end = () => { if (touchDir === dir) touchDir = null; };
      btn.addEventListener("touchstart", start, { passive: false });
      btn.addEventListener("mousedown", start);
      btn.addEventListener("touchend", end);
      btn.addEventListener("mouseup", end);
      btn.addEventListener("mouseleave", end);
    });

    window.addEventListener("keydown", (e) => {
      keys[e.code] = true;
      if (e.code === "KeyE" || e.code === "Space") {
        if (currentScreen === "world") {
          e.preventDefault();
          handleInteract();
        }
      } else if (e.code === "KeyM" && currentScreen === "world") {
        openInteractiveMapModal(state.mapId);
      } else if (e.code === "KeyQ" && currentScreen === "world") {
        openQuestModal();
      } else if (e.code === "KeyI" && currentScreen === "world") {
        openPartyModal();
      } else if (e.code === "KeyF") {
        toggleFullscreen();
      }
    });
    window.addEventListener("keyup", (e) => { keys[e.code] = false; });

    requestAnimationFrame(loop);
  }

  window.addEventListener("DOMContentLoaded", init);
})();
