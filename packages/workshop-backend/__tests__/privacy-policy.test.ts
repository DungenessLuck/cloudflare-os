import { describe, expect, it } from "vitest";
import type { AiModelConfig } from "@gadgets/workshop-shared/api";
import {
  assertSpawnerModelIsLocal,
  evaluateInformationRoute,
  isMachineLocalModel,
} from "../src/privacy-policy.js";

function model(overrides: Partial<AiModelConfig> = {}): AiModelConfig {
  return {
    provider: "lmstudio",
    model: "local-model",
    apiToken: "",
    ...overrides,
  };
}

describe("isMachineLocalModel", () => {
  it("recognizes default and explicit loopback LM Studio endpoints", () => {
    expect(isMachineLocalModel(model())).toBe(true);
    expect(isMachineLocalModel(model({apiUrl: "http://127.0.0.1:1234/v1"}))).toBe(true);
    expect(isMachineLocalModel(model({apiUrl: "http://[::1]:1234"}))).toBe(true);
  });

  it("recognizes loopback Ollama endpoints", () => {
    expect(isMachineLocalModel(model({provider: "ollama"}))).toBe(true);
  });

  it("rejects remote endpoints even when they use a local-provider label", () => {
    expect(isMachineLocalModel(model({apiUrl: "https://models.example.com/v1"}))).toBe(false);
    expect(isMachineLocalModel(model({apiUrl: "http://192.168.1.25:1234"}))).toBe(false);
  });

  it("rejects cloud-provider labels even with a loopback URL", () => {
    expect(isMachineLocalModel(model({
      provider: "openai",
      apiUrl: "http://localhost:1234/v1",
    }))).toBe(false);
  });
});

describe("evaluateInformationRoute", () => {
  it("denies unclassified information everywhere", () => {
    expect(evaluateInformationRoute("unclassified", "local-agent").status).toBe("deny");
    expect(evaluateInformationRoute("unclassified", "remote-agent").status).toBe("deny");
  });

  it("keeps local and veiled information off remote routes", () => {
    expect(evaluateInformationRoute("local", "remote-agent").status).toBe("deny");
    expect(evaluateInformationRoute("veiled", "remote-agent", true).status).toBe("deny");
  });

  it("requires trusted approval before routing shareable information remotely", () => {
    expect(evaluateInformationRoute("shareable", "remote-agent").status).toBe("review");
    expect(evaluateInformationRoute("shareable", "remote-agent", true).status).toBe("allow");
  });

  it("allows classified information to remain local and public information to go remote", () => {
    expect(evaluateInformationRoute("local", "local-agent").status).toBe("allow");
    expect(evaluateInformationRoute("public", "remote-agent").status).toBe("allow");
  });
});

describe("assertSpawnerModelIsLocal", () => {
  it("permits local models and dormant local chats", () => {
    expect(() => assertSpawnerModelIsLocal(model())).not.toThrow();
    expect(() => assertSpawnerModelIsLocal(undefined)).not.toThrow();
  });

  it("blocks remote models until a reviewed task-capsule route exists", () => {
    expect(() => assertSpawnerModelIsLocal(model({provider: "anthropic"})))
      .toThrow("Agent spawning is local-only");
  });
});
