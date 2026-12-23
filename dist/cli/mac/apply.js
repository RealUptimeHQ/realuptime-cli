import { CliError } from "../errors.js";
import { apiRequest } from "../http.js";
import { ASSERTION_FIELDS } from "./definition.js";
import { desiredRegions } from "./plan.js";
export async function fetchChecks(client) {
    const response = await apiRequest(client, { path: "/checks" });
    if (!response || !Array.isArray(response.checks)) {
        throw new CliError("GET /checks returned an unexpected shape (no `checks` array).");
    }
    return response.checks;
}
/** The `POST /checks` body for a desired check: exactly its fields, nothing
 * defaulted client-side (the API applies its own defaults). */
export function createBody(desired) {
    const body = {};
    for (const [key, value] of Object.entries(desired))
        if (value !== undefined)
            body[key] = value;
    return body;
}
/** The `PATCH /checks/:id/assertions` body: the assertion fields only. An
 * empty object clears every assertion (the route is a full replace). */
export function assertionsBody(desired) {
    const body = {};
    for (const field of ASSERTION_FIELDS)
        if (desired[field] !== undefined)
            body[field] = desired[field];
    return body;
}
/** A 30-second check counts more toward the plan's limit, so slowing one
 * frees allowance and runs before the creates. */
function rank(action) {
    if (action.kind === "delete")
        return 0;
    if (action.kind === "create")
        return 2;
    const slower = action.kind === "update" && action.changes.some((c) => c.field === "intervalSeconds" && typeof c.from === "number" && c.to > c.from);
    return slower ? 1 : 3;
}
export async function applyPlan(client, plan) {
    const ordered = [...plan.actions].filter((a) => a.kind !== "noop").sort((a, b) => rank(a) - rank(b));
    const steps = [];
    let failed = false;
    for (const action of ordered) {
        if (failed) {
            steps.push({ action, status: "skipped" });
            continue;
        }
        try {
            await runAction(client, action);
            steps.push({ action, status: "applied" });
        }
        catch (err) {
            failed = true;
            steps.push({ action, status: "failed", error: err instanceof CliError ? (err.code ? `${err.message} [${err.code}]` : err.message) : err instanceof Error ? err.message : String(err) });
        }
    }
    return { steps, ok: !failed };
}
async function runAction(client, action) {
    switch (action.kind) {
        case "create":
            await apiRequest(client, { method: "POST", path: "/checks", body: createBody(action.desired) });
            return;
        case "update":
            // url and interval go first and together: the API checks both before it
            // saves either, so a refusal leaves the monitor as it was.
            if (action.patchUrl || action.patchInterval) {
                const body = {};
                if (action.patchUrl)
                    body.url = action.desired.url;
                if (action.patchInterval)
                    body.intervalSeconds = action.desired.intervalSeconds;
                await apiRequest(client, { method: "PATCH", path: `/checks/${encodeURIComponent(action.id)}`, body });
            }
            if (action.patchRegions) {
                await apiRequest(client, { method: "PATCH", path: `/checks/${encodeURIComponent(action.id)}`, body: { regions: desiredRegions(action.desired) } });
            }
            if (action.patchLatency) {
                await apiRequest(client, { method: "PATCH", path: `/checks/${encodeURIComponent(action.id)}`, body: { latencyThresholdMs: action.desired.latencyThresholdMs } });
            }
            if (action.patchAssertions) {
                await apiRequest(client, { method: "PATCH", path: `/checks/${encodeURIComponent(action.id)}/assertions`, body: assertionsBody(action.desired) });
            }
            return;
        case "delete":
            await apiRequest(client, { method: "DELETE", path: `/checks/${encodeURIComponent(action.id)}` });
            return;
        case "noop":
            return;
    }
}
export function renderApplyResult(result) {
    const lines = [];
    for (const step of result.steps) {
        const label = `${step.action.kind} check "${step.action.name}"`;
        if (step.status === "applied")
            lines.push(`  ok   ${label}`);
        else if (step.status === "failed")
            lines.push(`  FAIL ${label}: ${step.error}`);
        else
            lines.push(`  skip ${label} (stopped after the failure above)`);
    }
    const applied = result.steps.filter((s) => s.status === "applied").length;
    lines.push(result.ok ? `Applied ${applied} change${applied === 1 ? "" : "s"}.` : `Stopped: ${applied} applied, 1 failed, ${result.steps.length - applied - 1} skipped.`);
    return lines.join("\n");
}
