// Sends email through Brevo's HTTPS API (Render's free plan blocks SMTP ports).
const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

async function sendOtpEmail(email, otp) {
  const { BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME } = process.env;

  if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
    throw new Error("BREVO_API_KEY or BREVO_SENDER_EMAIL is not set");
  }

  const response = await fetch(BREVO_URL, {
    method: "POST",
    headers: {
      "api-key": BREVO_API_KEY,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { email: BREVO_SENDER_EMAIL, name: BREVO_SENDER_NAME || "LearnLog" },
      to: [{ email }],
      subject: "Reset password otp",
      textContent: `Your otp is ${otp}. It is valid for 5 minutes.`,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    // Brevo's error code and message help debugging. The key and OTP are not logged.
    const details = await response.json().catch(() => ({}));
    throw new Error(`Brevo ${response.status}: ${details.code || ""} ${details.message || ""}`);
  }
}

module.exports = sendOtpEmail;
