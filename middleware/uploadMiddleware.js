const multer = require("multer");
const sharp = require("sharp");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const AppError = require("../utils/AppError");
const { uploadDir } = require("../utils/localUpload");

fs.mkdirSync(uploadDir, { recursive: true });

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
const TYPE_MESSAGE = "Only JPG, PNG, WebP, GIF or AVIF images are allowed";

// Identify the real format from the first bytes (the file signature).
const detectFormat = (head) => {
  const text = head.toString("latin1");
  if (head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { ext: ".jpg", sharp: "jpeg" };
  if (head.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return { ext: ".png", sharp: "png" };
  if (text.startsWith("GIF87a") || text.startsWith("GIF89a")) return { ext: ".gif", sharp: "gif" };
  if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return { ext: ".webp", sharp: "webp" };
  if (text.slice(4, 8) === "ftyp" && ["avif", "avis"].includes(text.slice(8, 12))) return { ext: ".avif", sharp: "heif" };
  return null;
};

// The server chooses the file name. Nothing from the client's name is used.
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.tmp`),
});

const upload = multer({ storage, limits: { fileSize: MAX_SIZE, files: 1 } });

// Check the saved file's contents, then give it the matching extension.
const verifyImage = async (req, res, next) => {
  if (!req.file) return next();

  try {
    const handle = await fs.promises.open(req.file.path, "r");
    const head = Buffer.alloc(12);
    await handle.read(head, 0, 12, 0);
    await handle.close();

    const format = detectFormat(head);
    // sharp reads the image header, so a fake file with a real signature fails.
    const info = format && (await sharp(req.file.path).metadata().catch(() => null));
    if (!info || info.format !== format.sharp) throw new AppError(TYPE_MESSAGE, 400);

    const filename = path.parse(req.file.filename).name + format.ext;
    const filePath = path.join(uploadDir, filename);
    await fs.promises.rename(req.file.path, filePath);
    Object.assign(req.file, { filename, path: filePath });
    next();
  } catch (error) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
};

const single = (field) => {
  const receive = upload.single(field);

  return [
    (req, res, next) =>
      receive(req, res, (error) => {
        if (error instanceof multer.MulterError) {
          const message =
            error.code === "LIMIT_FILE_SIZE" ? "Image must be 5 MB or smaller" : "Invalid file upload";
          return next(new AppError(message, 400));
        }
        next(error);
      }),
    verifyImage,
  ];
};

module.exports = { single };
