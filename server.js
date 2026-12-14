
const express = require("express");
const http = require("http");
const crypto = require("crypto");
const { Server } = require("socket.io");
const { AccessToken } = require("livekit-server-sdk");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  pingInterval: 25000,
  pingTimeout: 20000
});

app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 24;
const SPEECH_SECONDS = 120;

const rooms = new Map();

function makeCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function makeId() {
  return crypto.randomUUID();
}

function alivePlayers(room) {
  return [...room.players.values()].filter(p => p.alive);
}

function playerBySocket(room, socketId) {
  return [...room.players.values()].find(p => p.socketId === socketId);
}

function sendRoom(room, event, data) {
  io.to(room.code).emit(event, data);
}

function log(room, message) {
  room.logs.push(message);
  sendRoom(room, "game:log", { message });
}

function publicPlayers(room) {
  return [...room.players.values()].map(p => ({
    id: p.id,
    name: p.name,
    number: p.number,
    alive: p.alive,
    connected: p.connected
  }));
}

function updatePlayers(room) {
  sendRoom(room, "players:update", {
    players: publicPlayers(room)
  });
}

function getRoom(socket) {
  const code = socket.data.roomCode;
  return code ? rooms.get(code) : null;
}

function checkWinner(room) {
  const alive = alivePlayers(room);
  const mafia = alive.filter(p => p.role === "mafia").length;
  const citizens = alive.length - mafia;

  if (mafia === 0) {
    endGame(room, "citizens");
    return true;
  }

  if (mafia >= citizens) {
    endGame(room, "mafia");
    return true;
  }

  return false;
}

function endGame(room, winner) {
  if (room.ended) return;

  room.ended = true;
  clearTimeout(room.timer);

  sendRoom(room, "game:ended", {
    winner,
    players: [...room.players.values()].map(p => ({
      name: p.name,
      role: p.role,
      alive: p.alive
    }))
  });

  log(
    room,
    winner === "mafia"
      ? "مافیا برنده بازی شد."
      : "شهروندان برنده بازی شدند."
  );
}

function assignRoles(room) {
  const players = [...room.players.values()];

  const mafiaCount = Math.max(1, Math.floor(players.length / 4));

  const roles = [
    ...Array(mafiaCount).fill("mafia"),
    "professional",
    "doctor",
    "detective"
  ];

  while (roles.length < players.length) {
    roles.push("citizen");
  }

  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }

  players.forEach((p, index) => {
    p.role = roles[index];
    p.alive = true;
    p.votes = 0;
  });
}

function startGame(room) {
  if (room.started || room.players.size < 6) return;

  room.started = true;
  room.day = 0;
  room.ended = false;

  assignRoles(room);

  for (const p of room.players.values()) {
    io.to(p.socketId).emit("game:role", {
      role: p.role
    });
  }

  log(room, "بازی شروع شد.");
  startNight(room);
}

function startNight(room) {
  if (room.ended) return;

  room.phase = "night";
  room.day++;

  room.nightActions = {
    mafia: [],
    professional: null,
    doctor: null,
    detective: null
  };

  room.nightQueue = [
    "mafia",
    "professional",
    "doctor",
    "detective"
  ];

  log(room, `شب شماره ${room.day} آغاز شد.`);

  sendRoom(room, "phase:update", {
    phase: "night",
    day: room.day
  });

  runNightStep(room);
}

function runNightStep(room) {
  if (room.ended) return;

  if (!room.nightQueue.length) {
    finishNight(room);
    return;
  }

  const role = room.nightQueue.shift();

  const players = alivePlayers(room);
  const rolePlayers = players.filter(p => p.role === role);

  sendRoom(room, "night:status", {
    message: "شب ادامه دارد..."
  });

  for (const p of rolePlayers) {
    io.to(p.socketId).emit("night:turn", {
      role,
      seconds: 25,
      players: players.map(x => ({
        id: x.id,
        name: x.name,
        number: x.number
      }))
    });
  }

  room.timer = setTimeout(() => {
    runNightStep(room);
  }, 25000);
}

