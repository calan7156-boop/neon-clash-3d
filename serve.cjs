const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");

const assets = path.join(__dirname, "dist");
const api = "/arena-api";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const rooms = new Map();
const mime = { ".js": "text/javascript; charset=utf-8", ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon" };

function reply(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}

function lanAddress() {
  const addresses = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const network of list || []) {
      if (network.internal || network.family !== "IPv4" || network.address.startsWith("169.254.")) continue;
      const physical = !/virtual|vmware|wsl|vethernet|hyper-v|docker|vpn|tun|loopback/i.test(name);
      const privateRange = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(network.address);
      addresses.push({ ip: network.address, score: (physical ? 4 : 0) + (privateRange ? 2 : 0) });
    }
  }
  return addresses.sort((a, b) => b.score - a.score)[0]?.ip;
}

function message(seat, payload) {
  if (!seat?.stream || seat.stream.destroyed) return;
  seat.stream.write("data: " + JSON.stringify(payload) + "\n\n");
}

function closeRoom(room, reason) {
  if (!rooms.delete(room.code)) return;
  for (const seat of [room.host, room.guest]) {
    message(seat, { event: "close", reason });
    seat?.stream?.end();
  }
}

function newSeat() {
  return { token: crypto.randomBytes(24).toString("hex"), stream: null, created: Date.now() };
}

function newRoom() {
  let code;
  do {
    code = "L" + Array.from({ length: 5 }, () => alphabet[crypto.randomInt(alphabet.length)]).join("");
  } while (rooms.has(code));
  const room = { code, host: newSeat(), guest: null, ready: false, lastAction: Date.now() };
  rooms.set(code, room);
  return room;
}

async function readBatch(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 192 * 1024) throw new Error("数据包过大");
    chunks.push(chunk);
  }
  const batch = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!Array.isArray(batch) || !batch.length || batch.length > 48 || batch.some(item => item === null || typeof item !== "object" || Array.isArray(item))) throw new Error("数据包无效");
  return batch;
}

async function roomRequest(req, res, url) {
  if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return reply(res, 403, { error: "访问来源无效" });
  if (url.pathname === api + "/meta" && req.method === "GET") {
    return reply(res, 200, { service: "stick-arena-rooms-v1", lan: lanAddress() || null });
  }
  if (url.pathname === api + "/rooms" && req.method === "POST") {
    if (rooms.size >= 128) return reply(res, 503, { error: "房间已满，请稍后再试" });
    const room = newRoom();
    return reply(res, 201, { code: room.code, token: room.host.token });
  }
  const route = /^\/arena-api\/rooms\/([A-Z2-9]{6})\/(join|events|data|leave)$/.exec(url.pathname);
  if (!route) return reply(res, 404, { error: "房间地址无效" });
  const room = rooms.get(route[1]);
  if (!room) return reply(res, 404, { error: "房间不存在或已关闭" });
  const action = route[2];
  if (action === "join" && req.method === "POST") {
    if (room.guest) return reply(res, 409, { error: "这个房间已经有两位玩家" });
    room.guest = newSeat();
    room.lastAction = Date.now();
    return reply(res, 200, { code: room.code, token: room.guest.token });
  }
  const token = action === "events" ? url.searchParams.get("ticket") : (req.headers.authorization || "").replace(/^Bearer /, "");
  const seat = [room.host, room.guest].find(s => s && s.token === token);
  if (!seat) return reply(res, 403, { error: "房间凭证无效，请重新加入" });
  if (action === "events" && req.method === "GET") {
    if (seat.stream) return reply(res, 409, { error: "房间已经连接" });
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no", Connection: "keep-alive" });
    res.flushHeaders();
    seat.stream = res;
    message(seat, { event: "listening" });
    res.on("close", () => closeRoom(room, "对手已离开房间"));
    if (room.host.stream && room.guest?.stream && !room.ready) {
      room.ready = true;
      message(room.host, { event: "ready" });
      message(room.guest, { event: "ready" });
    }
    return;
  }
  if (action === "leave" && req.method === "POST") {
    closeRoom(room, "对手已离开房间");
    return reply(res, 200, { ok: true });
  }
  if (action === "data" && req.method === "POST") {
    const other = seat === room.host ? room.guest : room.host;
    if (!room.ready || !other?.stream) return reply(res, 409, { error: "对手尚未连接" });
    let items;
    try { items = await readBatch(req); } catch { return reply(res, 400, { error: "数据包无效或过大" }); }
    if (other.stream.writableLength > 512 * 1024) {
      closeRoom(room, "网络连接过慢，请重新加入");
      return reply(res, 409, { error: "网络连接过慢，请重新加入" });
    }
    room.lastAction = Date.now();
    message(other, { event: "data", items });
    return reply(res, 200, { ok: true });
  }
  reply(res, 405, { error: "操作无效" });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://arena.local");
    if (url.pathname.startsWith(api + "/")) return await roomRequest(req, res, url);
    if (!["GET", "HEAD"].includes(req.method)) return reply(res, 405, { error: "操作无效" });
    const requested = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const filename = path.resolve(assets, "." + requested);
    if (!filename.startsWith(assets + path.sep) || requested.includes("\0") || requested.split(/[\\/]/).some(part => part.startsWith("."))) return reply(res, 404, { error: "文件不存在" });
    const details = await fs.promises.stat(filename).catch(() => null);
    if (!details?.isFile()) return reply(res, 404, { error: "文件不存在" });
    res.writeHead(200, { "Content-Type": mime[path.extname(filename).toLowerCase()] || "application/octet-stream", "Content-Length": details.size, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filename).on("error", () => res.destroy()).pipe(res);
  } catch {
    if (res.headersSent) res.destroy();
    else reply(res, 400, { error: "请求无效" });
  }
});

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const seats = [room.host, room.guest].filter(Boolean);
    if (now - room.lastAction > 45 * 60 * 1000 || seats.some(s => !s.stream && now - s.created > 30000)) {
      closeRoom(room, "房间等待超时，请重新创建");
    } else {
      for (const seat of seats) seat.stream?.write(": heartbeat\n\n");
    }
  }
}, 10000).unref();

const portArgument = process.argv.indexOf("--port");
const port = Number(portArgument >= 0 ? process.argv[portArgument + 1] : process.env.PORT || 4173);
server.on("error", err => {
  console.error(err.code === "EADDRINUSE" ? "端口 " + port + " 正在使用，请用 --port 指定其他端口。" : err.message);
  process.exitCode = 1;
});
server.listen(port, "0.0.0.0", () => {
  const runningPort = server.address().port;
  console.log("本机  http://localhost:" + runningPort);
  const lan = lanAddress();
  if (lan) console.log("同一局域网  http://" + lan + ":" + runningPort);
  if (process.platform === "win32" && process.argv.includes("--open")) {
    const { spawn } = require("node:child_process");
    const browser = spawn("explorer.exe", ["http://localhost:" + runningPort], { detached: true, stdio: "ignore", windowsHide: true });
    browser.on("error", () => console.log("请在浏览器中打开上方本机地址。"));
    browser.unref();
  }
});
