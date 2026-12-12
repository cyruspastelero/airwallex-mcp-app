/** The contract every feature's widget half implements. */
export interface View<Payload = unknown> {
  /** Matches `structuredContent.view` from the feature's widget tool. */
  id: string;
  render(root: HTMLElement, payload: Payload): void | Promise<void>;
  /**
   * Optional: fill the widget while the model is still writing the call to
   * this tool (MCP Apps streams tool input). Hosts that don't stream skip it.
   */
  input?: {
    tool: string;
    partial?(root: HTMLElement, args: Record<string, unknown>): void;
    complete?(root: HTMLElement, args: Record<string, unknown>): void;
  };
}
