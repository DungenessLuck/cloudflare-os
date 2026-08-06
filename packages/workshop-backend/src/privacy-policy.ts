import type { AiModelConfig } from "@gadgets/workshop-shared/api";

/** Information handling classes used by Maia's task-routing policy. */
export type InformationClass = "unclassified" | "local" | "veiled" | "shareable" | "public";

/** Destinations distinguished by whether task context leaves this machine. */
export type TaskDestination = "local-agent" | "remote-agent";

export type PrivacyDecision = {
  status: "allow" | "review" | "deny";
  reason: string;
};

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Return true only for an explicitly local provider whose configured endpoint resolves to this
 * machine. A provider label alone is insufficient: Ollama and LM Studio can both point elsewhere.
 */
export function isMachineLocalModel(config: AiModelConfig): boolean {
  if (config.provider !== "ollama" && config.provider !== "lmstudio") return false;

  let defaultUrl = config.provider === "lmstudio"
    ? "http://localhost:1234"
    : "http://localhost:11434";
  try {
    let url = new URL(config.apiUrl ?? defaultUrl);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Evaluate an information route. `userApproved` must come from trusted local approval state, never
 * from a task capsule or model-authored field.
 */
export function evaluateInformationRoute(
    informationClass: InformationClass,
    destination: TaskDestination,
    userApproved = false): PrivacyDecision {
  if (informationClass === "unclassified") {
    return {status: "deny", reason: "Unclassified information cannot be routed."};
  }
  if (destination === "local-agent") {
    return {status: "allow", reason: "The task remains on this machine."};
  }

  switch (informationClass) {
    case "local":
      return {status: "deny", reason: "Local information cannot leave this machine."};
    case "veiled":
      return {
        status: "deny",
        reason: "Veiled information must be transformed locally and reclassified before routing.",
      };
    case "shareable":
      return userApproved
        ? {status: "allow", reason: "Suzanne approved this shareable task for remote routing."}
        : {status: "review", reason: "Remote routing requires Suzanne's explicit approval."};
    case "public":
      return {status: "allow", reason: "Public information may be routed remotely."};
    default:
      return informationClass satisfies never;
  }
}

/**
 * Enforce the fork's first agent-spawning boundary: spawned agents are local until a separately
 * authenticated, user-reviewed remote route exists. A null model creates a dormant local chat.
 */
export function assertSpawnerModelIsLocal(config: AiModelConfig | undefined): void {
  if (!config || isMachineLocalModel(config)) return;
  throw new Error(
      "Agent spawning is local-only. Remote agents require a reviewed privacy task capsule.");
}
