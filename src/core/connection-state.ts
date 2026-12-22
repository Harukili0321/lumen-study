/** Why the last model request failed: no answer from the API at all, the
 *  service refused it for now (overloaded, rate limited), or another error. */
export type RetryReason = "connection" | "busy" | "request";

/** What a running turn's model connection is doing while no reply arrives
 *  (null: the reply is arriving). Live view state only, never saved. */
export type ConnectionState =
	/** Nothing has arrived since `since` (ms). */
	| { kind: "quiet"; since: number }
	/** The request failed and is being sent again; `attempt` of at most
	 *  `maxRetries`, when the CLI says. */
	| { kind: "retrying"; reason: RetryReason; attempt?: number; maxRetries?: number };
