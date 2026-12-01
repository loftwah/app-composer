import { readFile } from "node:fs/promises";
import { deliveryFeedback, ownerDeliveryMessage, ownerDeliveryReply } from "../lib/delivery/owner-email.mjs";
import { deliverResend } from "../src/lib/resend-delivery.mjs";

const runtime = process.env;
const owner = runtime.COMPOSER_OWNER_EMAIL;
const replyTo = runtime.COMPOSER_OWNER_REPLY_TO;
const messageId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function readMail(path) {
  const response = await fetch("https://api.resend.com/emails/" + path, {
    headers: { Authorization: "Bearer " + runtime.RESEND_API_KEY },
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok || !response.body)
    throw Error("Resend could not return this mail record (" + response.status + ").");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let count = 0, body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.byteLength;
    if (count > 262144) {
      await reader.cancel();
      throw Error("Mail record exceeds the read limit. Review it in the provider inbox.");
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

const args = process.argv.slice(2);
if (!owner) throw Error("Configure COMPOSER_OWNER_EMAIL in the ignored environment.");
if (args[0] === "--file" && (args.length === 2 || (args.length === 3 && args[2] === "--send"))) {
  const { subject, text, receiptId } = JSON.parse(await readFile(args[1], "utf8"));
  if (typeof subject !== "string" || !subject.trim() || subject.length > 120 || /[\r\n]/.test(subject) ||
      typeof text !== "string" || !text.trim() || text.length > 12000)
    throw Error("Use a delivery subject of up to 120 characters and body of up to 12,000 characters.");
  const message = ownerDeliveryMessage({ to: owner, subject, text, receiptId, replyTo });
  if (args[2] === "--send") {
    const result = await deliverResend(message, runtime, fetch, { idempotencyKey: "composer-owner-delivery-v1/" + receiptId });
    console.log(JSON.stringify({ ...result, receiptId }));
  } else {
    console.log(JSON.stringify({ sent: false, replyAddressConfigured: Boolean(replyTo), subject, text: message.text }, null, 2));
  }
} else if (args[0] === "--check-reply" && (args.length === 4 || (args.length === 5 && args[4] === "--show-text"))) {
  const [, receiptId, sentId, receivedId] = args;
  if (!deliveryFeedback(receiptId) || !messageId.test(sentId) || !messageId.test(receivedId))
    throw Error("Use an exact delivery receipt ID and two Resend message record IDs.");
  if (!runtime.RESEND_API_KEY || !runtime.RESEND_FROM_ADDRESS || !replyTo)
    throw Error("Configure the existing Resend connection and verified reply address.");
  const [sent, received] = await Promise.all([
    readMail(sentId), readMail("receiving/" + receivedId + "?html_format=cid")
  ]);
  const { note, ...result } = ownerDeliveryReply(sent, received, {
    receiptId, from: runtime.RESEND_FROM_ADDRESS, owner, replyTo,
  });
  console.log(JSON.stringify({ ...result, ...(args[4] === "--show-text" && note ? { note } : {}) }, null, 2));
  if (result.status !== "matched") process.exitCode = 1;
} else {
  throw Error("Use --file <delivery.json> [--send] or --check-reply <receipt-id> <sent-id> <received-id> [--show-text].");
}
