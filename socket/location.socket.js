/**
 * filename: socket/location.socket.js
 * purpose: Real-time GPS streaming from rescuers and volunteers.
 * key functions: location:update, location:broadcast
 * author: RESQ Backend Team
 */

const { updateOperatorLocation } = require("../services/location.service");
const { logInfo, logWarn } = require("../utils/logger");

/**
 * Register location-related socket events.
 * @param {import("socket.io").Server} io
 * @param {import("socket.io").Socket} socket
 */
module.exports = (io, socket) => {
  /**
   * @event location:update
   * @description Incoming GPS update from operator/volunteer.
   * @payload { lat: number, lng: number, caseId?: string }
   */
  socket.on("location:update", async (payload) => {
    try {
      const { lat, lng, caseId } = payload || {};
      if (typeof lat !== "number" || typeof lng !== "number") {
        logWarn("SOCKET_LOCATION", "INVALID_PAYLOAD", payload);
        return;
      }

      const user = socket.user || { userId: null, role: "guest" };
      if (user.role === "ngo_operator" && user.userId) {
        await updateOperatorLocation(user.operatorId || user.userId, lat, lng);
      }

      if (caseId) {
        /**
         * @event location:broadcast
         * @description Broadcast updated location to all clients watching a case.
         * @payload { operatorId, lat, lng, timestamp }
         */
        io.to(`case:${caseId}`).emit("location:broadcast", {
          operatorId: user.userId || "guest",
          lat,
          lng,
          timestamp: Date.now(),
        });
      }

      // Also broadcast generic live location to public dashboards
      /**
       * @event location:broadcast
       * @description Broadcast updated location to public dashboard listeners.
       * @payload { operatorId, lat, lng, timestamp }
       */
      io.to("public_dashboard").emit("location:broadcast", {
        operatorId: user.userId || "guest",
        lat,
        lng,
        timestamp: Date.now(),
      });

      logInfo("SOCKET_LOCATION", "UPDATE", { userId: user.userId || "guest", lat, lng });
    } catch (err) {
      logWarn("SOCKET_LOCATION", "UPDATE_FAILED", err.message);
    }
  });

  socket.on("case:join", ({ caseId }) => {
    if (!caseId) return;
    socket.join(`case:${caseId}`);
  });

  socket.on("case:leave", ({ caseId }) => {
    if (!caseId) return;
    socket.leave(`case:${caseId}`);
  });
};

