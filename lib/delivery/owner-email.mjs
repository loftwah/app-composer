const origin = "https://composer.loftwah.com";

export function deliveryFeedback(receiptId) {
  if (typeof receiptId !== "string" || !/^[1-9][0-9]{0,19}$/.test(receiptId))
    return null;
  const receipt = `https://github.com/loftwah/app-composer/issues/11#issuecomment-${receiptId}`;
  const path = `/release?delivery=${receiptId}#delivery-feedback`;
  return { receipt, path, url: origin + path };
}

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
