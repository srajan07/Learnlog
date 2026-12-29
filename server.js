require("dotenv").config();

const express = require("express");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const path = require("path");

const { connectDB } = require("./config/db");
const errorMiddleware = require("./middleware/errorMiddleware");
const AppError = require("./utils/AppError");

const authRoutes = require("./routes/authroutes");
const userRoutes = require("./routes/userRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const communityRoutes = require("./routes/communityRoutes");

const app = express();
app.disable("x-powered-by");

// Comma-separate multiple origins in FRONTEND_URL if needed
// e.g. FRONTEND_URL="https://learnlog-frontend.vercel.app,http://localhost:5173"
const allowedOrigins = (
  process.env.FRONTEND_URL || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, "")); // strip trailing slash

app.use(
  cors({
    origin: (origin, callback) => {
      // allow non-browser requests (curl, health checks, server-to-server)
      if (!origin) return callback(null, true);

      const normalizedOrigin = origin.replace(/\/$/, "");
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(new AppError("Origin not allowed", 403));
    },
    credentials: true,
  })
);

const { hops } = require("./utils/trustProxy");
if (hops) app.set("trust proxy", hops);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve image files only, and stop browsers guessing a different type.
app.use(
  "/uploads",
  (req, res, next) =>
    /\.(jpe?g|jfif|png|gif|webp|avif)$/i.test(req.path) ? next() : res.sendStatus(404),
  express.static(path.join(__dirname, "uploads"), {
    setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
  })
);

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/community", communityRoutes);

// Health / Root route
app.get("/", (req, res) => {
  res.send("Welcome to Learnlog API");
});

// Error middleware
app.use(errorMiddleware);

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();