function finishNight(room) {
  if (room.ended) return;

  clearTimeout(room.timer);

  const actions = room.nightActions;
  const mafiaVotes = actions.mafia;

  let mafiaTarget = null;

  if (mafiaVotes.length) {
    const counts = {};

    mafiaVotes.forEach(id => {
      counts[id] = (counts[id] || 0) + 1;
    });

    const sorted = Object.entries(counts)
      .sort((a, b) => b[1] - a[1]);

    mafiaTarget = sorted[0][0];
  }

  let eliminated = null;

  // انتخاب حرفه‌ای
  const professionalTarget = actions.professional;

  if (professionalTarget) {
    const target = room.players.get(professionalTarget);
    const professional = [...room.players.values()]
      .find(p => p.role === "professional" && p.alive);

    if (target && target.alive && professional) {
      target.alive = false;
      eliminated = target;

      if (target.role === "mafia") {
        log(room, "حرفه‌ای یک مافیا را از بازی خارج کرد.");
      } else {
        professional.alive = false;
        log(room, "حرفه‌ای اشتباه کرد و از بازی خارج شد.");
      }
    }
  }

  // نجات دکتر
  const savedTarget = actions.doctor;

  if (mafiaTarget && mafiaTarget !== savedTarget) {
    const target = room.players.get(mafiaTarget);

    if (target && target.alive) {
      target.alive = false;
      eliminated = target;
    }
  }

  if (savedTarget && savedTarget === mafiaTarget) {
    log(room, "دکتر توانست بازیکن موردنظر را نجات دهد.");
    sendRoom(room, "sound:effect", { name: "doctor-save" });
  }

  if (eliminated) {
    log(room, `${eliminated.name} از بازی خارج شد.`);
    sendRoom(room, "player:eliminated", {
      id: eliminated.id,
      name: eliminated.name
    });
  } else {
    log(room, "هیچ بازیکنی در این شب حذف نشد.");
  }

  updatePlayers(room);

  if (checkWinner(room)) return;

  startDay(room);
}

function startDay(room) {
  room.phase = "day";
  room.speakerIndex = 0;

  sendRoom(room, "phase:update", {
    phase: "day",
    day: room.day
  });

  log(room, `روز شماره ${room.day} آغاز شد.`);

  startSpeaker(room);
}

function startSpeaker(room) {
  if (room.ended) return;

  const players = alivePlayers(room);

  if (room.speakerIndex >= players.length) {
    sendRoom(room, "discussion:ended", {});

    if (room.day >= 2) {
      startVoting(room);
    } else {
      startNight(room);
    }

    return;
  }

  const player = players[room.speakerIndex];

  sendRoom(room, "day:speaker", {
    id: player.id,
    name: player.name,
    number: player.number,
    seconds: SPEECH_SECONDS
  });

  io.to(player.socketId).emit("speech:your-turn", {
    seconds: SPEECH_SECONDS
  });

  room.timer = setTimeout(() => {
    room.speakerIndex++;
    startSpeaker(room);
  }, SPEECH_SECONDS * 1000);
}

function startVoting(room) {
  room.phase = "voting";
  room.votes.clear();

  sendRoom(room, "voting:start", {
    players: alivePlayers(room).map(p => ({
      id: p.id,
      name: p.name,
      number: p.number
    }))
  });

  log(room, "رأی‌گیری شروع شد.");
  sendRoom(room, "sound:effect", { name: "voting" });

  room.timer = setTimeout(() => {
    resolveVoting(room);
  }, 60000);
}

