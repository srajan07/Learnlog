const mongoose = require("mongoose");

function errorMiddleware(err, req, res, next) {
  console.error(err.stack);

  // Invalid data sent by the client
  if (err instanceof mongoose.Error.ValidationError) {
    const message = Object.values(err.errors)
      .map((e) => (e.name === "CastError" ? `Invalid ${e.path}` : e.message))
      .join(", ");
    return res.status(400).json({ message });
  }

  // Malformed database ID, such as /posts/abc
  if (err instanceof mongoose.Error.CastError && err.kind === "ObjectId") {
    return res.status(400).json({ message: "Invalid ID" });
  }

  const statusCode = err.statusCode || 500;

  if (process.env.NODE_ENV === "development") {
    return res.status(statusCode).json({
      message: err.message,
      error: err.message,
      stack: err.stack,
    });
  }

  if (err.isOperational) {
    return res.status(statusCode).json({
      message: err.message,
    });
  }

  return res.status(statusCode).json({
    message: "Internal Server error",
  });
}

module.exports = errorMiddleware;