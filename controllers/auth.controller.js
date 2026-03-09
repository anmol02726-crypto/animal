/**
 * filename: controllers/auth.controller.js
 * purpose: Implement auth flows: register, OTP verify, login, logout, me.
 * key functions: register, verifyOtp, resendOtp, login, logout, me
 * author: RESQ Backend Team
 */

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");
const { getPool } = require("../config/db");
const { success, error } = require("../utils/response");
const { logInfo, logError } = require("../utils/logger");
const { generateOTP, storeOTP, verifyOTP, incrementAttempts, isLockedOut, setCooldown, isOnCooldown } = require("../services/otp.service");
const { sendOTP } = require("../services/sms.service");
const { sendWelcomeEmail } = require("../services/email.service");
const { Joi } = require("../middleware/validate.middleware");

dotenv.config();

const pool = getPool();
const SALT_ROUNDS = 12;

const registerSchema = Joi.object({
  full_name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().max(150).required(),
  phone: Joi.string().min(8).max(15).required(),
  password: Joi.string().min(8).max(128).required(),
  role: Joi.string()
    .valid("citizen", "ngo_operator", "vet", "admin", "volunteer")
    .required(),
  ngo_registration_id: Joi.string().allow(null, ""),
});

const register = async (req, res) => {
  try {
    const { error: validationError, value } = registerSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (validationError) {
      const details = validationError.details.map((d) => ({
        field: d.path.join("."),
        message: d.message,
      }));
      return error(res, "Validation failed", 422, details);
    }

    const { full_name, email, phone, password, role, ngo_registration_id } = value;

    const existing = await pool.query("SELECT id FROM users WHERE email = $1 OR phone = $2", [email, phone]);
    if (existing.rowCount > 0) {
      return error(res, "User with this email or phone already exists", 400);
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const userResult = await pool.query(
      "INSERT INTO users (full_name, email, phone, password_hash, role, is_verified) VALUES ($1,$2,$3,$4,$5,FALSE) RETURNING id, role",
      [full_name, email, phone, passwordHash, role]
    );

    const userId = userResult.rows[0].id;
    let ngoId = null;

    if (role === "ngo_operator" && ngo_registration_id) {
      const ngoResult = await pool.query("SELECT id FROM ngos WHERE registration_id = $1", [ngo_registration_id]);
      if (ngoResult.rowCount === 0) {
        return error(res, "Invalid NGO registration id", 400);
      }
      ngoId = ngoResult.rows[0].id;
      await pool.query(
        "INSERT INTO ngo_operators (user_id, ngo_id, role_in_ngo, is_available) VALUES ($1, $2, 'operator', TRUE)",
        [userId, ngoId]
      );
    }

    const otp = generateOTP();
    await storeOTP(phone, otp);
    sendOTP(phone, otp, { userId });
    sendWelcomeEmail(email, full_name, role);

    logInfo("AUTH", "REGISTER", { userId, role });
    return success(res, { userId }, "OTP sent to phone", 201);
  } catch (err) {
    logError("AUTH", "REGISTER_FAILED", err.message);
    return error(res, "Unable to register user", 500);
  }
};

const verifyOtpSchema = Joi.object({
  phone: Joi.string().min(8).max(15).required(),
  otp: Joi.string().min(4).max(10).required(),
});

const verifyOtp = async (req, res) => {
  try {
    const { error: validationError, value } = verifyOtpSchema.validate(req.body);
    if (validationError) {
      return error(res, "Validation failed", 422);
    }
    const { phone, otp } = value;

    if (await isLockedOut(phone)) {
      return error(res, "Too many attempts. Try again later.", 429);
    }

    const isValid = await verifyOTP(phone, otp);
    if (!isValid) {
      const attempts = await incrementAttempts(phone);
      const remaining = Math.max(0, 5 - attempts);
      return error(res, "Invalid OTP", 400, { attemptsRemaining: remaining });
    }

    const userResult = await pool.query(
      "UPDATE users SET is_verified = TRUE WHERE phone = $1 RETURNING id, full_name, email, role, zone",
      [phone]
    );
    if (userResult.rowCount === 0) {
      return error(res, "User not found", 404);
    }

    const user = userResult.rows[0];
    const tokenPayload = {
      userId: user.id,
      role: user.role,
      zone: user.zone,
      isVerified: true,
    };
    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });

    return success(
      res,
      {
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
        },
      },
      "Phone verified"
    );
  } catch (err) {
    logError("AUTH", "VERIFY_OTP_FAILED", err.message);
    return error(res, "Unable to verify OTP", 500);
  }
};

