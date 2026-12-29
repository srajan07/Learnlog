// Checks for authentication input. Each returns a clean value or throws a 400.
const AppError = require("./AppError");

// Rejects objects, arrays, numbers and so on, which could become database queries.
const requireString = (value, label) => {
  if (typeof value !== "string") throw new AppError(`${label} must be text`, 400);
  return value;
};

// Same normalization as the User model: trimmed and lowercase.
const cleanEmail = (value) => {
  const email = requireString(value, "Email").trim().toLowerCase();
  if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new AppError("Please enter a valid email", 400);
  }
  return email;
};

// For setting a password. bcrypt ignores everything after 72 bytes.
const checkNewPassword = (value) => {
  const password = requireString(value, "Password");
  const bytes = Buffer.byteLength(password, "utf8");
  if (bytes < 6) throw new AppError("Password must be at least 6 characters", 400);
  if (bytes > 72) throw new AppError("Password is too long (maximum 72 bytes)", 400);
  return password;
};

const cleanOtp = (value) => {
  const otp = requireString(value, "OTP").trim();
  if (!/^\d{6}$/.test(otp)) throw new AppError("OTP must be 6 digits", 400);
  return otp;
};

// Community limits. The frontend uses the same numbers.
const LIMITS = { title: 150, content: 10000, comment: 1000, tags: 10, tag: 30, search: 100 };

// A line break counts as one character, as it does in the browser.
const textLength = (text) => text.replace(/\r\n/g, "\n").length;

// Required text. Returns it trimmed; never shortens it.
const cleanText = (value, label, max, emptyMessage) => {
  if (value === undefined || value === null) throw new AppError(emptyMessage, 400);
  const text = requireString(value, label).trim();
  if (!text) throw new AppError(emptyMessage, 400);
  if (textLength(text) > max) {
    throw new AppError(`${label} must be ${max} characters or fewer`, 400);
  }
  return text;
};

// Accepts "a, b" or ["a", "b"].
const cleanTags = (value) => {
  if (value === undefined || value === null) return [];
  const list = typeof value === "string" ? value.split(",") : value;
  if (!Array.isArray(list)) throw new AppError("Tags must be text", 400);
  const tags = list.map((tag) => requireString(tag, "Tags").trim()).filter(Boolean);
  if (tags.length > LIMITS.tags) throw new AppError(`Use ${LIMITS.tags} tags or fewer`, 400);
  if (tags.some((tag) => tag.length > LIMITS.tag)) {
    throw new AppError(`Each tag must be ${LIMITS.tag} characters or fewer`, 400);
  }
  return tags;
};

// Optional value from the address bar, such as ?search=node
const cleanQueryText = (value, label) => {
  if (value === undefined) return "";
  const text = requireString(value, label).trim();
  if (text.length > LIMITS.search) {
    throw new AppError(`${label} must be ${LIMITS.search} characters or fewer`, 400);
  }
  return text;
};

// Makes characters such as ( or * match themselves in a search.
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const positiveInt = (value, fallback) => {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 0;
  return number >= 1 && Number.isSafeInteger(number) ? number : fallback;
};

module.exports = {
  requireString,
  cleanEmail,
  checkNewPassword,
  cleanOtp,
  LIMITS,
  cleanText,
  cleanTags,
  cleanQueryText,
  escapeRegex,
  positiveInt,
};
