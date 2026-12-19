(function () {
  "use strict";

  const cache = {};

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  // Draw crisp 16x16 humanoid pixel character
  function buildCharSprite(cfg, dir = "down", frame = 0, pose = "idle") {
    const key = `char_${cfg.id}_${dir}_${frame}_${pose}`;
    if (cache[key]) return cache[key];

    const c = makeCanvas(20, 20);
    const g = c.getContext("2d");
    const step = frame % 2 === 1 ? 1 : 0;

    // Shadow
    px(g, 5, 17, 10, 2, "rgba(0,0,0,0.4)");

    // Legs
    if (dir === "left" || dir === "right") {
      px(g, 8 - step, 14, 2, 4, "#2d241e");
      px(g, 10 + step, 14, 2, 4, "#2d241e");
    } else {
      px(g, 6, 14 + (step ? 0 : 1), 3, 3, "#2d241e");
      px(g, 11, 14 + (step ? 1 : 0), 3, 3, "#2d241e");
    }

    // Cape / Cloak back
    if (cfg.cape) {
      if (dir === "up") {
        px(g, 5, 7, 10, 8, cfg.cape);
      } else {
        px(g, 4, 8, 12, 7, cfg.cape);
      }
    }

    // Torso
    px(g, 6, 8, 8, 6, cfg.body);
    if (cfg.trim) px(g, 8, 9, 4, 4, cfg.trim);
    px(g, 6, 12, 8, 2, "#4a3222"); // belt

    // Head
    px(g, 6, 2, 8, 6, "#f5cba7");
    if (dir !== "up") {
      // Eyes
      if (dir === "left") {
        px(g, 7, 5, 1, 2, "#1e293b");
      } else if (dir === "right") {
        px(g, 12, 5, 1, 2, "#1e293b");
      } else {
        px(g, 7, 5, 1, 2, "#1e293b");
        px(g, 12, 5, 1, 2, "#1e293b");
      }
    }

    // Hair / Hat / Hood
    if (cfg.hat === "mage") {
      px(g, 4, 2, 12, 2, "#5b21b6");
      px(g, 6, 0, 8, 2, "#7c3aed");
      px(g, 8, -1, 4, 2, "#a855f7");
      px(g, 5, 4, 1, 4, cfg.hair);
      px(g, 14, 4, 1, 4, cfg.hair);
    } else if (cfg.hat === "hood") {
      px(g, 5, 1, 10, 3, "#14532d");
      px(g, 5, 3, 2, 4, "#14532d");
      if (dir === "up") px(g, 5, 2, 10, 6, "#14532d");
    } else {
      px(g, 5, 1, 10, 3, cfg.hair);
      if (dir === "up") px(g, 5, 2, 10, 6, cfg.hair);
      else {
        px(g, 5, 3, 1, 3, cfg.hair);
        px(g, 14, 3, 1, 3, cfg.hair);
      }
      if (cfg.beard && dir !== "up") {
        px(g, 6, 7, 8, 2, cfg.hair);
      }
    }

    // Weapon / Shield
    if (cfg.weapon === "sword") {
      const sx = pose === "attack" ? 15 : 14;
      const sy = pose === "attack" ? 7 : 5;
      px(g, sx, sy, 2, 6, "#e2e8f0");
      px(g, sx - 1, sy + 5, 4, 1, "#fbbf24");
    } else if (cfg.weapon === "shield") {
      px(g, 2, 8, 4, 6, "#94a3b8");
      px(g, 3, 9, 2, 4, "#fbbf24");
      px(g, 14, 8, 2, 5, "#cbd5e1");
    } else if (cfg.weapon === "staff") {
      px(g, 15, 4, 1, 11, "#78350f");
      px(g, 14, 2, 3, 3, "#38bdf8");
    } else if (cfg.weapon === "dagger") {
      px(g, 14, 9, 3, 2, "#e2e8f0");
      px(g, 3, 9, 2, 2, "#e2e8f0");
    }

    cache[key] = c;
    return c;
  }

  function buildMonsterSprite(id) {
    const key = `mon_${id}`;
    if (cache[key]) return cache[key];
    const c = makeCanvas(24, 24);
    const g = c.getContext("2d");

    if (id === "slime") {
      px(g, 5, 11, 14, 9, "#16a34a");
      px(g, 7, 8, 10, 4, "#22c55e");
      px(g, 8, 13, 2, 3, "#052e16");
      px(g, 14, 13, 2, 3, "#052e16");
      px(g, 8, 10, 2, 1, "#bbf7d0");
    } else if (id === "goblin") {
      px(g, 8, 15, 3, 5, "#3f6212");
      px(g, 13, 15, 3, 5, "#3f6212");
      px(g, 7, 9, 10, 7, "#713f12");
      px(g, 7, 3, 10, 6, "#65a30d");
      px(g, 4, 5, 3, 2, "#65a30d");
      px(g, 17, 5, 3, 2, "#65a30d");
      px(g, 9, 5, 2, 2, "#dc2626");
      px(g, 13, 5, 2, 2, "#dc2626");
      px(g, 17, 8, 2, 7, "#94a3b8");
    } else if (id === "bat") {
      px(g, 2, 7, 5, 5, "#581c87");
      px(g, 17, 7, 5, 5, "#581c87");
      px(g, 8, 6, 8, 9, "#7e22ce");
      px(g, 9, 9, 2, 2, "#fde047");
      px(g, 13, 9, 2, 2, "#fde047");
    } else if (id === "skeleton") {
      px(g, 8, 15, 2, 6, "#cbd5e1");
      px(g, 14, 15, 2, 6, "#cbd5e1");
      px(g, 7, 9, 10, 6, "#475569");
      px(g, 9, 10, 6, 4, "#e2e8f0");
      px(g, 8, 2, 8, 7, "#f1f5f9");
      px(g, 9, 5, 2, 2, "#7c3aed");
      px(g, 13, 5, 2, 2, "#7c3aed");
      px(g, 17, 6, 2, 10, "#94a3b8");
    } else if (id === "vaelor") {
      px(g, 6, 15, 4, 6, "#450a0a");
      px(g, 14, 15, 4, 6, "#450a0a");
      px(g, 5, 7, 14, 9, "#991b1b");
      px(g, 7, 1, 10, 7, "#b91c1c");
      px(g, 5, 0, 2, 3, "#fde047");
      px(g, 17, 0, 2, 3, "#fde047");
      px(g, 9, 4, 2, 2, "#fef08a");
      px(g, 13, 4, 2, 2, "#fef08a");
      px(g, 19, 3, 3, 13, "#f97316");
    } else if (id === "imp") {
      px(g, 8, 15, 3, 5, "#881337");
      px(g, 13, 15, 3, 5, "#881337");
      px(g, 7, 8, 10, 7, "#e11d48");
      px(g, 8, 3, 8, 6, "#f43f5e");
      px(g, 8, 1, 2, 2, "#fde047");
      px(g, 14, 1, 2, 2, "#fde047");
      px(g, 9, 5, 2, 2, "#fef08a");
      px(g, 13, 5, 2, 2, "#fef08a");
    } else {
      // Malakor, Demon King
      px(g, 4, 7, 16, 14, "#3b0764");
      px(g, 6, 8, 12, 10, "#581c87");
      px(g, 8, 9, 8, 6, "#1e1b4b");
      px(g, 7, 1, 10, 7, "#7e22ce");
      px(g, 4, 0, 3, 4, "#fbbf24");
      px(g, 17, 0, 3, 4, "#fbbf24");
      px(g, 10, 0, 4, 2, "#fbbf24");
      px(g, 9, 4, 2, 2, "#ef4444");
      px(g, 13, 4, 2, 2, "#ef4444");
      px(g, 20, 2, 3, 16, "#dc2626");
    }
    cache[key] = c;
    return c;
  }

  function drawPortrait(canvas, cfg, expr = "normal") {
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    px(g, 0, 0, 48, 48, "#1e293b");
    if (cfg.isMonster) {
      const m = buildMonsterSprite(cfg.id);
      g.drawImage(m, 6, 6, 36, 36);
      return;
    }
    // Shoulders / Cloak
    px(g, 8, 32, 32, 16, cfg.cape || cfg.body);
    px(g, 12, 34, 24, 14, cfg.body);
    if (cfg.trim) px(g, 18, 36, 12, 12, cfg.trim);
    // Face
    px(g, 13, 12, 22, 20, "#f5cba7");
    // Eyes
    if (expr === "happy") {
      px(g, 17, 21, 4, 2, "#1e293b");
      px(g, 27, 21, 4, 2, "#1e293b");
    } else {
      px(g, 17, 20, 3, 4, "#1e293b");
      px(g, 28, 20, 3, 4, "#1e293b");
      px(g, 18, 20, 1, 1, "#fff");
      px(g, 29, 20, 1, 1, "#fff");
    }
    if (expr === "angry") {
      px(g, 16, 18, 5, 2, "#7f1d1d");
      px(g, 27, 18, 5, 2, "#7f1d1d");
    }
    // Mouth
    if (expr === "happy") px(g, 21, 27, 6, 2, "#9a3412");
    else if (expr === "alert") px(g, 22, 27, 4, 3, "#7f1d1d");
    else px(g, 21, 28, 6, 1, "#7c2d12");

    // Hair/Hat
    if (cfg.hat === "mage") {
      px(g, 6, 10, 36, 4, "#5b21b6");
      px(g, 12, 3, 24, 8, "#7c3aed");
      px(g, 10, 14, 4, 18, cfg.hair);
      px(g, 34, 14, 4, 18, cfg.hair);
    } else if (cfg.hat === "hood") {
      px(g, 9, 6, 30, 8, "#14532d");
      px(g, 9, 12, 5, 20, "#14532d");
      px(g, 34, 12, 5, 20, "#14532d");
      px(g, 14, 12, 20, 5, cfg.hair);
    } else {
      px(g, 11, 7, 26, 7, cfg.hair);
      px(g, 11, 13, 3, 8, cfg.hair);
      px(g, 34, 13, 3, 8, cfg.hair);
      if (cfg.beard) px(g, 14, 28, 20, 5, cfg.hair);
    }
  }

  // Crisp 24x24 pixel tile renderer
  function buildTile(type) {
    const key = `tile_${type}`;
    if (cache[key]) return cache[key];
    const c = makeCanvas(24, 24);
    const g = c.getContext("2d");

    if (type === "grass") {
      px(g, 0, 0, 24, 24, "#4d8c3f");
      px(g, 3, 5, 2, 2, "#6ab04c");
      px(g, 15, 14, 2, 2, "#6ab04c");
      px(g, 19, 4, 2, 2, "#3b7230");
    } else if (type === "flower") {
      px(g, 0, 0, 24, 24, "#4d8c3f");
      px(g, 6, 6, 3, 3, "#fef08a");
      px(g, 15, 15, 3, 3, "#f9a8d4");
    } else if (type === "path") {
      px(g, 0, 0, 24, 24, "#b8935c");
      px(g, 4, 4, 4, 3, "#a17c46");
      px(g, 14, 14, 5, 3, "#cbb07a");
    } else if (type === "cobble") {
      px(g, 0, 0, 24, 24, "#64748b");
      px(g, 1, 1, 10, 10, "#94a3b8");
      px(g, 13, 1, 10, 10, "#7c8ba1");
      px(g, 1, 13, 10, 10, "#7c8ba1");
      px(g, 13, 13, 10, 10, "#94a3b8");
    } else if (type === "wall") {
      px(g, 0, 0, 24, 24, "#334155");
      px(g, 1, 2, 10, 9, "#475569");
      px(g, 13, 2, 10, 9, "#475569");
      px(g, 0, 13, 24, 10, "#1e293b");
    } else if (type === "roof") {
      px(g, 0, 0, 24, 24, "#7f1d1d");
      px(g, 0, 4, 24, 3, "#991b1b");
      px(g, 0, 12, 24, 3, "#991b1b");
      px(g, 0, 20, 24, 3, "#450a0a");
    } else if (type === "wood") {
      px(g, 0, 0, 24, 24, "#78492a");
      px(g, 0, 7, 24, 1, "#543018");
      px(g, 0, 15, 24, 1, "#543018");
    } else if (type === "tree") {
      px(g, 0, 0, 24, 24, "#4d8c3f");
      px(g, 9, 15, 6, 8, "#6d4c2f");
      px(g, 3, 2, 18, 14, "#1e5631");
      px(g, 5, 4, 14, 10, "#2e7d32");
      px(g, 7, 5, 6, 4, "#4caf50");
    } else if (type === "water") {
      px(g, 0, 0, 24, 24, "#1d4ed8");
      px(g, 3, 6, 7, 2, "#60a5fa");
      px(g, 12, 16, 8, 2, "#60a5fa");
    } else if (type === "cave_floor") {
      px(g, 0, 0, 24, 24, "#27272a");
      px(g, 5, 7, 3, 2, "#3f3f46");
      px(g, 16, 17, 4, 2, "#18181b");
    } else if (type === "cave_wall") {
      px(g, 0, 0, 24, 24, "#18181b");
      px(g, 2, 2, 20, 14, "#2e2e38");
      px(g, 5, 5, 4, 4, "#6d28d9"); // crystal hint
    } else if (type === "crystal") {
      px(g, 0, 0, 24, 24, "#27272a");
      px(g, 8, 4, 8, 16, "#7c3aed");
      px(g, 10, 6, 4, 10, "#c4b5fd");
    } else if (type === "gate_closed") {
      px(g, 0, 0, 24, 24, "#27272a");
      px(g, 2, 2, 20, 20, "#451a03");
      px(g, 6, 2, 2, 20, "#94a3b8");
      px(g, 11, 2, 2, 20, "#94a3b8");
      px(g, 16, 2, 2, 20, "#94a3b8");
    } else if (type === "hell_floor") {
      px(g, 0, 0, 24, 24, "#291528");
      px(g, 4, 5, 4, 3, "#451a3e");
      px(g, 15, 16, 4, 3, "#1a0b1a");
    } else if (type === "hell_wall") {
      px(g, 0, 0, 24, 24, "#170917");
      px(g, 2, 2, 20, 16, "#3b0764");
      px(g, 4, 18, 16, 4, "#991b1b");
    } else if (type === "lava") {
      px(g, 0, 0, 24, 24, "#dc2626");
      px(g, 4, 5, 8, 4, "#f97316");
      px(g, 11, 15, 9, 4, "#fbbf24");
    } else if (type === "portal") {
      px(g, 0, 0, 24, 24, "#1e1b4b");
      px(g, 4, 4, 16, 16, "#7c3aed");
      px(g, 7, 7, 10, 10, "#38bdf8");
      px(g, 10, 10, 4, 4, "#ffffff");
    } else if (type === "bridge") {
      px(g, 0, 0, 24, 24, "#92400e");
      px(g, 0, 0, 24, 2, "#451a03");
      px(g, 0, 22, 24, 2, "#451a03");
      px(g, 5, 2, 1, 20, "#78350f");
      px(g, 12, 2, 1, 20, "#78350f");
      px(g, 19, 2, 1, 20, "#78350f");
    }
    cache[key] = c;
    return c;
  }

  window.PixelSprites = { buildCharSprite, buildMonsterSprite, drawPortrait, buildTile };
})();
