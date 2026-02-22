/* ══════════════════════════════════════════════════════════
   Mock APIM Data — Products, APIs, and Operations
   ══════════════════════════════════════════════════════════ */

export interface ApiOperation {
  id: string;
  name: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS";
  urlTemplate: string;
}

export interface Api {
  id: string;
  name: string;
  path: string;
  description: string;
  operations: ApiOperation[];
}

export interface Product {
  id: string;
  name: string;
  description: string;
  apiIds: string[]; // references Api.id
}

/** Scope levels at which policies can be defined */
export type PolicyScopeLevel = "product" | "all-apis" | "api" | "operation";

export interface PolicyScope {
  key: string;         // unique key used to store policies, e.g. "product:starter"
  level: PolicyScopeLevel;
  label: string;       // display label, e.g. "Starter" or "GET /echo"
  breadcrumb: string;  // full breadcrumb path, e.g. "All APIs > Echo API > GET /echo"
}

/* ── APIs & Operations ── */
export const MOCK_APIS: Api[] = [
  {
    id: "echo-api",
    name: "Echo API",
    path: "/echo",
    description: "A simple echo service for testing",
    operations: [
      { id: "echo-get", name: "Retrieve resource", method: "GET", urlTemplate: "/" },
      { id: "echo-post", name: "Create resource", method: "POST", urlTemplate: "/" },
      { id: "echo-put", name: "Update resource", method: "PUT", urlTemplate: "/{id}" },
      { id: "echo-delete", name: "Delete resource", method: "DELETE", urlTemplate: "/{id}" },
    ],
  },
  {
    id: "petstore-api",
    name: "Petstore API",
    path: "/petstore",
    description: "Sample Petstore API (OpenAPI 3.0)",
    operations: [
      { id: "pet-list", name: "List pets", method: "GET", urlTemplate: "/pets" },
      { id: "pet-get", name: "Get pet by ID", method: "GET", urlTemplate: "/pets/{petId}" },
      { id: "pet-create", name: "Create pet", method: "POST", urlTemplate: "/pets" },
      { id: "pet-update", name: "Update pet", method: "PUT", urlTemplate: "/pets/{petId}" },
      { id: "pet-delete", name: "Delete pet", method: "DELETE", urlTemplate: "/pets/{petId}" },
    ],
  },
  {
    id: "conference-api",
    name: "Conference API",
    path: "/conference",
    description: "Conference session and speaker management",
    operations: [
      { id: "conf-sessions", name: "Get sessions", method: "GET", urlTemplate: "/sessions" },
      { id: "conf-session", name: "Get session details", method: "GET", urlTemplate: "/sessions/{sessionId}" },
      { id: "conf-speakers", name: "Get speakers", method: "GET", urlTemplate: "/speakers" },
      { id: "conf-topics", name: "Get topics", method: "GET", urlTemplate: "/topics" },
    ],
  },
];

/* ── Products ── */
export const MOCK_PRODUCTS: Product[] = [
  {
    id: "starter",
    name: "Starter",
    description: "Free tier — limited access with rate limiting",
    apiIds: ["echo-api"],
  },
  {
    id: "unlimited",
    name: "Unlimited",
    description: "Full access to all APIs with no throttling",
    apiIds: ["echo-api", "petstore-api", "conference-api"],
  },
];

/* ── Mock product-level policies ── */
export interface ProductPolicyEntry {
  name: string;
  icon: string;
  category: string;
  detail?: string; // e.g. "100 requests/min"
}

export interface ProductPolicies {
  productId: string;
  inbound: ProductPolicyEntry[];
  outbound: ProductPolicyEntry[];
  backend: ProductPolicyEntry[];
  onError: ProductPolicyEntry[];
}

export const MOCK_PRODUCT_POLICIES: ProductPolicies[] = [
  {
    productId: "starter",
    inbound: [
      { name: "rate-limit", icon: "⏱️", category: "Access Restriction", detail: "100 requests/min" },
      { name: "validate-jwt", icon: "🔑", category: "Authentication" },
    ],
    outbound: [],
    backend: [],
    onError: [],
  },
  {
    productId: "unlimited",
    inbound: [
      { name: "rate-limit", icon: "⏱️", category: "Access Restriction", detail: "1000 requests/min" },
    ],
    outbound: [],
    backend: [],
    onError: [],
  },
];

/**
 * Get all products that contain a given API.
 * Returns product info + their policies.
 */
export function getProductsForApi(apiId: string): { product: Product; policies: ProductPolicies }[] {
  return MOCK_PRODUCTS
    .filter((p) => p.apiIds.includes(apiId))
    .map((p) => ({
      product: p,
      policies: MOCK_PRODUCT_POLICIES.find((pp) => pp.productId === p.id) ?? {
        productId: p.id, inbound: [], outbound: [], backend: [], onError: [],
      },
    }));
}

