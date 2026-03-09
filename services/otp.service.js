/**
 * filename: services/otp.service.js
 * purpose: OTP generation, storage, attempts, and cooldown via Redis.
 * key functions: generateOTP, storeOTP, verifyOTP, incrementAttempts, isLockedOut, setCooldown, isOnCooldown
 * author: RESQ Backend Team
 */

const crypto = require("crypto");
const dotenv = require("dotenv");
const redis = require("../config/redis");

dotenv.config();

const OTP_EXPIRY_SECONDS = Number(process.env.OTP_EXPIRY_SECONDS || 300);
const OTP_LENGTH = Number(process.env.OTP_LENGTH || 6);

const generateOTP = () => {
  const max = 10 ** OTP_LENGTH;
  const otpNumber = crypto.randomInt(0, max);
  return otpNumber.toString().padStart(OTP_LENGTH, "0");
};

const storeOTP = async (phone, otp) => {
  const key = `otp:phone:${phone}`;
  await redis.set(key, otp, "EX", OTP_EXPIRY_SECONDS);
};

const verifyOTP = async (phone, submittedOtp) => {
  const key = `otp:phone:${phone}`;
  const stored = await redis.get(key);
  if (!stored) return false;
  if (stored !== submittedOtp) return false;
  await redis.del(key);
  return true;
};

const incrementAttempts = async (phone) => {
  const key = `otp_attempts:${phone}`;
  const attempts = await redis.incr(key);
  if (attempts === 1) {
    await redis.expire(key, 900);
  }
  return attempts;
};

const isLockedOut = async (phone) => {
  const key = `otp_attempts:${phone}`;
  const attempts = Number(await redis.get(key)) || 0;
  return attempts >= 5;
};

const setCooldown = async (phone) => {
  const key = `otp_cooldown:${phone}`;
  await redis.set(key, "1", "EX", 30);
};

const isOnCooldown = async (phone) => {
  const key = `otp_cooldown:${phone}`;
  const exists = await redis.exists(key);
  return !!exists;
};

module.exports = {
  generateOTP,
  storeOTP,
  verifyOTP,
  incrementAttempts,
  isLockedOut,
  setCooldown,
  isOnCooldown,
};

