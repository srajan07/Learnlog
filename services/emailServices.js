const transporter=require("../config/nodemailer");
async function sendOtpEmail(email,otp){
   const mailOptions= {
        from:process.env.EMAIL_USER,
        to:email,
        subject:"Reset password otp",
        text:`Your otp is ${otp} .It is valid for 5mintues`
    }
  try {
    await transporter.sendMail(mailOptions);
  } catch (error) {
    console.error("sendOtpEmail failed:", error.message);
    throw error;
  }
}
module.exports=sendOtpEmail;