/**
 * filename: utils/response.js
 * purpose: Standardized HTTP JSON response helpers for RESQ API.
 * key functions: success, error
 * author: RESQ Backend Team
 */

/**
 * Send a standardized success response.
 * @param {import("express").Response} res
 * @param {any} data
 * @param {string} message
 * @param {number} [statusCode=200]
 */
exports.success = (res, data = null, message = "OK", statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

/**
 * Send a standardized error response.
 * @param {import("express").Response} res
 * @param {string} message
 * @param {number} [statusCode=400]
 * @param {any} [details=null]
 */
exports.error = (res, message = "Request failed", statusCode = 400, details = null) => {
  return res.status(statusCode).json({
    success: false,
    error: message,
    details,
  });
};

