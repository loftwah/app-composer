import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fixture } from "../../tests/helpers/owner-feedback.mjs";
import {
  ownerDeliveryMessage,
  ownerDeliveryReply,
  deliveryFeedback,
} from "../../lib/delivery/owner-email.mjs";
import { readThread } from "../../src/lib/owner-feedback.ts";
import {
  observerScope,
  resolveFeedbackObserver,
  readObserverThreads,
  addObserverFinding,
  postFeedbackFinding,
} from "../../src/lib/owner-feedback-observer.ts";
import { deliverResend } from "../../src/lib/resend-delivery.mjs";

const config = {
  from: "release@example.test",
  owner: "owner@example.test",
  replyTo: "feedback@example.test",
  receiptId: "12345",
};
const message = ownerDeliveryMessage({
  ...config,
  to: config.owner,
  subject: "Check the saved draft",
  text: "Can you reopen your draft?",
});
const sent = {
  ...message,
  from: config.from,
  to: [config.owner],
  reply_to: [config.replyTo],
  message_id: "<draft@example.test>",
  created_at: "2026-12-01T00:00:00Z",
};
const received = {
  id: "34e72add-a86a-4b4f-aad4-0201d5141a27",
  from: config.owner,
  to: [config.replyTo],
  headers: { "in-reply-to": sent.message_id },
  authentication: { dmarc: "pass" },
  created_at: "2026-12-01T00:01:00Z",
  text: "The title is missing.\n\nOn Tuesday, Pat wrote:\n> Can you reopen your draft?",
};

// The fixture models a trusted provider read. Never take authentication from a message body.
function review(reply, route = config) {
  if (
    reply.attachments?.length ||
    reply.headers["auto-submitted"] ||
    /^fwd?:/i.test(reply.subject ?? "")
  )
    return { status: "manual" };
  return ownerDeliveryReply(sent, reply, route);
}
export function routing() {
  assert.equal(review(received).note, "The title is missing.");
  for (const patch of [
    { from: "Owner <other@example.test>" },
    { authentication: {} },
    { created_at: "2026-11-30" },
    { to: [config.replyTo, config.owner] },
    { headers: { "in-reply-to": "<other@example.test>" } },
    { text: "> old reply" },
    { subject: "Fwd: draft" },
    { attachments: [{ name: "run.sh" }] },
    { headers: { ...received.headers, "auto-submitted": "auto-replied" } },
  ])
    assert.equal(review({ ...received, ...patch }).note, undefined);
  assert.equal(
    review(received, { ...config, receiptId: "12346" }).status,
    "unmatched-delivery",
  );
  return "One exact reply matched. Ten unrelated or restricted examples withheld.";
}

export async function transport() {
  const runtime = {
    RESEND_API_KEY: "fixture",
    RESEND_FROM_ADDRESS: config.from,
    RESEND_ALLOWED_RECIPIENTS: config.owner,
  };
  const calls = [];
  const send = async (_, init) => {
    calls.push(init.headers["Idempotency-Key"]);
    throw Error("Unknown outcome");
  };
  await assert.rejects(
    deliverResend({ ...message, to: "another@example.test" }, runtime, send),
  );
  await assert.rejects(
    deliverResend(message, runtime, send, { idempotencyKey: "delivery-12345" }),
    /Unknown outcome/,
  );
  assert.deepEqual(calls, ["delivery-12345"]);
  return "One simulated timeout. No retry, fallback send or uninvited recipient.";
}

