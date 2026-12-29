const fs = require("fs/promises");

const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const ApiResponse = require("../utils/ApiResponse");
const User=require("../models/User");
const JourneyPost = require("../models/JourneyPost");
const PostReaction=require("../models/PostReaction");
const uploadToCloudinary = require("../utils/uploadToCloudinary");
const { deleteLocalUpload } = require("../utils/localUpload");
const cloudinary = require("../config/cloudinary");
const Comment=require("../models/Comment");
const {
  LIMITS,
  cleanText,
  cleanTags,
  cleanQueryText,
  escapeRegex,
  positiveInt,
} = require("../utils/validate");

// If a request fails, remove only the file that this request uploaded.
const withUploadCleanup = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (!req.uploadSaved) {
      if (req.file) await fs.unlink(req.file.path).catch(() => {});
      if (req.newImagePublicId) {
        await cloudinary.uploader
          .destroy(req.newImagePublicId)
          .catch((e) => console.error("Failed to delete unused upload:", e));
      }
    }
    throw error;
  }
};
// Call only after the database no longer refers to the image. A failure is
// logged and does not fail the request, because the change is already saved.
const deleteImage = async (imageUrl, imagePublicId) => {
  if (imagePublicId) {
    await cloudinary.uploader
      .destroy(imagePublicId)
      .catch((error) => console.error("Failed to delete Cloudinary image:", error));
  }
  await deleteLocalUpload(imageUrl);
};

/**
 * Upload to Cloudinary. If that fails: in production the request fails (a
 * server's local disk is temporary); in development the local file is used.
 */
const processUploadedImage = async (file, req) => {
  try {
    const result = await uploadToCloudinary(file.path);
    if (!result?.secure_url) throw new Error("Cloudinary returned no image URL");

    req.newImagePublicId = result.public_id || "";
    // Successfully uploaded to Cloudinary, clean up local file
    await fs.unlink(file.path).catch(() => {});
    return { imageUrl: result.secure_url, imagePublicId: req.newImagePublicId };
  } catch (err) {
    console.error("Cloudinary upload failed:", err.message);

    if (process.env.NODE_ENV === "production" || process.env.RENDER === "true") {
      throw new AppError(
        "Image upload failed. Please try again, or save without a new image.",
        502
      );
    }

    const imageUrl = `${req.protocol}://${req.get("host")}/uploads/${file.filename}`;
    return { imageUrl, imagePublicId: "" };
  }
};

const createPost = asyncHandler(withUploadCleanup(async (req, res) => {
  const body = req.body || {};
  const title = cleanText(body.title, "Title", LIMITS.title, "Title is required");
  const content = cleanText(body.content, "Content", LIMITS.content, "Content is required");
  const formattedTags = cleanTags(body.tags);

  let imageUrl = "";
  let imagePublicId = "";

  if (req.file) {
    const processed = await processUploadedImage(req.file, req);
    imageUrl = processed.imageUrl;
    imagePublicId = processed.imagePublicId;
  }

  const post = await JourneyPost.create({
    user: req.user.id,
    title,
    content,
    image: imageUrl,
    imagePublicId,
    tags: formattedTags,
  });
  req.uploadSaved = true;

  const populatedPost = await JourneyPost.findById(post._id).populate(
    "user",
    "fullName"
  );

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        populatedPost,
        "Journey post created successfully"
      )
    );
}));

