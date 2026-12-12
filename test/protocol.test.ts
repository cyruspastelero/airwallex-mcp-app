import { describe, expect, it } from "vitest";
import { toolData, WIDGET_DATA_KEY } from "../src/shared/protocol";

describe("toolData", () => {
  it("reads_structured_content_when_the_model_may_see_it", () => {
    expect(toolData({ structuredContent: { view: "fx" } })).toEqual({ view: "fx" });
  });

  it("reads_widget_only_data_from_meta_when_there_is_no_structured_content", () => {
    expect(toolData({ _meta: { [WIDGET_DATA_KEY]: { view: "balances", balances: [] } } })).toEqual({
      view: "balances",
      balances: [],
    });
  });

  it("returns_undefined_when_the_result_carries_no_data", () => {
    expect(toolData({ _meta: { other: 1 } })).toBeUndefined();
    expect(toolData({})).toBeUndefined();
  });
});
