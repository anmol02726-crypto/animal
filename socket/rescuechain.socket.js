/**
 * filename: socket/rescuechain.socket.js
 * purpose: Rescue chain stage update broadcasting to interested clients.
 * key events: case:stage_updated, dashboard:activity
 * author: RESQ Backend Team
 */

const { logInfo } = require("../utils/logger");

/**
 * Register rescue chain socket handlers.
 * @param {import("socket.io").Server} io
 * @param {import("socket.io").Socket} socket
 */
module.exports = (io, socket) => {
  socket.on("dashboard:subscribe", () => {
    socket.join("public_dashboard");
    logInfo("SOCKET_RESCUECHAIN", "DASHBOARD_SUBSCRIBE", { userId: socket.user.userId });
  });
};