const getAllPosts = asyncHandler(async (req, res) => {
  const tag = cleanQueryText(req.query.tag, "Tag");
  const search = cleanQueryText(req.query.search, "Search");

const filter = {};

if (tag) {
  filter.tags = tag;
}

if (search) {
  const searchTerm = escapeRegex(search);

  filter.$or = ["title", "content", "tags"].map((field) => ({
    [field]: { $regex: searchTerm, $options: "i" },
  }));
}
const page = positiveInt(req.query.page, 1);
const limit = Math.min(positiveInt(req.query.limit, 10), 20);

const skip = (page - 1) * limit;
const totalPosts = await JourneyPost.countDocuments(filter);
const totalPages = Math.ceil(totalPosts / limit);

const posts = await JourneyPost.find(filter)
  .populate("user", "fullName")
  .sort({ createdAt: -1 })
  .skip(skip)
  .limit(limit);

  const postsWithReactions = await Promise.all(
    posts.map(async (post) => {
      let reacted = false;

      if (req.user) {
        const existingReaction = await PostReaction.findOne({
          post: post._id,
          user: req.user.id,
        });
        reacted = !!existingReaction;
      }

      const reactionCount = await PostReaction.countDocuments({
        post: post._id,
      });
     const commentCount = await Comment.countDocuments({
           post: post._id,
        });
      return {
        ...post.toObject(),
        reactionCount,
        reacted,
        commentCount,
      };
    })
  );

 return res.status(200).json(
  new ApiResponse(
    200,
    {
      posts: postsWithReactions,
      pagination: {
        page,
        limit,
        totalPosts,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    },
    "Fetched community posts successfully"
  )
);
});

const getMyPosts = asyncHandler(async (req, res) => {
  const posts = await JourneyPost.find({
    user: req.user.id,
  })
    .sort({ createdAt: -1 })
    .populate("user", "fullName");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        posts,
        "Fetched user journey posts successfully"
      )
    );
});

const getPostById = asyncHandler(async (req, res) => {
  const post = await JourneyPost.findById(req.params.id).populate(
    "user",
    "fullName"
  );

  if (!post) {
    throw new AppError("Journey post not found", 404);
  }

  const reactionCount = await PostReaction.countDocuments({
    post: post._id,
  });
  const commentCount = await Comment.countDocuments({
    post: post._id,
 });
  let reacted = false;
  if (req.user) {
    const existingReaction = await PostReaction.findOne({
      post: post._id,
      user: req.user.id,
    });
    reacted = !!existingReaction;
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { post, reactionCount, reacted , commentCount},
        "Fetched post details successfully"
      )
    );
});
/**
 * Safely extract a string ID from string, ObjectId, or nested user object.
 */
const getCleanId = (val) => {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val.toHexString === "function") return val.toHexString();
  if (val._id) return getCleanId(val._id);
  if (val.id) return getCleanId(val.id);
  if (typeof val.toString === "function") {
    const str = val.toString();
    if (str !== "[object Object]") return str.trim();
  }
  return "";
};

const updatePost = asyncHandler(withUploadCleanup(async (req, res) => {
  const post = await JourneyPost.findById(req.params.id);

  if (!post) {
    throw new AppError("Journey post not found", 404);
  }

  const currentUserId = getCleanId(req.user);
  const postAuthorId = getCleanId(post.user);
  const isAdmin = req.user?.role === "admin";

  // A post with no owner can only be changed by an admin.
  const isOwner = Boolean(postAuthorId) && postAuthorId === currentUserId;
  if (!isOwner && !isAdmin) {
    throw new AppError(
      "You are not authorized to update this post",
      403
    );
  }

  if (!post.user && currentUserId) {
    post.user = currentUserId;
  }

  const { title, content, tags, image, removeImage } = req.body || {};
  const oldImage = post.image;
  const oldImagePublicId = post.imagePublicId;

  if (title !== undefined) {
    post.title = cleanText(title, "Title", LIMITS.title, "Title cannot be empty");
  }

  if (content !== undefined) {
    post.content = cleanText(content, "Content", LIMITS.content, "Content cannot be empty");
  }

  if (tags !== undefined) {
    post.tags = cleanTags(tags);
  }

  if (req.file) {
    const { imageUrl, imagePublicId } = await processUploadedImage(
      req.file,
      req
    );

    post.image = imageUrl;
    post.imagePublicId = imagePublicId;
  } else if (removeImage === "true" || image === "") {
    post.image = "";
    post.imagePublicId = "";
  }

  await post.save();
  req.uploadSaved = true;

  // The new state is saved, so the old image can go.
  if (oldImage !== post.image) {
    await deleteImage(oldImage, oldImagePublicId);
  }

  const updatedPost = await JourneyPost.findById(
    post._id
  ).populate("user", "fullName");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        updatedPost,
        "Journey post updated successfully"
      )
    );
}));

