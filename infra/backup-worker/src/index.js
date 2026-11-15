import { WorkflowEntrypoint } from "cloudflare:workers";

export class D1BackupWorkflow extends WorkflowEntrypoint {
  async run(_event, step) {
    const exportUrl = `https://api.cloudflare.com/client/v4/accounts/${this.env.ACCOUNT_ID}/d1/database/${this.env.DATABASE_ID}/export`;
    const headers = {
      "content-type": "application/json",
      authorization: `Bearer ${this.env.D1_REST_API_TOKEN}`,
    };

    const bookmark = await step.do("start D1 export", async () => {
      const response = await fetch(exportUrl, { method: "POST", headers, body: JSON.stringify({ output_format: "polling" }) });
      const payload = await response.json();
      if (!response.ok || !payload.success || !payload.result?.at_bookmark) {
        throw new Error(`Unable to start D1 export: HTTP ${response.status}`);
      }
      return payload.result.at_bookmark;
    });

    const exportResult = await step.do("wait for D1 export", { retries: { limit: 20, delay: "30 seconds", backoff: "constant" } }, async () => {
      const response = await fetch(exportUrl, { method: "POST", headers, body: JSON.stringify({ current_bookmark: bookmark }) });
      const payload = await response.json();
      if (!response.ok || !payload.success || !payload.result?.signed_url) {
        throw new Error(`D1 export is not ready: HTTP ${response.status}`);
      }
      return { signedUrl: payload.result.signed_url, filename: payload.result.filename };
    });

    await step.do("stream backup into R2", async () => {
      const dump = await fetch(exportResult.signedUrl);
      if (!dump.ok || !dump.body) throw new Error(`Unable to download D1 dump: HTTP ${dump.status}`);
      const date = new Date().toISOString().slice(0, 10);
      const key = `production/${date}/${exportResult.filename}`;
      await this.env.BACKUP_BUCKET.put(key, dump.body, {
        httpMetadata: { contentType: "application/sql" },
        customMetadata: { databaseId: this.env.DATABASE_ID, bookmark, createdAt: new Date().toISOString() },
      });
      console.log({ event: "backup_complete", key, bookmark });
    });
  }
}

export default {
  async fetch() {
    return new Response("Not found", { status: 404 });
  },
};
