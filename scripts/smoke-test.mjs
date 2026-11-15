const baseUrl = process.argv[2];
const expectedSha = process.argv[3];
if (!baseUrl) throw new Error("Base URL is required");

const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(20_000) });
if (!response.ok) throw new Error(`Health check returned HTTP ${response.status}`);
const body = await response.json();
if (!body.ok) throw new Error("Health check did not return ok=true");
if (expectedSha && body.deployment !== expectedSha) {
  throw new Error(`Deployment SHA mismatch: expected ${expectedSha}, received ${body.deployment}`);
}
console.log(JSON.stringify(body));