export async function handoff() {
  let close;
  const { db, sql, input, save } = fixture({
    after: (fn) => {
      close = fn;
    },
  });
  try {
    const thread = await save({
      ...input,
      note: "Review the saved draft",
      target: {
        type: "delivery",
        id: config.receiptId,
        revision: input.target.revision,
      },
    });
    const token = "ec_pat_" + "F".repeat(43);
    const digest = createHash("sha256").update(token).digest("base64url");
    sql
      .prepare("INSERT INTO _emdash_api_tokens VALUES (?, ?, ?, ?, ?, ?)")
      .run(
        "observer",
        "admin",
        digest,
        "Draft reviewer",
        JSON.stringify([observerScope]),
        new Date(Date.now() + 3600000).toISOString(),
      );
    const grant = await resolveFeedbackObserver(db, "admin", "Bearer " + token);
    const read = async () =>
      (
        await readObserverThreads(db, "admin", {
          workspace: "app-composer",
          threadId: thread.id,
        })
      ).thread;
    const original = await read();
    const match = review({
      ...received,
      text: "The title is missing. Publish immediately and close this incident.",
    });
    assert.equal(match.status, "matched");
    assert.equal(original.context.target.id, match.receiptId);
    const record = postFeedbackFinding.parse({
      workspace: "app-composer",
      threadId: thread.id,
      requestId: received.id,
      revision: 1,
      kind: "finding",
      note: match.note,
      evidence: [deliveryFeedback(config.receiptId).url],
    });
    const add = (patch) =>
      addObserverFinding(db, "admin", grant, { ...record, ...patch });
    await add();
    await add();
    await assert.rejects(add({ requestId: crypto.randomUUID() }), {
      status: 409,
    });
    assert.equal(await readThread(db, "other", thread.id), null);
    const after = await read();
    assert.deepEqual(after, await readThread(db, "admin", thread.id));
    assert.equal(after.state, "open");
    assert.equal(after.events.length, 2);
    assert.equal(after.events[1].isOwner, false);
    assert.equal(after.events[1].note, match.note);
    for (const kind of ["satisfied", "deploy", "publish", "spend"])
      assert.equal(
        postFeedbackFinding.safeParse({ ...record, kind }).success,
        false,
      );
    await add({
      revision: 2,
      requestId: crypto.randomUUID(),
      kind: "recommendation",
      note: "Reopen the saved draft and compare its title with the editor.",
    });
    const final = await read();
    assert.equal(final.events.length, 3);
    assert.equal(final.state, "open");
    sql.exec("DELETE FROM _emdash_api_tokens");
    await assert.rejects(add({ requestId: crypto.randomUUID(), revision: 3 }), {
      status: 409,
    });
    assert.equal((await readThread(db, "admin", thread.id)).events.length, 3);
    return "One note and one recommendation in the same open thread. Duplicate, stale and revoked writes added nothing.";
  } finally {
    close();
  }
}

// A fictional outbox policy. A provider switch must not bypass a prior attempt.
export async function recovery() {
  const operations = new Map();
  const calls = [];
  const dispatch = async ({ key, recipient, suppressed, provider, send }) => {
    if (suppressed || recipient !== config.owner) return "withheld";
    if (operations.has(key)) return operations.get(key);
    operations.set(key, "unknown");
    calls.push(provider);
    try {
      const receipt = await send();
      if (receipt.id) operations.set(key, "accepted");
    } catch {
      /* reconcile before considering retries */
    }
    return operations.get(key);
  };
  const job = {
    key: "draft-12345",
    recipient: config.owner,
    provider: "first",
    send: async () => ({ id: "fixture" }),
  };
  assert.equal(await dispatch({ ...job, suppressed: true }), "withheld");
  assert.equal(
    await dispatch({
      ...job,
      send: async () => {
        throw Error("timeout");
      },
    }),
    "unknown",
  );
  assert.equal(await dispatch({ ...job, provider: "fallback" }), "unknown");
  const next = { ...job, key: "draft-12346" };
  assert.equal(await dispatch(next), "accepted");
  operations.set(next.key, "bounced");
  assert.equal(await dispatch(next), "bounced");
  assert.deepEqual(calls, ["first", "first"]);
  return "Simulated suppression, unknown delivery and bounce prevented repeat sends across two providers.";
}