/* ── Helper: build a PolicyScope for any level ── */
export function buildScope(
  level: PolicyScopeLevel,
  ids: { productId?: string; apiId?: string; operationId?: string } = {}
): PolicyScope {
  switch (level) {
    case "product": {
      const product = MOCK_PRODUCTS.find((p) => p.id === ids.productId);
      return {
        key: `product:${ids.productId}`,
        level: "product",
        label: product?.name ?? ids.productId ?? "",
        breadcrumb: `Products > ${product?.name ?? ids.productId}`,
      };
    }
    case "all-apis":
      return {
        key: "all-apis",
        level: "all-apis",
        label: "All APIs",
        breadcrumb: "All APIs",
      };
    case "api": {
      const api = MOCK_APIS.find((a) => a.id === ids.apiId);
      return {
        key: `api:${ids.apiId}`,
        level: "api",
        label: api?.name ?? ids.apiId ?? "",
        breadcrumb: `All APIs > ${api?.name ?? ids.apiId}`,
      };
    }
    case "operation": {
      const api = MOCK_APIS.find((a) => a.id === ids.apiId);
      const op = api?.operations.find((o) => o.id === ids.operationId);
      return {
        key: `operation:${ids.apiId}:${ids.operationId}`,
        level: "operation",
        label: op ? `${op.method} ${op.urlTemplate}` : ids.operationId ?? "",
        breadcrumb: `All APIs > ${api?.name ?? ids.apiId} > ${op?.name ?? ids.operationId}`,
      };
    }
  }
}

/* ── HTTP method color mapping ── */
export function getMethodColor(method: string): string {
  switch (method) {
    case "GET": return "text-emerald-700 bg-emerald-50 border-emerald-200";
    case "POST": return "text-blue-700 bg-blue-50 border-blue-200";
    case "PUT": return "text-amber-700 bg-amber-50 border-amber-200";
    case "DELETE": return "text-red-700 bg-red-50 border-red-200";
    case "PATCH": return "text-purple-700 bg-purple-50 border-purple-200";
    default: return "text-gray-700 bg-gray-50 border-gray-200";
  }
}

/* ── Scope hierarchy frame for nested border visualization ── */
export interface ScopeFrame {
  label: string;
  level: PolicyScopeLevel;
  isActive: boolean; // true only for the innermost (current) scope
}

/**
 * Build the hierarchy of frames to render as nested border rectangles.
 * - product → [Product name]
 * - all-apis → [All APIs]
 * - api → [All APIs, API name]
 * - operation → [All APIs, API name, Operation label]
 */
export function buildScopeFrames(scopeKey: string, scopeLevel: PolicyScopeLevel): ScopeFrame[] {
  const frames: ScopeFrame[] = [];

  if (scopeLevel === "product") {
    const productId = scopeKey.replace("product:", "");
    const product = MOCK_PRODUCTS.find((p) => p.id === productId);
    frames.push({ label: product?.name ?? productId, level: "product", isActive: true });
    return frames;
  }

  // All API-hierarchy scopes start with "All APIs"
  frames.push({ label: "All APIs", level: "all-apis", isActive: scopeLevel === "all-apis" });

  if (scopeLevel === "api" || scopeLevel === "operation") {
    const parts = scopeKey.split(":");
    const apiId = parts[1];
    const api = MOCK_APIS.find((a) => a.id === apiId);
    frames.push({ label: api?.name ?? apiId, level: "api", isActive: scopeLevel === "api" });

    if (scopeLevel === "operation") {
      const operationId = parts[2];
      const op = api?.operations.find((o) => o.id === operationId);
      frames.push({
        label: op ? `${op.method} ${op.urlTemplate}` : operationId,
        level: "operation",
        isActive: true,
      });
    }
  }

  return frames;
}

/**
 * Get the scope keys for all ancestor scopes of the given scope.
 * Returns them in order from outermost to innermost (excluding the scope itself).
 * - product → [] (no parents)
 * - all-apis → [] (no parents)
 * - api → ["all-apis"]
 * - operation → ["all-apis", "api:<apiId>"]
 */
export function getParentScopeKeys(scopeKey: string, scopeLevel: PolicyScopeLevel): { key: string; label: string; level: PolicyScopeLevel }[] {
  const parents: { key: string; label: string; level: PolicyScopeLevel }[] = [];

  if (scopeLevel === "api") {
    parents.push({ key: "all-apis", label: "All APIs", level: "all-apis" });
  } else if (scopeLevel === "operation") {
    const parts = scopeKey.split(":");
    const apiId = parts[1];
    const api = MOCK_APIS.find((a) => a.id === apiId);
    parents.push({ key: "all-apis", label: "All APIs", level: "all-apis" });
    parents.push({ key: `api:${apiId}`, label: api?.name ?? apiId, level: "api" });
  }
  // product and all-apis have no parents

  return parents;
}
