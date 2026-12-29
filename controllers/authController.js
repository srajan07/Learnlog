const jwt = require("jsonwebtoken");
const User = require("../models/User");
const bcrypt = require("bcrypt");
const generateOtp = require("../utils/otpGenerator");
const ApiResponse = require("../utils/ApiResponse");
const AppError = require("../utils/AppError");
const {
  requireString,
  cleanEmail,
  checkNewPassword,
  cleanOtp,
} = require("../utils/validate");
const { clearLoginTries } = require("../middleware/rateLimit");

const MAX_OTP_ATTEMPTS = 5;

// Compared when there is nothing real to check, so unknown accounts take as long.
const DUMMY_HASH = bcrypt.hashSync("no-such-account", 10);

// One answer for every OTP failure, so it does not reveal who has an account.
const otpError = () =>
  new AppError("Invalid or expired OTP. Please check it or request a new one.", 400);

const rejectOtp = async (otp) => {
  await bcrypt.compare(otp, DUMMY_HASH);
  throw otpError();
};

// Forgot-password answers no faster than this, whether or not the account exists.
const FORGOT_MIN_MS = 1500;
const waitSince = (start) =>
  new Promise((resolve) => setTimeout(resolve, FORGOT_MIN_MS - (performance.now() - start)));

// Matches the current, unexpired OTP only.
const activeOtp = (user) => ({
  _id: user._id,
  resetPasswordOtp: user.resetPasswordOtp,
  resetPasswordOtpExpires: { $gt: new Date() },
});

// Shared by verify-otp and reset-password. An attempt is counted before the OTP
// is compared, in one database step, so parallel requests cannot get extra tries.
const checkOtp = async (user, otp) => {
  const claimed = await User.findOneAndUpdate(
    { ...activeOtp(user), resetPasswordOtpAttempts: { $not: { $gte: MAX_OTP_ATTEMPTS } } },
    { $inc: { resetPasswordOtpAttempts: 1 } }
  );
  if (!claimed) await rejectOtp(otp);

  if (!(await bcrypt.compare(otp, user.resetPasswordOtp))) {
    throw otpError();
  }

  // A correct OTP does not use up a try.
  await User.updateOne(activeOtp(user), { $inc: { resetPasswordOtpAttempts: -1 } });
};
const asyncHandler = require("../utils/asyncHandler");
const emailService = require("../services/emailServices");
const {
  generateAccessToken,
  generateRefreshToken,
  createSession,
  hashRefreshToken,
  revokeAllSessions,
} = require("../services/auth.service");
const Session = require("../models/Session");
const ms = require("ms");

const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
  httpOnly: true,
  // Cross-site cookies (Vercel <-> Render, different domains) require
  // SameSite=None, and browsers require Secure whenever SameSite=None.
  // Locally, frontend/backend are same-site (both localhost), so "strict"
  // still works and is safer for dev.
  secure: isProduction,
  sameSite: isProduction ? "none" : "strict",
  maxAge: ms(process.env.REFRESH_TOKEN_EXPIRE),
};

const registerUser = asyncHandler(async (req, res) => {
  const { fullName, email: rawEmail, password } = req.body || {};
  if (!fullName || !rawEmail || !password) throw new AppError("All feilds required", 400);
  const email = cleanEmail(rawEmail);
  checkNewPassword(password);

  const existingUser = await User.findOne({ email }).select("+password");
  if (existingUser) throw new AppError("Email Already exists", 400);

  const hashPassword = await bcrypt.hash(password, 10);
  await User.create({
    fullName,
    email,
    password: hashPassword,
  });

  res.status(201).json(new ApiResponse(201, null, "User registered successfully"));
});

// Login
const loginUser = asyncHandler(async (req, res) => {
  const { email: rawEmail, password } = req.body || {};
  if (!rawEmail || !password) throw new AppError("All feilds required", 400);
  const email = cleanEmail(rawEmail);
  requireString(password, "Password");

  const existUser = await User.findOne({ email }).select("+password");
  const Ismatch = await bcrypt.compare(password, existUser?.password || DUMMY_HASH);
  if (!existUser || !Ismatch) throw new AppError("Invalid email or password", 401);

  const accessToken = generateAccessToken(existUser);
  const refreshToken = generateRefreshToken(existUser);
  const device = req.headers["user-agent"];
  const ipAddress = req.ip;
  await createSession({
    user: existUser,
    refreshToken,
    device,
    ipAddress,
  });
  await clearLoginTries(req);
  res.cookie("refreshToken", refreshToken, cookieOptions);
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        accessToken,
      },
      "Login Successfully"
    )
  );
});

