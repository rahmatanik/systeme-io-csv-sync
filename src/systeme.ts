export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) =>
  Promise<{ status: number; headers: { get(n: string): string | null }; text(): Promise<string> }>;

export interface SystemeOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
}

export interface Tag { id: number; name: string }
export interface Contact { id: number; email: string; tags?: Tag[] }

export class SystemeError extends Error {
  status: number;
  constructor(status: number, body: string) {
    super(`Systeme.io API ${status}: ${body.slice(0, 300)}`);
    this.name = "SystemeError";
    this.status = status;
  }
}

/** Minimal Systeme.io public API wrapper (header: X-API-Key). */
export class SystemeClient {
  private apiKey: string;
  private baseUrl: string;
  private fetchFn: FetchLike;
  private sleep: (ms: number) => Promise<void>;
  private maxRetries: number;

  constructor(o: SystemeOptions) {
    this.apiKey = o.apiKey;
    this.baseUrl = (o.baseUrl ?? "https://api.systeme.io/api").replace(/\/$/, "");
    this.fetchFn = o.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.maxRetries = o.maxRetries ?? 5;
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { "X-API-Key": this.apiKey, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchFn(this.baseUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await res.text();
      if (res.status === 429 && attempt < this.maxRetries) {
        const ra = Number(res.headers.get("retry-after"));
        await this.sleep(ra > 0 ? ra * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      if (res.status >= 400) throw new SystemeError(res.status, text);
      return (text ? JSON.parse(text) : undefined) as T;
    }
  }

  async listTags(): Promise<Tag[]> {
    const out: Tag[] = [];
    let after: number | undefined;
    for (;;) {
      const q = `/tags?limit=100${after ? `&startingAfter=${after}` : ""}`;
      const page = await this.request<{ items: Tag[]; hasMore?: boolean }>("GET", q);
      out.push(...page.items);
      if (!page.hasMore || page.items.length === 0) return out;
      after = page.items[page.items.length - 1].id;
    }
  }

  createTag(name: string): Promise<Tag> {
    return this.request("POST", "/tags", { name });
  }

  async findContactByEmail(email: string): Promise<Contact | null> {
    const page = await this.request<{ items: Contact[] }>("GET", `/contacts?email=${encodeURIComponent(email)}&limit=10`);
    return page.items.find((c) => c.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  createContact(email: string, fields: { slug: string; value: string }[], locale?: string): Promise<Contact> {
    return this.request("POST", "/contacts", { email, fields, ...(locale ? { locale } : {}) });
  }

  updateContact(id: number, fields: { slug: string; value: string }[]): Promise<Contact> {
    return this.request("PATCH", `/contacts/${id}`, { fields });
  }

  async assignTag(contactId: number, tagId: number): Promise<void> {
    await this.request("POST", `/contacts/${contactId}/tags`, { tagId });
  }
}
