/**
 * filename: socket/index.js
 * purpose: Master Socket.io handler, wiring per-domain socket modules.
 * key functions: registerMasterHandlers
 * author: RESQ Backend Team
 */

const jwt = require("jsonwebtoken");
const locationSocketHandlers = require("./location.socket");
const dispatchSocketHandlers = require("./dispatch.socket");
const rescueChainSocketHandlers = require("./rescuechain.socket");
const { logInfo, logWarn } = require("../utils/logger");

/**
 * Register master handlers on a Socket.io server.
 * @param {import("socket.io").Server} io
 */
const registerMasterHandlers = (io) => {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      // Allow guest connections (no JWT) for public dashboard / location demo.
      // eslint-disable-next-line no-param-reassign
      socket.user = { userId: null, role: "guest" };
      logWarn("SOCKET", "NO_TOKEN", "Guest socket connection without token");
      return next();
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      // eslint-disable-next-line no-param-reassign
      socket.user = decoded;
      return next();
    } catch (err) {
      logWarn("SOCKET", "JWT_INVALID", err.message);
      return next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.user;
    logInfo("SOCKET", "CONNECTED", { userId: user?.userId || "guest", role: user?.role || "guest" });

    // Base rooms
    if (user?.userId) {
      socket.join(`user:${user.userId}`);
      if (user.ngoId) socket.join(`ngo:${user.ngoId}`);
      if (user.zone) socket.join(`zone:${user.zone}`);
      if (user.role === "vet") socket.join("vets_online");
      if (user.role === "admin") socket.join("admin_room");
    }
    socket.join("public_dashboard");

    locationSocketHandlers(io, socket);
    dispatchSocketHandlers(io, socket);
    rescueChainSocketHandlers(io, socket);

    socket.on("disconnect", (reason) => {
      logInfo("SOCKET", "DISCONNECTED", { userId: user?.userId || "guest", reason });
    });
  });
};

module.exports = registerMasterHandlers;

