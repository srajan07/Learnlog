const express = require("express");
const router = express.Router();

const {
  registerUser,
  loginUser,
  refreshAccessToken,
  logout,
  getProfile,
  forgotPassword,
  verifyOtp,
  resetPassword,
} = require("../controllers/authController");

const verifyJWT = require("../middleware/authMiddleware");
const { loginLimits, forgotPasswordLimits, registerLimits } = require("../middleware/rateLimit");

// Public Routes
router.post("/register", registerLimits, registerUser);
router.post("/login", loginLimits, loginUser);
router.post("/refresh-token", refreshAccessToken);
router.post("/forgot-password", forgotPasswordLimits, forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/me", verifyJWT, getProfile);
// Protected Route
router.post("/verify-otp", verifyOtp);
router.post("/logout", verifyJWT, logout);

module.exports = router;