# Learnlog

Learnlog is a full-stack student learning and community platform where students can share what they learned, what confused them, and what finally clicked.

## Problem

Students can find plenty of polished explanations online, but often struggle to find real experiences from other learners who faced the same confusion.

Learnlog provides a simple space where students can share their learning journey and help others understand concepts through real student experiences.

## Vision

Build the project incrementally while learning practical full-stack development and real-world application architecture.

## Current Features

- User registration & login
- JWT authentication
- Access & refresh tokens
- Session management
- Protected & optional authentication routes
- User profiles
- Create, edit & delete learning posts
- Community feed
- Post details
- Image uploads
- Image optimization with Sharp
- Cloudinary image storage
- Post reactions
- Create, read, edit & delete comments
- REST APIs
- MongoDB & Mongoose
- Error handling
- Modular backend architecture
- Responsive React UI

## Planned Features

- Community post search
- Search by title, content & tags
- My Journey
- Learning-focused content discovery

## Tech Stack

### Frontend

- React
- JavaScript
- React Router
- Axios
- Tailwind CSS

### Backend

- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT
- bcrypt
- Multer
- Sharp
- Cloudinary
- Brevo (email over HTTPS)

## Architecture

```text
Client
  ↓
React UI
  ↓
Axios / API Services
  ↓
Express API
  ↓
Routes
  ↓
Middleware
  ↓
Controllers
  ↓
Services
  ↓
Models
  ↓
MongoDB

## Setup

1. Run `npm install`.
2. Copy `.env.example` to `.env` and fill in the values.
3. Run `npm start`. Node.js 18 or newer is required.

## Email setup (Brevo)

Password reset OTPs are sent through Brevo's HTTPS API.

1. Create a Brevo account.
2. Add and verify a sender email address in Brevo.
3. Create an API key (not an SMTP key).
4. Set these variables in `.env` locally, and in Render under Environment:
   - `BREVO_API_KEY`: the API key. Keep it on the backend only.
   - `BREVO_SENDER_EMAIL`: the verified sender address.
   - `BREVO_SENDER_NAME`: optional, defaults to `LearnLog`.
5. Request an OTP and confirm that it arrives. Check the spam folder and Brevo's transactional logs.

If sending fails, the server log shows `OTP email failed:` with Brevo's status.
A 401 usually points to the API key, or to an IP restriction on the Brevo account.
The old `EMAIL_USER` and `EMAIL_PASS` variables are no longer used.

## Rate limits and TRUST_PROXY

Login and forgot-password requests are limited. On Render, set `TRUST_PROXY` so the limits can see each visitor's real IP address. Until it is set, IP-based limits are off.

1. Set `TRUST_PROXY=1` and redeploy.
2. Log in, then look at `ipAddress` in the newest document of the `sessions` collection.
3. It should be your own public IP address. If it is a Render or Cloudflare address, try `2`, then `3`.
4. Log in once more while sending a made-up `X-Forwarded-For` header. The saved address must not be the made-up one.

## Access and limits

- Reading posts and comments requires login.
- Each user can create 20 posts per hour and 30 comments per 10 minutes.
- Admins (role set directly in the database) can edit or delete any post and delete any comment.
- Logging out ends the session, but an access token already issued keeps working until it expires. Keep `ACCESS_TOKEN_EXPIRE=15m`.
