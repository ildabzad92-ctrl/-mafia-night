
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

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

app.use(express.static("public"));

const rooms = new Map();
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 24;
const DAY_SPEECH_SECONDS = 120;

function code() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function cleanName(value) {
  return String(value || "")
    .trim()
    .replace(/[<>]/g, "")
    .slice(0, 20);
}

function roomPublic(room) {
  return {
    code: room.code,
    name: room.name,
    capacity: room.capacity,
    phase: room.phase,
    day: room.day,
    players: [...room.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      connected: p.connected,
      isHost: p.id === room.hostId
    })),
    hostOnline: !!room.hostSocket
  };
}

function broadcast(room) {
  io.to(room.code).emit("room:update", roomPublic(room));
}

function addLog(room, message) {
  room.log.push({
    text: message,
    at: Date.now()
  });

  if (room.log.length > 100) {
    room.log.shift();
  }

  io.to(room.code).emit("game:log", room.log.slice(-30));
}

function createRoom(socket, data) {
  const name = cleanName(data.name);
  const hostName = cleanName(data.hostName);

  if (!name || !hostName) {
    return socket.emit(
      "error:message",
      "نام اتاق و نام سازنده را وارد کن."
    );
  }

  const capacity = Math.max(
    6,
    Math.min(MAX_PLAYERS, Number(data.capacity) || 8)
  );

  let roomCode;

  do {
    roomCode = code();
  } while (rooms.has(roomCode));

  const room = {
    code: roomCode,
    name,
    capacity,
    hostId: socket.id,
    hostSocket: socket.id,
    players: new Map(),
    phase: "lobby",
    day: 0,
    votes: new Map(),
    nightActions: {},
    nightQueue: [],
    nightStep: 0,
    log: [],
    timer: null,
    speakerIndex: 0
  };

  rooms.set(roomCode, room);
  socket.join(roomCode);

  room.players.set(socket.id, {
    id: socket.id,
    name: hostName,
    alive: true,
    connected: true,
    role: null
  });

  socket.emit("room:created", roomPublic(room));
  broadcast(room);
}

function joinRoom(socket, data) {
  const room = rooms.get(
    String(data.code || "").trim().toUpperCase()
  );

  const name = cleanName(data.name);

  if (!room) {
    return socket.emit("error:message", "اتاقی با این کد پیدا نشد.");
  }

  if (!name) {
    return socket.emit("error:message", "نام بازیکن را وارد کن.");
  }

  if (room.phase !== "lobby") {
    return socket.emit(
      "error:message",
      "بازی شروع شده و ورود بازیکن جدید بسته است."
    );
  }

  if (room.players.size >= room.capacity + 1) {
    return socket.emit(
      "error:message",
      "ظرفیت اتاق تکمیل شده است."
    );
  }

  const duplicate = [...room.players.values()].some(
    p => p.name.toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    return socket.emit(
      "error:message",
      "این نام در اتاق استفاده شده است."
    );
  }

  room.players.set(socket.id, {
    id: socket.id,
    name,
    alive: true,
    connected: true,
    role: null
  });

  socket.join(room.code);

  socket.emit("room:joined", roomPublic(room));
  broadcast(room);
}

function roleList(count) {
  const mafia = Math.max(1, Math.floor(count / 4));

  const roles = Array(mafia).fill("مافیا");

  roles.push("دکتر", "کارآگاه");

  while (roles.length < count) {
    roles.push("شهروند");
  }

  return roles.sort(() => Math.random() - 0.5);
}

function sendPrivateRoles(room) {
  for (const p of room.players.values()) {
    if (!p.role) continue;

    const allies = p.role === "مافیا"
      ? [...room.players.values()]
          .filter(x => x.role === "مافیا" && x.id !== p.id)
          .map(x => x.name)
      : [];

    io.to(p.id).emit("game:role", {
      role: p.role,
      allies
    });
  }
}

function startGame(socket, room) {
  if (socket.id !== room.hostId) {
    return socket.emit(
      "error:message",
      "فقط سازنده اتاق می‌تواند بازی را شروع کند."
    );
  }

  if (room.phase !== "lobby") {
    return socket.emit(
      "error:message",
      "بازی قبلاً شروع شده است."
    );
  }

  const players = [...room.players.values()];

  if (players.length < 6) {
    return socket.emit(
      "error:message",
      "برای شروع حداقل ۶ بازیکن لازم است."
    );
  }

  const roles = roleList(players.length);

  players.forEach((p, i) => {
    p.role = roles[i];
    p.alive = true;
  });

  room.phase = "night";
  room.day = 0;
  room.votes.clear();
  room.nightActions = {};
  room.log = [];

  sendPrivateRoles(room);

  addLog(room, "بازی آغاز شد. شب اول فرا رسیده است.");

  startNight(room);
  broadcast(room);
}

