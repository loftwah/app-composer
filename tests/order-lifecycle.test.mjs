import test from "node:test";
import assert from "node:assert/strict";
import { manageOrders } from "../src/lib/orders.ts";
import { reduceOrder } from "../src/lib/order-contract.ts";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";

const origin = "https://composer.loftwah.com";
const workspaceId = "ws-orders-lifecycle";
const userId = "fictional-orders-owner";
const uuid = () => crypto.randomUUID();

function database() {
  return sqliteD1({
    schema:
      migration("0003_stacks.sql") +
      "\n" +
      migration("0004_stack_publications.sql") +
      "\n" +
      migration("0014_orders.sql") +
      "\n" +
      migration("0025_order_payment_state.sql"),
  });
}

async function prepared() {
  const db = database();
  await db.batch([
    db
      .prepare("INSERT INTO creator_workspaces(id,name) VALUES(?,?)")
      .bind(workspaceId, "Fixture orders"),
    db
      .prepare("INSERT INTO creator_members(workspace_id,user_id,role) VALUES(?,?,'owner')")
      .bind(workspaceId, userId),
  ]);
  const runtime = {
    PUBLIC_ORIGIN: origin,
    DB: db,
    RESOURCE_ACCOUNT_ID: "fixture-account",
    RESOURCE_ENVIRONMENT: "production",
  };
  const call = (input) =>
    manageOrders(
      {
        user: { id: userId, role: 50 },
        input,
        request: new Request(
          origin + "/_emdash/api/plugins/composer-stacks/ordersWrite",
          {
            method: "POST",
            headers: { Origin: origin, "X-EmDash-Request": "1" },
          },
        ),
      },
      runtime,
    );
  const create = async () => {
    const snapshot = await call({
      action: "create-fixture",
      workspace: workspaceId,
      operation: uuid(),
      provider: "stripe",
      fulfilmentOwner: "composer-printful",
    });
    assert.equal(snapshot.ok, true, snapshot.message);
    return snapshot.orders[0];
  };
  return { db, call, create };
}

test("a checkout cannot become uncertain after payment is established", async () => {
  const f = await prepared();
  try {
    let view = await f.create();
    const paid = await f.call({
      action: "observe-fixture",
      workspace: workspaceId,
      order: view.order.id,
      operation: uuid(),
      expectedRevision: view.revision,
      scenario: "payment-paid",
    });
    assert.equal(paid.ok, true, paid.message);
    view = paid.orders[0];
    assert.equal(view.order.payment, "paid");
    const timeout = await f.call({
      action: "timeout-fixture",
      workspace: workspaceId,
      order: view.order.id,
      operation: uuid(),
      expectedRevision: view.revision,
    });
    assert.equal(timeout.ok, false);
    assert.equal(timeout.code, "CONFLICT");
    assert.equal(
      (
        await f.db
          .prepare(
            "SELECT state FROM creator_order_actions WHERE order_id=? AND kind='create-checkout'",
          )
          .bind(view.order.id)
          .first()
      ).state,
      "prepared",
    );
  } finally {
    f.db.cleanup();
  }
});

test("fulfilment cannot be prepared while the checkout outcome is unknown", async () => {
  const f = await prepared();
  try {
    let view = await f.create();
    const timedOut = await f.call({
      action: "timeout-fixture",
      workspace: workspaceId,
      order: view.order.id,
      operation: uuid(),
      expectedRevision: view.revision,
    });
    assert.equal(timedOut.ok, true, timedOut.message);
    view = timedOut.orders[0];
    assert.equal(view.actions.find((a) => a.kind === "create-checkout").state, "unknown");
    const paid = await f.call({
      action: "observe-fixture",
      workspace: workspaceId,
      order: view.order.id,
      operation: uuid(),
      expectedRevision: view.revision,
      scenario: "payment-paid",
    });
    assert.equal(paid.ok, true, paid.message);
    view = paid.orders[0];
    assert.equal(view.order.payment, "paid");
    const prepare = await f.call({
      action: "prepare-fixture-draft",
      workspace: workspaceId,
      order: view.order.id,
      operation: uuid(),
      expectedRevision: view.revision,
    });
    assert.equal(prepare.ok, false);
    assert.equal(prepare.code, "CONFLICT");
    assert.equal(
      (
        await f.db
          .prepare(
            "SELECT COUNT(*) AS n FROM creator_order_actions WHERE order_id=? AND kind='prepare-fulfilment'",
          )
          .bind(view.order.id)
          .first()
      ).n,
      0,
    );
  } finally {
    f.db.cleanup();
  }
});

