/**
 * filename: socket/dispatch.socket.js
 * purpose: Dispatch-related real-time events for operators and NGOs.
 * key events: dispatch:assigned, dispatch:accept
 * author: RESQ Backend Team
 */

const { logInfo } = require("../utils/logger");

/**
 * Register dispatch-related socket handlers.
 * @param {import("socket.io").Server} io
 * @param {import("socket.io").Socket} socket
 */
module.exports = (io, socket) => {
  /**
   * @event dispatch:accept
   * @description Operator accepts a dispatch assignment.
   * @payload { caseId: string }
   */
  socket.on("dispatch:accept", ({ caseId }) => {
    if (!caseId) return;
    // For hackathon scope, simply broadcast acceptance; HTTP route performs DB updates.
    /**
     * @event dispatch:accepted
     * @description Broadcast that a dispatch has been accepted by an operator.
     * @payload { caseId, operatorId }
     */
    io.to(`case:${caseId}`).emit("dispatch:accepted", {
      caseId,
      operatorId: socket.user.userId,
    });
    logInfo("SOCKET_DISPATCH", "ACCEPT", { caseId, operatorId: socket.user.userId });
  });
};