const deletePost = asyncHandler(async (req, res) => {
  const post = await JourneyPost.findById(req.params.id);

  if (!post) {
    throw new AppError("Journey post not found", 404);
  }

  const currentUserId = getCleanId(req.user);
  const postAuthorId = getCleanId(post.user);
  const isAdmin = req.user?.role === "admin";

  // A post with no owner can only be changed by an admin.
  const isOwner = Boolean(postAuthorId) && postAuthorId === currentUserId;
  if (!isOwner && !isAdmin) {
    throw new AppError(
      "You are not authorized to delete this post",
      403
    );
  }

  // Delete the post first: if this fails, nothing else has been touched.
  await JourneyPost.findByIdAndDelete(post._id);

  // Then its comments, reactions and image. The post is already gone, so a
  // failure here is logged rather than reported as a failed deletion.
  const cleanup = await Promise.allSettled([
    Comment.deleteMany({ post: post._id }),
    PostReaction.deleteMany({ post: post._id }),
    deleteImage(post.image, post.imagePublicId),
  ]);
  for (const result of cleanup) {
    if (result.status === "rejected") {
      console.error("Cleanup after post deletion failed:", result.reason);
    }
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        null,
        "Journey post deleted successfully"
      )
    );
});
const toggleReaction = asyncHandler(async (req, res) => {
    const post = req.params.id;
    const user = req.user.id;
    
    const existingPost = await JourneyPost.findById(post);
   if (!existingPost) throw new AppError("post not found", 404);
 
  
    const reaction = await PostReaction.findOne({ post, user });
    let reacted;

    if (reaction) {
      await reaction.deleteOne();
      reacted = false;
    } else {
      await PostReaction.create({ post, user });
      reacted = true;
    }

    const count = await PostReaction.countDocuments({ post });

   return res.json({
      reacted,
      count,
    });
});
const createComment = asyncHandler(async (req, res) => {
  const user = req.user.id;
  const post = req.params.id;
  const content = cleanText(req.body?.content, "Comment", LIMITS.comment, "comment is not proper");
  const existingPost = await JourneyPost.findById(post);

if (!existingPost) {
  throw new AppError("post not found", 404);
}
  const comment = await Comment.create({
  user,
  post,
  content,
});
  await comment.populate("user", "fullName");
 return res.status(201).json(
  new ApiResponse(
    201,
    comment,
    "Comment created successfully"
  )
);
});
const getComments = asyncHandler(async (req, res) => {
  const post = req.params.id;
const existingPost = await JourneyPost.findById(post);

if (!existingPost) {
  throw new AppError("post not found", 404);
}
  const comments = await Comment.find({ post })
  .populate("user", "fullName")
  .sort({ createdAt: -1 });
return res.status(200).json(
  new ApiResponse(
    200,
    comments,
    "Comment fetched succesfully"
  )
)
});
const updateComment = asyncHandler(async (req, res) => {
  const commentId = req.params.commentId;
  const userId = req.user.id;


 const comment = await Comment.findById(commentId);

if (!comment) {
  throw new AppError("Comment not found", 404);
}

if (comment.user.toString() !== userId.toString()) {
  throw new AppError("You are not allowed to edit this comment", 403);
}

comment.content = cleanText(req.body?.content, "Comment", LIMITS.comment, "Comment cannot be empty");

await comment.save();
await comment.populate("user", "fullName");
return res.status(200).json(
  new ApiResponse(
    200,
    comment,
    "Comment updated successfully"
  )
);
});
const deleteComment = asyncHandler(async (req, res) => {
  const commentId = req.params.commentId;
  const userId = req.user.id;

 const comment = await Comment.findById(commentId);
if (!comment) {
  throw new AppError("Comment not found", 404);
}
  if (comment.user.toString() !== userId.toString() && req.user.role !== "admin") {
  throw new AppError(
    "You are not allowed to delete this comment",
    403
  );
}
await comment.deleteOne();
  return res.status(200).json(
  new ApiResponse(
    200,
    null,
    "Comment deleted successfully"
  )
);
});
module.exports = {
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
};