function resolveVoting(room) {
  if (room.ended || room.phase !== "voting") return;

  clearTimeout(room.timer);

  const counts = {};

  for (const targetId of room.votes.values()) {
    counts[targetId] = (counts[targetId] || 0) + 1;
  }

  const sorted = Object.entries(counts)
    .sort((a, b) => b[1] - a[1]);

  if (!sorted.length || (sorted[1] && sorted[0][1] === sorted[1][1])) {
    log(room, "رأی‌گیری مساوی شد؛ کسی حذف نشد.");
  } else {
    const target = room.players.get(sorted[0][0]);

    if (target && target.alive) {
      target.alive = false;

      log(room, `${target.name} با رأی‌گیری از بازی خارج شد.`);

      sendRoom(room, "player:eliminated", {
        id: target.id,
        name: target.name
      });
    }
  }

  updatePlayers(room);

  if (checkWinner(room)) return;

  startNight(room);
}

io.on("connection", socket => {
  console.log("Connected:", socket.id);

  socket.on("room:create", ({ name }, callback) => {
    name = String(name || "").trim().slice(0, 25);

    if (!name) {
      return callback?.({ ok: false, error: "نام معتبر نیست." });
    }

    let code = makeCode();
    while (rooms.has(code)) code = makeCode();

    const room = {
      code,
      hostSocket: socket.id,
      players: new Map(),
      started: false,
      ended: false,
      phase: "lobby",
      day: 0,
      timer: null,
      logs: [],
      votes: new Map(),
      nightQueue: [],
      nightActions: {
        mafia: [],
        professional: null,
        doctor: null,
        detective: null
      },
      speakerIndex: 0,
      doctorSelfUsed: false,
      doctorOtherUses: 0,
      detectiveUses: 0
    };

    const player = {
      id: makeId(),
      socketId: socket.id,
      name,
      number: 1,
      role: null,
      alive: true,
      connected: true
    };

    room.players.set(player.id, player);
    rooms.set(code, room);

    socket.join(code);
    socket.data.roomCode = code;
    socket.data.playerId = player.id;

    callback?.({
      ok: true,
      code,
      playerId: player.id,
      host: true
    });

    updatePlayers(room);
  });

  socket.on("room:join", ({ code, name }, callback) => {
    code = String(code || "").trim().toUpperCase();
    name = String(name || "").trim().slice(0, 25);

    const room = rooms.get(code);

    if (!room) {
      return callback?.({ ok: false, error: "اتاق پیدا نشد." });
    }

    if (!name) {
      return callback?.({ ok: false, error: "نام معتبر نیست." });
    }

    if (room.started) {
      return callback?.({ ok: false, error: "بازی شروع شده است." });
    }

    if (room.players.size >= MAX_PLAYERS) {
      return callback?.({ ok: false, error: "ظرفیت اتاق تکمیل است." });
    }

    const player = {
      id: makeId(),
      socketId: socket.id,
      name,
      number: room.players.size + 1,
      role: null,
      alive: true,
      connected: true
    };

    room.players.set(player.id, player);

    socket.join(code);
    socket.data.roomCode = code;
    socket.data.playerId = player.id;

    callback?.({
      ok: true,
      code,
      playerId: player.id,
      host: false
    });

    updatePlayers(room);
  });

  socket.on("game:start", callback => {
    const room = getRoom(socket);

    if (!room) {
      return callback?.({ ok: false, error: "اتاق پیدا نشد." });
    }

    if (room.hostSocket !== socket.id) {
      return callback?.({ ok: false, error: "فقط سازنده اتاق می‌تواند بازی را شروع کند." });
    }

    if (room.players.size < 6) {
      return callback?.({ ok: false, error: "حداقل ۶ بازیکن لازم است." });
    }

    startGame(room);
    callback?.({ ok: true });
  });

  socket.on("night:action", ({ targetId }, callback) => {
    const room = getRoom(socket);
    if (!room || room.phase !== "night") return;

    const player = playerBySocket(room, socket.id);
    const target = room.players.get(targetId);

    if (!player || !player.alive || !target || !target.alive) return;

    if (player.role === "mafia") {
      room.nightActions.mafia.push(targetId);
    }

    if (player.role === "professional") {
      room.nightActions.professional = targetId;
    }

    if (player.role === "doctor") {
      if (targetId === player.id) {
        if (room.doctorSelfUsed) {
          return callback?.({ ok: false, error: "نجات خود قبلاً استفاده شده است." });
        }
        room.doctorSelfUsed = true;
      } else {
        if (room.doctorOtherUses >= 3) {
          return callback?.({ ok: false, error: "تعداد نجات دیگران تمام شده است." });
        }
        room.doctorOtherUses++;
      }

      room.nightActions.doctor = targetId;
    }

    if (player.role === "detective") {
      if (room.detectiveUses >= 2) {
        return callback?.({ ok: false, error: "استعلام‌های کارآگاه تمام شده است." });
      }

      room.detectiveUses++;

      const isMafia = target.role === "mafia";

      io.to(socket.id).emit("detective:result", {
        name: target.name,
        mafia: isMafia
      });
    }

    callback?.({ ok: true });
  });

  socket.on("vote:cast", ({ targetId }, callback) => {
    const room = getRoom(socket);

    if (!room || room.phase !== "voting") return;

    const player = playerBySocket(room, socket.id);
    const target = room.players.get(targetId);

    if (!player || !player.alive || !target || !target.alive) return;

    room.votes.set(player.id, targetId);

    sendRoom(room, "voting:progress", {
      count: room.votes.size,
      total: alivePlayers(room).length
    });

    callback?.({ ok: true });

    if (room.votes.size >= alivePlayers(room).length) {
      resolveVoting(room);
    }
  });

  socket.on("chat:send", ({ message }, callback) => {
    const room = getRoom(socket);
    if (!room) return;

    const player = playerBySocket(room, socket.id);
    if (!player || !player.alive) return;

    message = String(message || "").trim().slice(0, 500);
    if (!message) return;

    if (room.phase === "night") {
      if (player.role !== "mafia") return;

      const mafiaSockets = alivePlayers(room)
        .filter(p => p.role === "mafia")
        .map(p => p.socketId);

      mafiaSockets.forEach(id => {
        io.to(id).emit("chat:message", {
          name: player.name,
          message,
          private: true
        });
      });

      return callback?.({ ok: true });
    }

    sendRoom(room, "chat:message", {
      name: player.name,
      message,
      private: false
    });

    callback?.({ ok: true });
  });

  socket.on("reaction:send", ({ reaction }, callback) => {
    const room = getRoom(socket);
    if (!room || room.phase !== "day") return;

    const player = playerBySocket(room, socket.id);
    if (!player || !player.alive) return;

    if (!["👍", "👎"].includes(reaction)) return;

    sendRoom(room, "reaction:update", {
      playerId: player.id,
      name: player.name,
      reaction
    });

    callback?.({ ok: true });
  });

  socket.on("voice:token", async callback => {
    const room = getRoom(socket);
    const player = room && playerBySocket(room, socket.id);

    if (!room || !player) {
      return callback?.({ ok: false, error: "بازیکن یا اتاق پیدا نشد." });
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      return callback?.({
        ok: false,
        error: "اطلاعات LiveKit تنظیم نشده است."
      });
    }

    try {
      const token = new AccessToken(apiKey, apiSecret, {
        identity: player.id,
        ttl: "2h"
      });

      token.addGrant({
        roomJoin: true,
        room: room.code,
        canPublish: player.alive,
        canSubscribe: true
      });

      const jwt = await token.toJwt();

      callback?.({
        ok: true,
        token: jwt,
        url: livekitUrl
      });
    } catch (error) {
      console.error("LiveKit token error:", error);
      callback?.({
        ok: false,
        error: "ساخت توکن صوتی ناموفق بود."
      });
    }
  });

  socket.on("disconnect", () => {
    const room = getRoom(socket);
    if (!room) return;

    const player = playerBySocket(room, socket.id);
    if (!player) return;

    player.connected = false;

    if (room.hostSocket === socket.id) {
      room.hostSocket = null;
    }

    updatePlayers(room);
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    rooms: rooms.size
  });
});

server.listen(PORT, () => {
  console.log(`MAFIA NIGHT running on port ${PORT}`);
});
    
