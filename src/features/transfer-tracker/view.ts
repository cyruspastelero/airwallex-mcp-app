import { statusLabel } from "../../shared/format";
import { callTool, displayModeButton, errorMessage, poll, tellModel } from "../../ui/bridge";
import { busy, errorBox, h, money, mount, title } from "../../ui/dom";
import type { View } from "../../ui/view";
import {
  FINAL_STATUSES,
  TRACKER_VIEW,
  TRANSFER_STAGES,
  type TrackedTransferDto,
  type TrackerPayload,
} from "./types";
import "./view.css";

type Stage = (typeof TRANSFER_STAGES)[number];
const POLL_EVERY_MS = 5_000;
const POLL_FOR_MS = 15 * 60_000;

const stageIndex = (status: string): number => TRANSFER_STAGES.indexOf(status as Stage);
const isFinal = (status: string): boolean => FINAL_STATUSES.includes(status);

/** The next status a bank would report, for the simulate button. */
function nextStage(status: string): Stage | undefined {
  const i = stageIndex(status);
  return i >= 0 ? TRANSFER_STAGES[i + 1] : undefined;
}

function timeline(t: TrackedTransferDto): HTMLElement {
  const failed = t.status === "FAILED" || t.status === "CANCELLED";
  const at = stageIndex(t.status);
  return h(
    "ol",
    { class: "track" },
    ...TRANSFER_STAGES.map((stage, i) => {
      const state = failed
        ? i <= Math.max(at, 0)
          ? "done"
          : "todo"
        : i < at || t.status === "PAID"
          ? "done"
          : i === at
            ? "now"
            : "todo";
      return h(
        "li",
        { class: state, "aria-current": state === "now" ? "step" : undefined },
        h("span", { class: "dot", "aria-hidden": "true" }, state === "done" ? "✓" : ""),
        h("span", {}, statusLabel(stage)),
      );
    }),
    failed
      ? h(
          "li",
          { class: "fail" },
          h("span", { class: "dot", "aria-hidden": "true" }, "!"),
          h(
            "span",
            {},
            t.failure_reason ? `${statusLabel(t.status)}: ${t.failure_reason}` : statusLabel(t.status),
          ),
        )
      : null,
  );
}

export function renderTracker(root: HTMLElement, first: TrackedTransferDto): void {
  let transfer = first;
  const body = h("div", {});
  const live = h("p", { class: "hint live", role: "status" });
  const problem = h("div", {});
  const advance = h("button", { type: "button", class: "btn" }, "");
  const fail = h("button", { type: "button", class: "btn quiet" }, "Simulate a failure");
  const controls = h("div", { class: "actions" }, advance, fail, displayModeButton("pip", "Keep in view"));
  let stop: () => void = () => {};

  const draw = (): void => {
    const t = transfer;
    body.replaceChildren(
      h(
        "div",
        { class: "track-head" },
        h("strong", { class: "num" }, `${money(t.amount, t.currency)} to ${t.recipient}`),
        h(
          "span",
          { class: "hint num" },
          `Reference ${t.short_reference_id}${t.reference ? `, "${t.reference}"` : ""}`,
        ),
      ),
      timeline(t),
    );
    const next = nextStage(t.status);
    advance.hidden = !next;
    fail.hidden = isFinal(t.status);
    if (next) advance.textContent = `Simulate bank: move to ${statusLabel(next)}`;
    if (isFinal(t.status)) {
      stop();
      live.textContent = `Final status: ${statusLabel(t.status)}.`;
    }
  };

  const update = (next: TrackedTransferDto): void => {
    const changed = next.status !== transfer.status;
    transfer = next;
    draw();
    if (changed) {
      tellModel(
        `Transfer ${next.short_reference_id} is now ${next.status}${next.failure_reason ? ` (${next.failure_reason})` : ""}.`,
      );
    }
  };

  const check = async (): Promise<boolean> => {
    const { transfer: latest } = await callTool<{ transfer: TrackedTransferDto }>("get_transfer", {
      transfer_id: transfer.id,
    });
    update(latest);
    live.textContent = `Live. Checked ${new Date().toLocaleTimeString()}.`;
    return isFinal(latest.status);
  };

  const simulate = async (button: HTMLButtonElement, next_status: string): Promise<void> => {
    busy(button, "Updating…");
    problem.replaceChildren();
    try {
      const { transfer: moved } = await callTool<{ transfer: TrackedTransferDto }>("simulate_transfer_step", {
        transfer_id: transfer.id,
        next_status,
      });
      update(moved);
    } catch (error: unknown) {
      problem.replaceChildren(
        errorBox(
          `The sandbox didn't accept this simulated step, so the status is unchanged. ${errorMessage(error)}`,
        ),
      );
    } finally {
      busy(button, null);
      draw();
    }
  };

  advance.addEventListener("click", () => {
    const next = nextStage(transfer.status);
    if (next) void simulate(advance, next);
  });
  fail.addEventListener("click", () => void simulate(fail, "FAILED"));

  mount(root, title("Transfer status"), body, live, controls, problem);
  draw();
  if (!isFinal(transfer.status)) {
    live.textContent = "Live. Checking every 5 seconds.";
    stop = poll(check, {
      everyMs: POLL_EVERY_MS,
      maxMs: POLL_FOR_MS,
      alive: () => root.contains(body),
      onError: (error) => problem.replaceChildren(errorBox(errorMessage(error))),
    });
  }
}

export const transferTrackerView: View<TrackerPayload> = {
  id: TRACKER_VIEW,
  render: (root, payload) => renderTracker(root, payload.transfer),
};
