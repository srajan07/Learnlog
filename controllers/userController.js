const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const User = require("../models/User");
const ApiResponse = require("../utils/ApiResponse");

const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select("-password");
  if (!user) {
    throw new AppError("User not found", 404);
  }
  return res
    .status(200)
    .json(new ApiResponse(200, user, "Profile fetched successfully"));
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, fullName } = req.body || {};

  // The frontend sends "name", but the User model stores "fullName".
  const newName = fullName ?? name;

  if (newName === undefined) {
    throw new AppError("Name is required", 400);
  }

  const trimmed = typeof newName === "string" ? newName.trim() : "";
  if (trimmed.length < 2 || trimmed.length > 50) {
    throw new AppError("Name must be between 2 and 50 characters", 400);
  }

  const updates = { fullName: trimmed };

  const user = await User.findByIdAndUpdate(req.user.id, updates, {
    new: true,
    runValidators: true,
  }).select("-password");

  if (!user) {
    throw new AppError("User not found", 404);
  }

  return res
    .status(200)
    .json(new ApiResponse(200, user, "Profile updated successfully"));
});

module.exports = {
  getProfile,
  updateProfile,
};