function startNight(room) {
  clearTimeout(room.timer);

  room.phase = "night";
  room.nightActions = {};

  const mafia = [...room.players.values()].filter(
    p => p.alive && p.role === "مافیا"
  );

  const doctor = [...room.players.values()].find(
    p => p.alive && p.role === "دکتر"
  );

  const detective = [...room.players.values()].find(
    p => p.alive && p.role === "کارآگاه"
  );

  room.nightQueue = [];

  if (mafia.length) {
    room.nightQueue.push({
      role: "مافیا",
      ids: mafia.map(p => p.id),
      seconds: 45
    });
  }

  if (doctor) {
    room.nightQueue.push({
      role: "دکتر",
      ids: [doctor.id],
      seconds: 25
    });
  }

  if (detective) {
    room.nightQueue.push({
      role: "کارآگاه",
      ids: [detective.id],
      seconds: 25
    });
  }

  runNightStep(room, 0);
}

function runNightStep(room, index) {
  clearTimeout(room.timer);

  if (index >= room.nightQueue.length) {
    return finishNight(room);
  }

  const step = room.nightQueue[index];

  room.nightStep = index;

  step.ids.forEach(id => {
    io.to(id).emit("night:turn", {
      role: step.role,
      seconds: step.seconds,
      players: [...room.players.values()]
        .filter(p =>
          p.alive &&
          (step.role !== "مافیا" || p.role !== "مافیا")
        )
        .map(p => ({
          id: p.id,
          name: p.name
        }))
    });
  });

  // نقش فعال فقط به بازیکنان همان نقش اعلام می‌شود.
  io.to(room.code).emit("night:status", {
    active: true,
    seconds: step.seconds
  });

  room.timer = setTimeout(() => {
    addLog(room, `نوبت ${step.role} تمام شد.`);
    runNightStep(room, index + 1);
  }, step.seconds * 1000);
}

function finishNight(room) {
  clearTimeout(room.timer);

  const target = room.nightActions.mafia;
  const saved = room.nightActions.doctor;

  if (target && target !== saved) {
    const player = room.players.get(target);

    if (player && player.alive) {
      player.alive = false;
      addLog(room, `صبح شد؛ ${player.name} از بازی خارج شد.`);
    }
  } else {
    addLog(room, "صبح شد؛ کسی از بازی خارج نشد.");
  }

  if (checkWinner(room)) return;

  room.phase = "day";
  room.day++;
  room.speakerIndex = 0;

  broadcast(room);
  startSpeaker(room);
}

function startSpeaker(room) {
  const alive = [...room.players.values()].filter(p => p.alive);

  if (!alive.length) return;

  if (room.speakerIndex >= alive.length) {
    room.phase = "discussion-ended";

    addLog(
      room,
      room.day >= 2
        ? "گفت‌وگو تمام شد؛ رأی‌گیری فعال است."
        : "گفت‌وگو تمام شد؛ رأی‌گیری از روز دوم فعال می‌شود."
    );

    broadcast(room);
    return;
  }

  const player = alive[room.speakerIndex];

  io.to(room.code).emit("day:speaker", {
    id: player.id,
    name: player.name,
    seconds: DAY_SPEECH_SECONDS,
    index: room.speakerIndex + 1,
    total: alive.length
  });

  room.timer = setTimeout(() => {
    room.speakerIndex++;
    startSpeaker(room);
  }, DAY_SPEECH_SECONDS * 1000);
}

function checkWinner(room) {
  const alive = [...room.players.values()].filter(p => p.alive);

  const mafia = alive.filter(
    p => p.role === "مافیا"
  ).length;

  const town = alive.length - mafia;

  if (mafia === 0 || mafia >= town) {
    room.phase = "ended";

    clearTimeout(room.timer);

    addLog(
      room,
      mafia === 0
        ? "شهروندان برنده شدند!"
        : "مافیا برنده شد!"
    );

    broadcast(room);

    return true;
  }

  return false;
}

