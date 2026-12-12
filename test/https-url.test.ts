import { describe, expect, it } from "vitest";
import { httpsUrl } from "../src/features/https-url";
import { toInvoice } from "../src/features/invoice-builder/map";
import { toCheckout } from "../src/features/subscriptions/map";

describe("hosted urls", () => {
  it("only_https_urls_are_kept", () => {
    expect(httpsUrl("https://pay.example.com/x")).toBe("https://pay.example.com/x");
    expect(httpsUrl("http://pay.example.com/x")).toBe("");
    expect(httpsUrl("javascript:alert(1)")).toBe("");
    expect(httpsUrl("not a url")).toBe("");
  });

  it("mappers_drop_non_https_links", () => {
    expect(toCheckout({ id: "c", url: "javascript:alert(1)" }).url).toBe("");
    expect(toInvoice({ id: "inv_abcdef1", hosted_url: "http://x.test" }, [], []).hosted_url).toBe("");
  });
});
