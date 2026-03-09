/**
 * filename: routes/auth.routes.js
 * purpose: Auth + OTP + JWT routes for RESQ.
 * key routes: /register, /verify-otp, /resend-otp, /login, /logout, /me
 * author: RESQ Backend Team
 */

const express = require("express");
const authController = require("../controllers/auth.controller");
const { verifyToken } = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/register", authController.register);
router.post("/verify-otp", authController.verifyOtp);
router.post("/resend-otp", authController.resendOtp);
router.post("/login", authController.login);
router.post("/logout", verifyToken, authController.logout);
router.get("/me", verifyToken, authController.me);

module.exports = router;

