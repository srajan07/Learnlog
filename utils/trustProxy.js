// How many reverse proxies sit in front of the server. Set TRUST_PROXY on the host.
// Only a whole number from 1 to 5 is accepted. "true" would let visitors fake their IP.
const value = (process.env.TRUST_PROXY || "").trim();
const hops = /^[1-5]$/.test(value) ? Number(value) : 0;

// On Render every request arrives through a proxy. Without TRUST_PROXY all
// visitors would look like one address, so IP-only limits are switched off.
const clientIpKnown = hops > 0 || process.env.RENDER !== "true";

if (value && !hops) console.warn("TRUST_PROXY ignored: use a whole number from 1 to 5.");
if (!clientIpKnown) console.warn("TRUST_PROXY is not set: IP-based rate limits are off.");

module.exports = { hops, clientIpKnown };
