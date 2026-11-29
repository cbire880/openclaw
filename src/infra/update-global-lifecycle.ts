import { coerceErrorMessage } from "@openclaw/normalization-core/error-coercion";
import { parseSemver } from "./runtime-guard.js";
import type { CommandRunner } from "./update-global-command-runner.js";
import { readPackageManagerProbeValue } from "./update-npm-prefix.js";

export type NpmLifecyclePolicy = "unflagged" | "allow-scripts-advisory" | "allow-scripts";

export type NpmOwner = {
  version: string | null;
  lifecyclePolicy: NpmLifecyclePolicy | null;
  probeError?: string;
};

function resolveNpmLifecyclePolicy(version: string): NpmLifecyclePolicy | null {
  const parsed = parseSemver(version);
  if (!parsed) {
    return null;
  }
  return parsed.major >= 12
    ? "allow-scripts"
    : parsed.major === 11 && parsed.minor >= 16
      ? "allow-scripts-advisory"
      : "unflagged";
}

export async function resolveNpmOwner(params: {
  command: string;
  cwd: string;
  runCommand: CommandRunner;
  timeoutMs: number;
}): Promise<NpmOwner> {
  const result = await params
    // Spawn brokers retain their own working directory when one is omitted.
    // Probe from the selected install instead, so an inaccessible broker cwd
    // cannot prevent the fail-closed lifecycle-policy check from running.
    .runCommand([params.command, "--version"], { cwd: params.cwd, timeoutMs: params.timeoutMs })
    .catch((error: unknown) => ({
      stdout: "",
      stderr: coerceErrorMessage(error),
      code: 1,
    }));
  const version = result.code === 0 ? readPackageManagerProbeValue(result.stdout) : "";
  return {
    version: version || null,
    lifecyclePolicy: version ? resolveNpmLifecyclePolicy(version) : null,
    ...(result.code === 0 || !result.stderr ? {} : { probeError: result.stderr }),
  };
}
