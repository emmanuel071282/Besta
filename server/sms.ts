// WhatsApp prefix fix applied
import twilio from "twilio";

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const fromNumber = process.env.TWILIO_PHONE_NUMBER;
const rawWhatsappFrom = process.env.TWILIO_WHATSAPP_FROM;
const whatsappFrom = rawWhatsappFrom?.startsWith('whatsapp:') ? rawWhatsappFrom : rawWhatsappFrom ? `whatsapp:${rawWhatsappFrom}` : undefined;

const twilioEnabled =
  accountSid && authToken && fromNumber &&
  accountSid.startsWith("AC") &&
  authToken.length > 10;

const whatsappEnabled = twilioEnabled && !!whatsappFrom;

export async function sendSms(
  to: string,
  message: string
): Promise<{ delivered: boolean; simulated: boolean; error?: string }> {
  if (!twilioEnabled) {
    console.log(`[SMS SIM] No Twilio credentials — message not delivered to +91${to}`);
    return { delivered: false, simulated: true };
  }

  try {
    const client = twilio(accountSid, authToken);
    const result = await client.messages.create({
      body: message,
      from: fromNumber,
      to: `+91${to}`,
    });
    console.log(`[SMS] Sent to +91${to} — SID: ${result.sid} Status: ${result.status}`);
    return { delivered: true, simulated: false };
  } catch (err: any) {
    console.error(`[SMS ERROR] Failed to send to +91${to}:`, err?.message || err);
    console.error(`[SMS ERROR] Twilio code: ${err?.code}, status: ${err?.status}`);
    return { delivered: false, simulated: false, error: err?.message };
  }
}

// ---------------------------------------------------------------------------
// WhatsApp messaging via Twilio
// ---------------------------------------------------------------------------
export async function sendWhatsApp(
  to: string,
  message: string
): Promise<{ simulated: boolean; error?: string }> {
  if (!whatsappEnabled) {
    console.log(`[WA SIM] No WhatsApp config — To +91${to}: ${message.substring(0, 80)}...`);
    return { simulated: true };
  }

  try {
    const client = twilio(accountSid, authToken);
    const result = await client.messages.create({
      body: message,
      from: whatsappFrom,
      to: `whatsapp:+91${to}`,
    });
    console.log(`[WA] Sent to +91${to} — SID: ${result.sid}`);
    return { simulated: false };
  } catch (err: any) {
    console.error(`[WA ERROR] Failed to send to +91${to}:`, err?.message || err);
    return { simulated: true, error: err?.message };
  }
}

export async function sendWhatsAppMedia(
  to: string,
  message: string,
  mediaUrl: string
): Promise<{ simulated: boolean; error?: string }> {
  if (!whatsappEnabled) {
    console.log(`[WA SIM] Media to +91${to}: ${message.substring(0, 60)}... [${mediaUrl}]`);
    return { simulated: true };
  }

  try {
    const client = twilio(accountSid, authToken);
    const result = await client.messages.create({
      body: message,
      from: whatsappFrom,
      to: `whatsapp:+91${to}`,
      mediaUrl: [mediaUrl],
    });
    console.log(`[WA] Media sent to +91${to} — SID: ${result.sid}`);
    return { simulated: false };
  } catch (err: any) {
    console.error(`[WA ERROR] Media failed for +91${to}:`, err?.message || err);
    return { simulated: true, error: err?.message };
  }
}

// ---------------------------------------------------------------------------
// Login / registration codes via Twilio Verify (no own sending number needed;
// Twilio handles Indian SMS rules). Enabled when TWILIO_VERIFY_SERVICE_SID is set.
// ---------------------------------------------------------------------------
const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
export const verifyEnabled = !!(accountSid && authToken && verifyServiceSid);

export async function sendVerifyCode(to: string): Promise<{ delivered: boolean; error?: string }> {
  if (!verifyEnabled) return { delivered: false, error: "Twilio Verify not configured" };
  try {
    const client = twilio(accountSid, authToken);
    const v = await client.verify.v2.services(verifyServiceSid!).verifications.create({
      to: `+91${to}`,
      channel: "sms",
    });
    console.log(`[VERIFY] Code sent to +91${to} — status: ${v.status}`);
    return { delivered: true };
  } catch (err: any) {
    console.error(`[VERIFY ERROR] Failed for +91${to}:`, err?.message || err, `code: ${err?.code}`);
    return { delivered: false, error: err?.message };
  }
}

export async function checkVerifyCode(to: string, code: string): Promise<boolean> {
  if (!verifyEnabled) return false;
  try {
    const client = twilio(accountSid, authToken);
    const check = await client.verify.v2.services(verifyServiceSid!).verificationChecks.create({
      to: `+91${to}`,
      code,
    });
    return check.status === "approved";
  } catch (err: any) {
    console.error(`[VERIFY ERROR] Check failed for +91${to}:`, err?.message || err, `code: ${err?.code}`);
    return false;
  }
}
