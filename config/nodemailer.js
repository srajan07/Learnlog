const nodemailer = require("nodemailer");

if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {

  console.error(
    "Nodemailer config error: EMAIL_USER and/or EMAIL_PASS is not set in the environment."
  );
}
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

transporter.verify((error) => {
  if (error) {
    console.error("Nodemailer connection failed:", error.message);
  } else {
    console.log("Nodemailer is ready to send emails");
  }
});

module.exports = transporter;