import test from "node:test";
import assert from "node:assert/strict";
import { deliverResend } from "../src/lib/resend-delivery.mjs";
const runtime = {
  RESEND_API_KEY: "fictional-key",
  RESEND_FROM_ADDRESS: "composer@example.com",
  RESEND_ALLOWED_RECIPIENTS: "owner@example.com",
};
const message = {
  to: "owner@example.com",
  subject: "Synthetic transport test",
  text: "Fictional test message.",
  cc: ["owner@example.com"],
  replyTo: "reply@example.com",
};
test("email transport preserves recipients and reply address without following redirects", async () => {
  let actual;
  await deliverResend(message, runtime, async (url, options) => {
    if (!["follow", "manual"].includes(options.redirect))
      throw new TypeError(
        "Cloudflare only supports follow or manual redirects",
      );
    actual = { url, options };
    return new Response("{}");
  });
  assert.equal(actual.url, "https://api.resend.com/emails");
  assert.equal(actual.options.redirect, "manual");
  assert.equal(actual.options.headers.Authorization, "Bearer fictional-key");
  const body = JSON.parse(actual.options.body);
  assert.deepEqual(body.cc, message.cc);
  assert.equal(body.reply_to, message.replyTo);
  assert.match(actual.options.headers["Idempotency-Key"], /^composer-/);
});
test("unconfigured, uninvited and plus-alias recipients never reach provider", async () => {
  let calls = 0;
  const send = async () => {
    calls++;
    return new Response("{}");
  };
  await assert.rejects(deliverResend(message, {}, send), /not configured/);
  for (const override of [
    { to: "stranger@example.com" },
    { to: "owner+tag@example.com" },
    { cc: ["stranger@example.com"] },
  ])
    await assert.rejects(
      deliverResend({ ...message, ...override }, runtime, send),
      /not invited/,
    );
  assert.equal(calls, 0);
});
test("non-string mail bindings fail before the transport runs", async () => {
  let calls = 0;
  const send = async () => {
    calls++;
    return Response.json({});
  };
  for (const [key, value] of Object.entries(runtime)) {
    await assert.rejects(
      deliverResend(message, { ...runtime, [key]: [value] }, send),
      { message: "Composer email is not configured." },
      key,
    );
  }
  assert.equal(calls, 0);
});
test("provider errors expose status only", async () => {
  await assert.rejects(
    deliverResend(
      message,
      runtime,
      async () => new Response("private provider payload", { status: 429 }),
    ),
    { message: "Composer email delivery failed (429)." },
  );
});

test("redirected provider responses fail without a second request", async () => {
  let calls = 0;
  await assert.rejects(
    deliverResend(message, runtime, async () => {
      calls++;
      return new Response("private redirect payload", {
        status: 302,
        headers: { Location: "https://untrusted.example" },
      });
    }),
    { message: "Composer email delivery failed (302)." },
  );
  assert.equal(calls, 1);
});

test("persisted message key and minimal provider identity survive without exposing response payload", async () => {
  let key;
  const result = await deliverResend(
    message,
    runtime,
    async (_, options) => {
      key = options.headers["Idempotency-Key"];
      return Response.json({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        private: "discard",
      });
    },
    { idempotencyKey: "composer-enquiry-v1/persisted-message" },
  );
  assert.equal(key, "composer-enquiry-v1/persisted-message");
  assert.deepEqual(result, {
    accepted: true,
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  });
  let calls = 0;
  await assert.rejects(
    deliverResend(
      message,
      runtime,
      async () => {
        calls++;
        return Response.json({});
      },
      { idempotencyKey: "bad\r\nheader" },
    ),
    /operation key/,
  );
  assert.equal(calls, 0);
});

test("owner delivery mail points to its exact private feedback entry", async () => {
  const { deliveryFeedback, ownerDeliveryMessage } = await import("../lib/delivery/owner-email.mjs");
  const receiptId = "7307614501";
  const feedback = deliveryFeedback(receiptId);
  assert.equal(feedback.receipt, "https://github.com/loftwah/app-composer/issues/11#issuecomment-7307614501");
  assert.equal(feedback.path, "/release?delivery=7307614501#delivery-feedback");
  const ownMessage = ownerDeliveryMessage({ to: "owner@example.test", subject: "Delivery", text: "An outcome.", receiptId });
  assert.equal(ownMessage.replyTo, undefined);
  assert.match(ownMessage.text, /Leave private feedback on this delivery/);
  assert.ok(ownMessage.text.endsWith(feedback.url));
  const receiving = ownerDeliveryMessage({ ...ownMessage, text: "An outcome.", receiptId, replyTo: "replies@example.test" });
  assert.equal(receiving.replyTo, "replies@example.test");
  assert.match(receiving.text, /Reply to this email/);
  for (const id of ["0", "1#other", "1&delivery=2", "https://example.test/", 1])
    assert.equal(deliveryFeedback(id), null);
});

test("only authenticated replies to the exact owner delivery expose bounded text", async () => {
  const { deliveryFeedback, ownerDeliveryReply } = await import("../lib/delivery/owner-email.mjs");
  const route = {
    receiptId: "7307614501", from: "composer@example.test",
    owner: "owner@example.test", replyTo: "inbox@example.test",
  };
  const sent = {
    from: route.from, to: [route.owner], reply_to: [route.replyTo],
    message_id: "<delivery@example.test>", created_at: "2026-12-01T00:00:00Z",
    text: "Delivered.\n\n" + deliveryFeedback(route.receiptId).url,
  };
  const received = {
    from: 'Owner <OWNER@example.test>', to: [route.replyTo],
    created_at: "2026-12-01T00:00:30Z",
    headers: { "in-reply-to": sent.message_id },
    authentication: { dmarc: "pass" },
    text: "Keep the shortcut.\r\n\r\nOn Tuesday:\r\n> Previous message\r\n",
  };
  const check = (data) => ownerDeliveryReply(sent, { ...received, ...data }, route);
  assert.deepEqual(check({ text: "Keep the shortcut.\n\nOn Tuesday, Composer wrote:\n> Earlier text" }), {
    status: "matched", receiptId: route.receiptId, note: "Keep the shortcut.",
  });
  assert.deepEqual(check({ from: "unexpected@example.test" }), { status: "unmatched-reply" });
  assert.deepEqual(check({ headers: { "in-reply-to": "<another@example.test>" } }), { status: "unmatched-reply" });
  assert.deepEqual(check({ to: ["elsewhere@example.test"] }), { status: "unmatched-reply" });
  assert.deepEqual(check({ authentication: { dmarc: "fail" }, headers: { ...received.headers, "authentication-results": "dmarc=pass" } }), { status: "unverified-sender" });
  assert.deepEqual(check({ text: "x".repeat(4001) }), { status: "review-message-text" });
  assert.deepEqual(check({ text: null, html: "<p>Text in HTML only</p>" }), { status: "review-message-text" });
  assert.deepEqual(ownerDeliveryReply({ ...sent, to: ["someone-else@example.test"] }, received, route),
    { status: "unmatched-delivery" });
});
