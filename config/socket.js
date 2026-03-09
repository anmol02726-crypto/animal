/**
 * filename: config/socket.js
 * purpose: Socket.io server initialization and namespace wiring.
 * key functions: initSocket
 * author: RESQ Backend Team
 */

const { Server } = require("socket.io");
const { logInfo } = require("../utils/logger");
const registerMasterHandlers = require("../socket");

/**
 * Initialize Socket.io with JWT auth handshake.
 * @param {import("http").Server} httpServer
 * @returns {Server}
 */
const initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || "http://localhost:3000",
      methods: ["GET", "POST", "PATCH", "DELETE"],
      credentials: true,
    },
  });

  registerMasterHandlers(io);

  logInfo("SOCKET", "INIT", "Socket.io server initialized");
  return io;
};

module.exports = {
  initSocket,
};

