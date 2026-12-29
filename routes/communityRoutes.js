const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");
const {
  createPost,
  getAllPosts,
  getMyPosts,
  getPostById,
  updatePost,
  deletePost,
  toggleReaction,
  createComment,
  getComments,
  updateComment,
  deleteComment
} = require("../controllers/communityController");
const { postLimit, commentLimit } = require("../middleware/rateLimit");

router.get("/posts", authMiddleware, getAllPosts);

router.get("/posts/me", authMiddleware, getMyPosts);

router.get("/posts/:id", authMiddleware, getPostById);

router.post(
  "/posts",
  authMiddleware,
  postLimit,
  upload.single("image"),
  createPost
);

router.patch(
  "/posts/:id",
  authMiddleware,
  upload.single("image"),
  updatePost
);

router.delete(
  "/posts/:id",
  authMiddleware,
  deletePost
);
router.post("/posts/:id/reaction",authMiddleware,toggleReaction);

router.post(
  "/posts/:id/comments",
  authMiddleware,
  commentLimit,
  createComment
);
router.get("/posts/:id/comments", authMiddleware, getComments);
router.patch(
  "/comments/:commentId",
  authMiddleware,
  updateComment
);

router.delete(
  "/comments/:commentId",
  authMiddleware,
  deleteComment
);
module.exports = router;