const fs = require("fs/promises");
const path = require("path");

const uploadDir = path.join(__dirname, "..", "uploads");

// Plain file names only: no folders, no "..", no encoded characters.
const SAFE_NAME = /^[A-Za-z0-9-]+\.[A-Za-z0-9]{1,5}$/;

// Returns the full path for an image URL saved by this server, otherwise null.
const localUploadPath = (imageUrl) => {
  const match = /^https?:\/\/[^/]+\/uploads\/([^/?#]+)$/.exec(imageUrl || "");
  if (!match || !SAFE_NAME.test(match[1])) return null;

  const filePath = path.resolve(uploadDir, match[1]);
  return path.dirname(filePath) === uploadDir ? filePath : null;
};

const deleteLocalUpload = async (imageUrl) => {
  const filePath = localUploadPath(imageUrl);
  if (filePath) await fs.unlink(filePath).catch(() => {});
};

module.exports = { uploadDir, localUploadPath, deleteLocalUpload };
