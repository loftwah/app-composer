const origin = "https://composer.loftwah.com";

/** @param {unknown} receiptId */
export function deliveryFeedback(receiptId) {
  if (typeof receiptId !== "string" || !/^[1-9][0-9]{0,19}$/.test(receiptId))
    return null;
  const receipt = `https://github.com/loftwah/app-composer/issues/11#issuecomment-${receiptId}`;
  const path = `/release?delivery=${receiptId}#delivery-feedback`;
  return { receipt, path, url: origin + path };
}

/** @param {import("emdash").EmailMessage & {receiptId: string}} message */
export function ownerDeliveryMessage({ to, subject, text, receiptId, replyTo }) {
  const feedback = deliveryFeedback(receiptId);
  if (!feedback) throw new Error("Use the GitHub #11 delivery receipt ID.");
  return {
    to, subject, ...(replyTo ? { replyTo } : {}),
    text: [
      text.trim(),
      replyTo
        ? "Reply to this email, or leave private feedback in App Composer:"
        : "Leave private feedback on this delivery in App Composer:",
      feedback.url,
    ].join("\n\n"),
  };
}

/** @param {unknown} value */
function address(value) {
  if (typeof value !== "string" || /[\r\n]/.test(value)) return "";
  const mailbox = value.trim().match(/^[^<>]*<([^<>]+)>$/)?.[1] ?? value.trim();
  return /^[^\s<>@,]+@[^\s<>@,]+\.[^\s<>@,]+$/.test(mailbox)
    ? mailbox.toLowerCase()
    : "";
}

/** @param {unknown} recipients @param {string} mailbox */
function addressedOnlyTo(recipients, mailbox) {
  return Array.isArray(recipients) && recipients.length === 1 &&
    address(recipients[0]) === mailbox;
}

/**
 * @typedef {{from?: unknown, to?: unknown, created_at: string, text?: unknown}} Envelope
 * @param {Envelope & {reply_to?: unknown, message_id?: string}} sent
 * @param {Envelope & {headers?: {"in-reply-to"?: unknown}, authentication?: {dmarc?: unknown}}} received
 * @param {{receiptId: string, from: string, owner: string, replyTo: string}} route
 * @returns {{status: "matched", receiptId: string, note: string} |
 *   {status: "unmatched-delivery" | "unmatched-reply" | "unverified-sender" | "review-message-text"}}
 */
export function ownerDeliveryReply(sent, received, { receiptId, from, owner, replyTo }) {
  const feedback = deliveryFeedback(receiptId);
  const sendingMailbox = address(from);
  const ownerMailbox = address(owner);
  const replyMailbox = address(replyTo);
  if (!feedback || !sendingMailbox || !ownerMailbox || !replyMailbox)
    throw Error("Configure the sender, owner address and verified reply address.");
  if (address(sent?.from) !== sendingMailbox || !addressedOnlyTo(sent?.to, ownerMailbox) ||
      !addressedOnlyTo(sent?.reply_to, replyMailbox) ||
      !/^<[^<>\s]{1,254}>$/.test(sent?.message_id ?? "") ||
      typeof sent.text !== "string" || !sent.text.endsWith("\n\n" + feedback.url)) {
    return { status: "unmatched-delivery" };
  }
  if (address(received?.from) !== ownerMailbox ||
      !addressedOnlyTo(received?.to, replyMailbox) ||
      received?.headers?.["in-reply-to"] !== sent.message_id ||
      !(Date.parse(received.created_at) >= Date.parse(sent.created_at))) {
    return { status: "unmatched-reply" };
  }
  if (received.authentication?.dmarc !== "pass") return { status: "unverified-sender" };
  const body = typeof received.text === "string" ? received.text : "";
  const separators = [/(^|\n)>/m, /(^|\n)On [^\n]*(?:\n[^\n]*){0,2} wrote:\s*(?:\n|$)/, /(^|\n)(?:-- |-----Original Message-----)\s*(?:\n|$)/];
  const firstQuote = separators.reduce((end, separator) => {
    const at = body.search(separator);
    return at < 0 ? end : Math.min(end, at);
  }, body.length);
  const note = body.slice(0, firstQuote).trim();
  if (!note || note.length > 4000) return { status: "review-message-text" };
  return { status: "matched", receiptId, note };
}
