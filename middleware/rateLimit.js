// Request limits for login and password reset. Counters are kept in memory,
// so they start again when the server restarts.
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { clientIpKnown } = require("../utils/trustProxy");

const MINUTE = 60 * 1000;

const emailOf = (req) =>
  typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";

const ipOf = (req) => (clientIpKnown ? ipKeyGenerator(req.ip || "") : "");

const limiter = (windowMs, limit, message, options) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message },
    ...options,
  });

const byIp = (windowMs, limit, message, options) =>
  limiter(windowMs, limit, message, {
    keyGenerator: ipOf,
    skip: () => !clientIpKnown,
    ...options,
  });

const byEmail = (windowMs, limit, message) =>
  limiter(windowMs, limit, message, {
    keyGenerator: emailOf,
    skip: (req) => !emailOf(req),
  });

// Login: 10 tries per email and address, 50 failures per address.
const loginKey = (req) => `${ipOf(req)}|${emailOf(req)}`;
const loginMessage = "Too many failed logins. Try again in 15 minutes or reset your password.";

const loginPair = limiter(15 * MINUTE, 10, loginMessage, {
  keyGenerator: loginKey,
  skip: (req) => !emailOf(req),
});

const loginLimits = [
  byIp(15 * MINUTE, 50, loginMessage, { skipSuccessfulRequests: true }),
  loginPair,
];

// Signup: 20 attempts per address per hour.
const registerLimits = [
  byIp(60 * MINUTE, 20, "Too many signup attempts. Please try again in an hour."),
];

// Per signed-in user. Only requests that succeed stay counted: the library's
// "successful" check is used to hand back the ones that failed (status 400+).
const perUser = (windowMs, limit, message) =>
  limiter(windowMs, limit, message, {
    keyGenerator: (req) => String(req.user.id),
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req, res) => res.statusCode >= 400,
  });

const postLimit = perUser(60 * MINUTE, 20, "You can create 20 posts per hour. Please try again later.");
const commentLimit = perUser(10 * MINUTE, 30, "You can add 30 comments per 10 minutes. Please try again shortly.");

// After a successful login or password reset, forget that visitor's tries.
const clearLoginTries = (req) => loginPair.resetKey(loginKey(req));

// Forgot password: protects inboxes and the email sending quota.
const forgotPasswordLimits = [
  byIp(15 * MINUTE, 10, "Too many requests. Please try again in 15 minutes."),
  byEmail(MINUTE, 1, "Please wait a minute before requesting another OTP."),
  byEmail(15 * MINUTE, 3, "Too many OTP requests. Please try again in 15 minutes."),
  byEmail(24 * 60 * MINUTE, 10, "Daily OTP limit reached. Please try again tomorrow."),
];

module.exports = { loginLimits, forgotPasswordLimits, registerLimits, postLimit, commentLimit, clearLoginTries };