const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies.refreshToken;
  if (!incomingToken) throw new AppError("Refresh token required", 401);
  let decode;
  try {
    decode = jwt.verify(incomingToken, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const session = await Session.findOne({
    user: decode.id,
    refreshToken: hashRefreshToken(incomingToken),
  });
  if (!session) throw new AppError("Invalid or expired session", 401);

  const user = await User.findById(session.user);
  if (!user) throw new AppError("User not found", 404);

  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);

  session.refreshToken = hashRefreshToken(newRefreshToken);
  session.expiresAt = new Date(Date.now() + ms(process.env.REFRESH_TOKEN_EXPIRE));
  await session.save();
  res.cookie("refreshToken", newRefreshToken, cookieOptions);
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        accessToken: newAccessToken,
      },
      "NewAccessToken generated Successfully"
    )
  );
});

const getProfile = asyncHandler(async (req, res) => {
  const userId = req.user?.id || req.user?._id;
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        id: user._id,
        _id: user._id,
        fullName: user.fullName,
        name: user.name || user.fullName,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
      "Profile fetched successfully"
    )
  );
});

const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies.refreshToken;
  if (incomingToken) await Session.deleteOne({ refreshToken: hashRefreshToken(incomingToken) });
  res.clearCookie("refreshToken", cookieOptions);
  return res.status(200).json(new ApiResponse(200, null, "logout successfully"));
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email: rawEmail } = req.body || {};
  if (!rawEmail) throw new AppError("Enter the email first", 400);
  const email = cleanEmail(rawEmail);

  const start = performance.now();
  const sent = () =>
    res
      .status(200)
      .json(new ApiResponse(200, null, "If an account exists for this email, we've sent an OTP."));

  const emailverify = await User.findOne({ email });
  if (!emailverify) {
    await waitSince(start);
    return sent();
  }

  const otp = generateOtp();
  const hashedOtp = await bcrypt.hash(String(otp), 10);
  emailverify.resetPasswordOtp = hashedOtp;
  emailverify.resetPasswordOtpAttempts = 0;
  emailverify.resetPasswordOtpExpires = new Date(Date.now() + 5 * 60 * 1000);

  await emailverify.save();

  // Not awaited: success, failure or a slow provider must all look the same to
  // the visitor. Failures are recorded in the server log only.
  emailService(email, String(otp)).catch((error) => {
    console.error("OTP email failed:", error.message);
  });

  await waitSince(start);
  return sent();
});

// Read-only check: confirms the OTP is currently valid WITHOUT consuming it.
// The actual OTP is only cleared inside resetPassword, once the reset
// has actually happened. This lets the UI show "OTP verified ✅" and move
// the user to the "set new password" screen without burning the OTP early.
const verifyOtp = asyncHandler(async (req, res) => {
  const { email: rawEmail, otp: rawOtp } = req.body || {};

  if (!rawEmail || !rawOtp) {
    throw new AppError("Email and OTP are required", 400);
  }
  const email = cleanEmail(rawEmail);
  const otp = cleanOtp(rawOtp);

  const user = await User.findOne({ email }).select(
    "+resetPasswordOtp +resetPasswordOtpExpires"
  );

  const expires = user?.resetPasswordOtpExpires;
  if (!user?.resetPasswordOtp || !expires || Date.now() > expires.getTime()) {
    await rejectOtp(otp);
  }

  await checkOtp(user, otp);

  // Do NOT clear resetPasswordOtp here — resetPassword still needs it.
  return res.status(200).json(new ApiResponse(200, null, "OTP verified successfully"));
});

const resetPassword = asyncHandler(async (req, res) => {
  const { email: rawEmail, otp: rawOtp, newPassword } = req.body || {};

  if (!rawEmail || !rawOtp || !newPassword) {
    throw new AppError("Email, OTP and new password are required", 400);
  }

  const email = cleanEmail(rawEmail);
  const otp = cleanOtp(rawOtp);
  checkNewPassword(newPassword);

  const user = await User.findOne({ email }).select(
    "+password +resetPasswordOtp +resetPasswordOtpExpires"
  );

  const expires = user?.resetPasswordOtpExpires;
  if (!user?.resetPasswordOtp || !expires || Date.now() > expires.getTime()) {
    await rejectOtp(otp);
  }

  await checkOtp(user, otp);

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  // Change the password and remove the OTP in one step, so it works only once.
  const result = await User.updateOne(activeOtp(user), {
    $set: { password: hashedPassword },
    $unset: { resetPasswordOtp: 1, resetPasswordOtpExpires: 1, resetPasswordOtpAttempts: 1 },
  });
  if (!result.modifiedCount) throw otpError();
  await clearLoginTries(req);

  // Log out all existing sessions.
  await revokeAllSessions(user._id);

  return res.status(200).json(new ApiResponse(200, null, "Password reset successfully"));
});

module.exports = {
  registerUser,
  loginUser,
  refreshAccessToken,
  logout,
  getProfile,
  forgotPassword,
  verifyOtp,
  resetPassword,
};