function handleVote(socket, room, targetId) {
  if (room.phase !== "discussion-ended" || room.day < 2) {
    return socket.emit(
      "error:message",
      "رأی‌گیری از پایان گفت‌وگوی روز دوم فعال می‌شود."
    );
  }

  const voter = room.players.get(socket.id);
  const target = room.players.get(targetId);

  if (!voter || !voter.alive || !target || !target.alive) {
    return;
  }

  if (voter.id === target.id) {
    return socket.emit(
      "error:message",
      "نمی‌توانی به خودت رأی بدهی."
    );
  }

  room.votes.set(socket.id, targetId);

  const alive = [...room.players.values()].filter(p => p.alive);

  io.to(room.code).emit("vote:update", {
    count: room.votes.size,
    total: alive.length
  });

  if (room.votes.size >= alive.length) {
    const counts = {};

    for (const id of room.votes.values()) {
      counts[id] = (counts[id] || 0) + 1;
    }

    const max = Math.max(...Object.values(counts));

    const winners = Object.keys(counts).filter(
      id => counts[id] === max
    );

    if (winners.length === 1) {
      const out = room.players.get(winners[0]);

      if (out) {
        out.alive = false;
        addLog(
          room,
          `${out.name} با رأی‌گیری از بازی خارج شد.`
        );
      }
    } else {
      addLog(room, "رأی‌گیری مساوی شد؛ کسی خارج نشد.");
    }

    room.votes.clear();

    if (!checkWinner(room)) {
      startNight(room);
    }

    broadcast(room);
  }
}

io.on("connection", socket => {
  console.log("Client connected:", socket.id);

  socket.emit("server:connected", true);

  socket.on("room:create", data => {
    createRoom(socket, data || {});
  });

  socket.on("room:join", data => {
    joinRoom(socket, data || {});
  });

  socket.on("game:start", codeValue => {
    const room = rooms.get(
      String(codeValue || "").toUpperCase()
    );

    if (room) {
      startGame(socket, room);
    }
  });

  socket.on("game:vote", data => {
    const room = rooms.get(
      String(data.code || "").toUpperCase()
    );

    if (room) {
      handleVote(socket, room, data.targetId);
    }
  });

  socket.on("night:action", data => {
    const room = rooms.get(
      String(data.code || "").toUpperCase()
    );

    if (!room || room.phase !== "night") return;

    const step = room.nightQueue?.[room.nightStep];

    if (!step || !step.ids.includes(socket.id)) return;

    const player = room.players.get(socket.id);

    if (!player || !player.alive) return;

    const target = room.players.get(data.targetId);

    if (data.targetId && (!target || !target.alive)) return;

    if (target && target.id === socket.id) {
      if (step.role !== "دکتر") return;
    }

    if (step.role === "مافیا") {
      room.nightActions.mafiaVotes =
        room.nightActions.mafiaVotes || {};

      room.nightActions.mafiaVotes[socket.id] =
        data.targetId || null;
    }

    if (step.role === "دکتر") {
      room.nightActions.doctor = data.targetId || null;
    }

    if (step.role === "کارآگاه") {
      const result = target
        ? target.role === "مافیا"
        : false;

      socket.emit("detective:result", {
        name: target?.name || "—",
        mafia: result
      });
    }

    socket.emit("night:submitted", "انتخاب ثبت شد.");

    if (
      step.role === "مافیا" &&
      step.ids.every(id =>
        Object.prototype.hasOwnProperty.call(
          room.nightActions.mafiaVotes || {},
          id
        )
      )
    ) {
      const counts = {};

      Object.values(room.nightActions.mafiaVotes)
        .filter(Boolean)
        .forEach(id => {
          counts[id] = (counts[id] || 0) + 1;
        });

      const ranked = Object.entries(counts)
        .sort((a, b) => b[1] - a[1]);

      room.nightActions.mafia =
        ranked.length &&
        (!ranked[1] || ranked[0][1] > ranked[1][1])
          ? ranked[0][0]
          : null;

      clearTimeout(room.timer);

      addLog(room, "مشورت مافیا تمام شد.");

      runNightStep(room, room.nightStep + 1);

    } else if (step.role !== "مافیا") {
      clearTimeout(room.timer);

      runNightStep(room, room.nightStep + 1);
    }
  });

  socket.on("chat:send", data => {
    const room = rooms.get(
      String(data.code || "").toUpperCase()
    );

    const player = room?.players.get(socket.id);

    if (!room || !player || !player.alive || !data.text) {
      return;
    }

    const message = String(data.text).trim().slice(0, 300);

    if (!message) return;

    if (room.phase === "night" && player.role === "مافیا") {
      for (const member of room.players.values()) {
        if (member.alive && member.role === "مافیا") {
          io.to(member.id).emit("chat:message", {
            name: player.name,
            text: message,
            mafiaOnly: true
          });
        }
      }

    } else if (
      room.phase === "day" ||
      room.phase === "discussion-ended"
    ) {
      io.to(room.code).emit("chat:message", {
        name: player.name,
        text: message,
        mafiaOnly: false
      });
    }
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);

    for (const room of rooms.values()) {
      if (room.players.has(socket.id)) {
        const player = room.players.get(socket.id);

        player.connected = false;

        if (room.hostId === socket.id) {
          room.hostSocket = null;
        }

        broadcast(room);
      }
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`MAFIA NIGHT running on ${PORT}`);
});
    