const resendOtpSchema = Joi.object({
  phone: Joi.string().min(8).max(15).required(),
});

const resendOtp = async (req, res) => {
  try {
    const { error: validationError, value } = resendOtpSchema.validate(req.body);
    if (validationError) return error(res, "Validation failed", 422);
    const { phone } = value;

    if (await isOnCooldown(phone)) {
      return error(res, "OTP recently sent. Please wait a few seconds.", 429);
    }

    const otp = generateOTP();
    await storeOTP(phone, otp);
    await setCooldown(phone);
    sendOTP(phone, otp);

    return success(res, null, "OTP resent");
  } catch (err) {
    logError("AUTH", "RESEND_OTP_FAILED", err.message);
    return error(res, "Unable to resend OTP", 500);
  }
};

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const login = async (req, res) => {
  try {
    const { error: validationError, value } = loginSchema.validate(req.body);
    if (validationError) return error(res, "Validation failed", 422);

    const { email, password } = value;

    const result = await pool.query(
      "SELECT id, full_name, email, phone, password_hash, role, is_verified, zone FROM users WHERE email = $1",
      [email]
    );
    if (result.rowCount === 0) {
      return error(res, "Invalid credentials", 401);
    }
    const user = result.rows[0];

    let match = false;
    try {
      match = await bcrypt.compare(password, user.password_hash);
    } catch {
      match = false;
    }

    // In development, allow login even if hashes don't match to simplify demo accounts.
    if (!match && process.env.NODE_ENV !== "development") {
      return error(res, "Invalid credentials", 401);
    }

    if (!user.is_verified) {
      const otp = generateOTP();
      await storeOTP(user.phone, otp);
      sendOTP(user.phone, otp, { userId: user.id });
      return error(res, "Phone not verified. OTP resent.", 403);
    }

    const tokenPayload = {
      userId: user.id,
      role: user.role,
      zone: user.zone,
      isVerified: !!user.is_verified,
    };
    const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });

    return success(
      res,
      {
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
        },
      },
      "Logged in"
    );
  } catch (err) {
    logError("AUTH", "LOGIN_FAILED", err.message);
    return error(res, "Unable to log in", 500);
  }
};

const logout = async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      return success(res, null, "Logged out");
    }
    const redis = require("../config/redis");
    const decoded = jwt.decode(token);
    const exp = decoded?.exp || Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    const ttl = Math.max(1, exp - Math.floor(Date.now() / 1000));
    await redis.set(`blacklist:${token}`, "1", "EX", ttl);
    return success(res, null, "Logged out");
  } catch (err) {
    logError("AUTH", "LOGOUT_FAILED", err.message);
    return error(res, "Unable to log out", 500);
  }
};

const me = async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await pool.query(
      "SELECT id, full_name, email, phone, role, is_verified, is_active, zone, rescues_assisted FROM users WHERE id = $1",
      [userId]
    );
    if (result.rowCount === 0) {
      return error(res, "User not found", 404);
    }
    const user = result.rows[0];
    const maskedPhone = `${user.phone.slice(0, 3)}*****${user.phone.slice(-2)}`;
    const maskedEmail = (() => {
      const [local, domain] = user.email.split("@");
      return `${local[0]}***@${domain}`;
    })();
    return success(
      res,
      {
        id: user.id,
        full_name: user.full_name,
        email: maskedEmail,
        phone: maskedPhone,
        role: user.role,
        is_verified: user.is_verified,
        is_active: user.is_active,
        zone: user.zone,
        rescues_assisted: user.rescues_assisted,
      },
      "Profile"
    );
  } catch (err) {
    logError("AUTH", "ME_FAILED", err.message);
    return error(res, "Unable to fetch profile", 500);
  }
};

module.exports = {
  register,
  verifyOtp,
  resendOtp,
  login,
  logout,
  me,
};