test("the database refuses an unknown payment state and caps retained events", async () => {
  const f = await prepared();
  try {
    await assert.rejects(
      async () =>
        f.db
          .prepare(
            "INSERT INTO creator_orders(id,workspace_id,creation_key,installation_account,installation_environment,provider,provider_account,payment_environment,proof,payment_state,order_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
          )
          .bind(
            uuid(),
            workspaceId,
            "invalid-state",
            "fixture-account",
            "production",
            "stripe",
            "fixture-stripe",
            "fixture",
            "fixture",
            "not-a-payment-state",
            "{}",
          )
          .run(),
      /Unsupported payment state/,
    );
    const view = await f.create();
    for (let index = 0; index < 100; index++)
      await f.db
        .prepare(
          "INSERT INTO creator_order_events(operation,workspace_id,order_id,kind,digest,event_json,outcome) VALUES(?,?,?,?,?,?,?)",
        )
        .bind(
          uuid(),
          workspaceId,
          view.order.id,
          "fixture",
          "digest-" + index,
          "{}",
          "applied",
        )
        .run();
    const blocked = await f.call({
      action: "observe-fixture",
      workspace: workspaceId,
      order: view.order.id,
      operation: uuid(),
      expectedRevision: view.revision,
      scenario: "payment-paid",
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, "CONFLICT", blocked.message);
    assert.equal(
      (
        await f.db
          .prepare(
            "SELECT COUNT(*) AS n FROM creator_order_events WHERE order_id=?",
          )
          .bind(view.order.id)
          .first()
      ).n,
      100,
    );
  } finally {
    f.db.cleanup();
  }
});

test("checkout completion alone cannot establish payment and refunds cannot regress", () => {
  const order = {
    version: "composer.order/1",
    id: "123e4567-e89b-42d3-a456-426614174000",
    workspace: "ws-orders-lifecycle",
    app: "fictional-reading-club",
    checkoutOwner: "custom",
    provider: "stripe",
    providerAccount: "fixture-stripe",
    environment: "fixture",
    proof: "fixture",
    title: "Fictional reading-club guide",
    amount: 1200,
    currency: "AUD",
    payment: "unpaid",
    refundedAmount: 0,
    attempt: {
      id: "123e4567-e89b-42d3-a456-426614174001",
      providerReference: null,
      observationRevision: 0,
    },
    fulfilmentOwner: "none",
    fulfilment: "not-requested",
  };
  const event = (patch) => ({
    version: "composer.order-event/1",
    id: crypto.randomUUID(),
    order: order.id,
    workspace: order.workspace,
    provider: order.provider,
    providerAccount: order.providerAccount,
    environment: order.environment,
    attempt: order.attempt.id,
    amount: order.amount,
    currency: order.currency,
    observationRevision: 1,
    kind: "payment.current-state",
    state: "paid",
    refundedAmount: 0,
    providerState: "fictional",
    ...patch,
  });
  assert.throws(
    () =>
      reduceOrder(order, event({ kind: "checkout.completed", state: "paid" })),
    /Checkout completion alone/,
  );
  const paid = reduceOrder(order, event({})).order;
  assert.equal(paid.payment, "paid");
  assert.throws(
    () =>
      reduceOrder(paid, event({ observationRevision: 2, state: "pending" })),
    /cannot undo an established payment/,
  );
  const refunded = reduceOrder(
    paid,
    event({
      observationRevision: 2,
      kind: "refund.current-state",
      state: "refunded",
      refundedAmount: order.amount,
    }),
  ).order;
  assert.equal(refunded.payment, "refunded");
  assert.throws(
    () =>
      reduceOrder(
        refunded,
        event({
          observationRevision: 3,
          kind: "refund.current-state",
          state: "partially-refunded",
          refundedAmount: 600,
        }),
      ),
    /regressed|undo a recorded refund/,
  );
});

test("Orders reads the latest 30 events per visible order in one scoped query", async (t) => {
  const f = await prepared();
  t.after(() => f.db.cleanup());
  const queries = [];
  let failedRead;
  const list = () => manageOrders({
    user: { id: userId, role: 50 },
    input: { action: "list", workspace: workspaceId },
    request: new Request(origin + "/_emdash/api/plugins/composer-stacks/ordersRead"),
  }, {
    PUBLIC_ORIGIN: origin,
    RESOURCE_ACCOUNT_ID: "fixture-account",
    RESOURCE_ENVIRONMENT: "production",
    DB: {
      prepare(sql) {
        queries.push(sql);
        if (failedRead && sql.includes(failedRead))
          return { bind: () => ({ all: async () => ({ success: false, results: [] }) }) };
        return f.db.prepare(sql);
      },
    },
  });
  assert.deepEqual((await list()).orders, []);
  assert.ok(!queries.some(sql => sql.includes("creator_order_")));
  await f.create();
  await f.create();
  const initial = await list();
  assert.equal(initial.orders.length, 2);
  await f.db.prepare("INSERT INTO creator_workspaces(id,name) VALUES('other-orders','Other')").run();
  const event = f.db.prepare(
    "INSERT INTO creator_order_events(operation,workspace_id,order_id,kind,digest,event_json,outcome,created_at) VALUES(?,?,?,'fixture','digest','{}','applied',?)",
  );
  const expected = new Map();
  for (const { order } of initial.orders) {
    const ids = Array.from({ length: 33 }, uuid);
    await f.db.batch([
      ...ids.map(id => event.bind(id, workspaceId, order.id, "2026-01-01")),
      event.bind(uuid(), "other-orders", order.id, "2027-01-01"),
    ]);
    expected.set(order.id, ids.sort().reverse().slice(0, 30));
  }
  const fulfilmentId = uuid();
  await f.db.prepare(
    "INSERT INTO creator_order_actions(id,workspace_id,order_id,kind,state) VALUES(?,?,?,'prepare-fulfilment','prepared')",
  ).bind(fulfilmentId, workspaceId, initial.orders[0].order.id).run();
  queries.length = 0;
  const result = await list();
  assert.equal(result.ok, true, result.message);
  assert.equal(result.orders.length, 2);
  assert.equal(queries.filter(sql => sql.includes("FROM creator_order_events")).length, 1);
  assert.equal(queries.filter(sql => sql.includes("FROM creator_order_actions")).length, 1);
  for (const { order, events, actions } of result.orders) {
    assert.deepEqual(events.map(({ operation }) => operation), expected.get(order.id));
    const actionIds = [order.attempt.id];
    if (order.id === initial.orders[0].order.id) actionIds.push(fulfilmentId);
    assert.deepEqual(actions.map(({ id }) => id), actionIds);
  }
  for (const source of ["creator_orders", "creator_order_events", "creator_order_actions"]) {
    failedRead = "FROM " + source;
    const failed = await list();
    assert.equal(failed.ok, false);
    assert.equal(failed.code, "UNAVAILABLE");
  }
  failedRead = undefined;
  await f.db.prepare("UPDATE creator_orders SET installation_account='other' WHERE id=?")
    .bind(initial.orders[1].order.id).run();
  const scoped = await list();
  assert.deepEqual(scoped.orders.map(view => view.order.id), [initial.orders[0].order.id]);
  await f.db.prepare("UPDATE creator_order_actions SET workspace_id='other-orders' WHERE order_id=?")
    .bind(initial.orders[0].order.id).run();
  const missing = await list();
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "UNAVAILABLE");
});
