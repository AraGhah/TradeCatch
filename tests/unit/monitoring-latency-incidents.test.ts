import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createIncidentEngine } from "../../src/product/reliability/incidents";
import { createObserver } from "../../src/product/reliability/observations";
import { evaluateApiTraffic } from "../../src/product/reliability/rules";
import { createMemoryReliabilityStore } from "../../src/product/reliability/store";
import { DEFAULT_THRESHOLDS } from "../../src/product/reliability/thresholds";
import type { BucketDelta } from "../../src/product/reliability/types";

const MIN = 60_000;
const START = Date.parse("2026-12-22T18:00:00.000Z");
const T = DEFAULT_THRESHOLDS;

/**
 * The incident lifecycle for latency, end to end through the real rule and the
 * real incident engine: one email per continuing incident, and recovery only on
 * measured improvement (2026-12-22 evidence: every "Abnormal response latency"
 * incident resolved 10 minutes after a dashboard session simply ended).
 */
function harness() {
  const store = createMemoryReliabilityStore();
  let clock = START;
  const now = () => new Date(clock);
  const engine = createIncidentEngine({ store, thresholds: T, now });
  async function traffic(durations: number[]) {
    const observer = createObserver({ now: () => clock });
    for (const durationMs of durations) observer.record({ pathname: "/api/businesses/x/calls", status: 200, durationMs });
    let rows: BucketDelta[] = [];
    await observer.flush(async (r) => void (rows = r), true);
    await store.addBuckets(rows);
  }
  /** One monitor run: evaluate, report, sweep. */
  async function run() {
    const buckets = await store.listBuckets(new Date(clock - 15 * MIN).toISOString());
    for (const finding of evaluateApiTraffic(buckets, now(), T))
      await engine.report({ ...finding, correlationId: "mon_test", simulated: false });
    await engine.sweepRecovered();
  }
  const latency = async () => (await store.listIncidents()).filter((i) => i.fingerprint === "api:latency");
  return {
    store,
    traffic,
    run,
    latency,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

const slowBurst = [...Array(30).fill(400), ...Array(10).fill(4_800)];

describe("latency incidents", () => {
  it("send one alert for a continuing slow period, however many runs see it", async () => {
    const h = harness();
    for (let minute = 0; minute < 8; minute += 1) {
      await h.traffic(slowBurst);
      await h.run();
      h.advance(MIN);
    }
    const [incident] = await h.latency();
    assert.equal(incident.status, "open");
    assert.equal(incident.occurrenceCount, 8);
    const alerts = (await h.store.listAlertDeliveries()).filter((a) => a.incidentId === incident.id);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].kind, "opened");
  });

  it("stay open when the traffic stops: silence is not proof of recovery", async () => {
    const h = harness();
    await h.traffic(slowBurst);
    await h.run();
    // The burst ends (the dashboard is closed); quiet time passes with no traffic.
    for (let minute = 0; minute < 30; minute += 1) {
      h.advance(MIN);
      await h.run();
    }
    assert.equal((await h.latency())[0].status, "open", "30 quiet minutes: still unconfirmed, still open");
  });

  it("resolve once enough requests are measured and found fast", async () => {
    const h = harness();
    await h.traffic(slowBurst);
    await h.run();
    h.advance(11 * MIN); // past the 10-minute window and quiet time
    await h.traffic(Array(40).fill(150));
    await h.run();
    const [incident] = await h.latency();
    assert.equal(incident.status, "resolved");
    const events = await h.store.listIncidentEvents(incident.id);
    assert.ok(events.some((e) => e.kind === "resolved" && /enough requests were measured/.test(e.detail ?? "")));
  });

  it("resolve as unconfirmed after an hour with nothing to measure, saying so", async () => {
    const h = harness();
    await h.traffic(slowBurst);
    await h.run();
    // Last seen at minute 9 (the burst stays inside the 10-minute window until then).
    for (let minute = 0; minute < 75; minute += 1) {
      h.advance(MIN);
      await h.run();
    }
    const [incident] = await h.latency();
    assert.equal(incident.status, "resolved");
    const events = await h.store.listIncidentEvents(incident.id);
    assert.ok(events.some((e) => e.kind === "resolved" && /without confirmation/.test(e.detail ?? "")));
  });

  it("do not resolve while the slowness continues, even after the quiet period", async () => {
    const h = harness();
    await h.traffic(slowBurst);
    await h.run();
    h.advance(11 * MIN);
    // Too few slow requests to report again (outlier guard), but still slow overall.
    await h.traffic([...Array(30).fill(4_500)]);
    await h.store.addBuckets([]);
    await h.run();
    assert.equal((await h.latency())[0].status, "open");
  });

  it("alert again for a genuinely new slow period after recovery", async () => {
    const h = harness();
    await h.traffic(slowBurst);
    await h.run();
    h.advance(11 * MIN);
    await h.traffic(Array(40).fill(150));
    await h.run();
    h.advance(3 * 60 * MIN);
    await h.traffic(slowBurst);
    await h.run();
    const incidents = await h.latency();
    const open = incidents.filter((i) => i.status !== "resolved");
    assert.equal(open.length, 1);
    const alerts = await h.store.listAlertDeliveries();
    assert.equal(alerts.filter((a) => a.kind === "opened").length, 2);
  });
});
