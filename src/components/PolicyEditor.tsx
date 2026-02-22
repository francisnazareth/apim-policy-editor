"use client";

import { useState, useCallback, useRef, useEffect, type ReactNode } from "react";
import {
  buildScopeFrames,
  getParentScopeKeys,
  getProductsForApi,
  MOCK_APIS,
  type ScopeFrame,
  type PolicyScopeLevel,
  type PolicyScope,
  type ProductPolicies,
  type Product,
} from "@/data/mockData";
/* ══════════════════════════════════════════════════════════
   Types
   ══════════════════════════════════════════════════════════ */

interface IpRange {
  from: string;
  to: string;
}

interface RateLimitOperation {
  name: string;
  calls: string;
  renewalPeriod: string;
}

interface RateLimitApi {
  name: string;
  calls: string;
  renewalPeriod: string;
  operations: RateLimitOperation[];
}

interface PolicyNode {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  config: Record<string, string>;
  ipRanges?: IpRange[];
  rateLimitApis?: RateLimitApi[];
}

type LaneId = "inbound" | "backend" | "outbound" | "on-error";

export interface PolicyLane {
  id: LaneId;
  label: string;
  description: string;
  headerColor: string;
  headerTextColor: string;
  bgColor: string;
  borderColor: string;
  accentColor: string;
  nodes: PolicyNode[];
  note?: string;
}

/* ── Built-in policy templates ─── */
const POLICY_TEMPLATES: Record<string, { name: string; description: string; category: string; icon: string; defaults: Record<string, string> }[]> = {
  inbound: [
    // 1. Access control & security
    { name: "validate-jwt", description: "Validate a JWT token in the request", category: "Authentication", icon: "🔑", defaults: { "header-name": "Authorization", "failed-status-code": "401" } },
    { name: "validate-azure-ad-token", description: "Validate a Microsoft Entra ID token", category: "Authentication", icon: "🔑", defaults: { "tenant-id": "", "header-name": "Authorization", "failed-status-code": "401" } },
    { name: "check-header", description: "Check for a required header value", category: "Access Restriction", icon: "✅", defaults: { name: "", value: "", "failed-check-httpcode": "403", "failed-check-error-message": "" } },
    { name: "ip-filter", description: "Filter (allow/deny) by IP address", category: "Access Restriction", icon: "🛡️", defaults: { action: "allow" } },
    { name: "cors", description: "Add CORS support", category: "Cross-Domain", icon: "🌐", defaults: { "allowed-origins": "*", "allowed-methods": "GET,POST" } },
    { name: "authentication-basic", description: "Authenticate with backend using HTTP Basic", category: "Authentication", icon: "🔓", defaults: { username: "", password: "" } },
    { name: "authentication-certificate", description: "Authenticate with backend using client certificate", category: "Authentication", icon: "🔐", defaults: { thumbprint: "", "certificate-id": "", body: "", password: "" } },
    { name: "authentication-managed-identity", description: "Authenticate using Managed Identity (Microsoft Entra ID)", category: "Authentication", icon: "🔑", defaults: { resource: "", "client-id": "", "output-token-variable-name": "", "ignore-error": "false" } },
    { name: "get-authorization-context", description: "Get authorization context from a configured provider", category: "Authentication", icon: "🔏", defaults: { "provider-id": "", "authorization-id": "", "context-variable-name": "", "ignore-error": "false" } },
    // 2. Traffic management & throttling
    { name: "rate-limit", description: "Limit call rate by subscription", category: "Access Restriction", icon: "⏱️", defaults: { calls: "20", "renewal-period": "90", "retry-after-header-name": "", "retry-after-variable-name": "", "remaining-calls-header-name": "", "remaining-calls-variable-name": "", "total-calls-header-name": "" } },
    { name: "rate-limit-by-key", description: "Limit call rate by an arbitrary key", category: "Access Restriction", icon: "⏱️", defaults: { calls: "20", "renewal-period": "90", "counter-key": "", "increment-condition": "" } },
    { name: "quota", description: "Enforce call volume quota by subscription", category: "Access Restriction", icon: "📊", defaults: { calls: "1000", "renewal-period": "604800", bandwidth: "" } },
    { name: "quota-by-key", description: "Enforce call volume quota by an arbitrary key", category: "Access Restriction", icon: "📊", defaults: { calls: "1000", "renewal-period": "604800", "counter-key": "" } },
    { name: "limit-concurrency", description: "Limit concurrent executions of enclosed policies", category: "Access Restriction", icon: "🚦", defaults: { key: "", "max-count": "10" } },
    // 3. Request transformation
    { name: "set-header", description: "Set an HTTP request header", category: "Transformation", icon: "📝", defaults: { name: "", value: "", "exists-action": "override" } },
    { name: "remove-header", description: "Remove an HTTP header from request", category: "Transformation", icon: "🗑️", defaults: { name: "" } },
    { name: "set-method", description: "Change the HTTP request method", category: "Transformation", icon: "🔧", defaults: { method: "GET" } },
    { name: "rewrite-uri", description: "Rewrite the request URI", category: "Transformation", icon: "🔗", defaults: { template: "/" } },
    { name: "set-query-parameter", description: "Set a query parameter", category: "Transformation", icon: "🔍", defaults: { name: "", value: "", "exists-action": "override" } },
    { name: "set-body", description: "Set the request body", category: "Transformation", icon: "📦", defaults: { template: "" } },
    { name: "find-and-replace", description: "Find and replace string in request body", category: "Transformation", icon: "🔍", defaults: { from: "", to: "" } },
    { name: "json-to-xml", description: "Convert JSON to XML", category: "Transformation", icon: "🔄", defaults: { apply: "always" } },
    { name: "xml-to-json", description: "Convert XML to JSON", category: "Transformation", icon: "🔄", defaults: { apply: "always", "consider-accept-header": "true" } },
    // 4. Routing & backend preparation
    { name: "set-backend-service", description: "Dynamically change backend service URL", category: "Routing", icon: "🔀", defaults: { "backend-id": "", "base-url": "" } },
    { name: "set-variable", description: "Set or update a context variable", category: "Advanced", icon: "📌", defaults: { name: "", value: "" } },
    { name: "choose", description: "Conditionally apply policies based on expressions", category: "Advanced", icon: "🔀", defaults: {} },
    // 5. Mocking & short-circuiting
    { name: "mock-response", description: "Return a mocked response (skips backend)", category: "Advanced", icon: "🎭", defaults: { "status-code": "200", "content-type": "application/json" } },
    { name: "return-response", description: "Return a custom response (skips backend)", category: "Advanced", icon: "↩️", defaults: {} },
    // 6. Outbound calls & orchestration
    { name: "send-request", description: "Send an HTTP request to a specified URL", category: "Advanced", icon: "📡", defaults: { mode: "new", "response-variable-name": "", timeout: "30", "ignore-error": "false" } },
    { name: "send-one-way-request", description: "Fire-and-forget HTTP request", category: "Advanced", icon: "📡", defaults: { mode: "new" } },
    // 7. Logging & diagnostics
    { name: "log-to-eventhub", description: "Log data to Event Hub", category: "Logging", icon: "📊", defaults: { "logger-id": "" } },
    { name: "trace", description: "Add trace output for debugging", category: "Logging", icon: "🔎", defaults: { source: "", severity: "information" } },
    // 8. Caching
    { name: "cache-lookup", description: "Look up cached response (short-circuit backend)", category: "Caching", icon: "💾", defaults: { "vary-by-developer": "false", "vary-by-developer-groups": "false" } },
    { name: "cache-store", description: "Store response in cache", category: "Caching", icon: "💾", defaults: { duration: "3600" } },
  ],
  backend: [
    { name: "set-backend-service", description: "Dynamically change or select the backend service URL", category: "Routing", icon: "🔀", defaults: { "backend-id": "", "base-url": "" } },
    { name: "retry", description: "Retry on backend failures (timeouts, 5xx)", category: "Resiliency", icon: "🔄", defaults: { condition: "@(context.Response.StatusCode == 500)", count: "3", interval: "10", "max-interval": "", delta: "", "first-fast-retry": "false" } },
    { name: "circuit-breaker", description: "Protect backend from overload or repeated failures", category: "Resiliency", icon: "⚡", defaults: { "failure-threshold": "5", "recovery-period": "30" } },
    { name: "authentication-managed-identity", description: "Authenticate to backend using Managed Identity (Microsoft Entra ID)", category: "Authentication", icon: "🔑", defaults: { resource: "", "client-id": "", "output-token-variable-name": "", "ignore-error": "false" } },
    { name: "authentication-certificate", description: "Authenticate to backend using a client certificate (mTLS)", category: "Authentication", icon: "🔐", defaults: { thumbprint: "", "certificate-id": "", body: "", password: "" } },
    { name: "authentication-basic", description: "Authenticate to backend using HTTP Basic credentials", category: "Authentication", icon: "🔓", defaults: { username: "", password: "" } },
  ],
  outbound: [
    // Response shaping
    { name: "set-header", description: "Set an HTTP response header", category: "Transformation", icon: "📝", defaults: { name: "", value: "", "exists-action": "override" } },
    { name: "set-status", description: "Set HTTP response status code", category: "Transformation", icon: "🏷️", defaults: { code: "200", reason: "OK" } },
    { name: "set-body", description: "Set the response body", category: "Transformation", icon: "📦", defaults: { template: "" } },
    { name: "find-and-replace", description: "Find and replace string in response body", category: "Transformation", icon: "🔍", defaults: { from: "", to: "" } },
    { name: "json-to-xml", description: "Convert JSON to XML", category: "Transformation", icon: "🔄", defaults: { apply: "always" } },
    { name: "xml-to-json", description: "Convert XML to JSON", category: "Transformation", icon: "🔄", defaults: { apply: "always", "consider-accept-header": "true" } },
    // Control & flow
    { name: "choose", description: "Conditionally apply policies based on expressions", category: "Advanced", icon: "🔀", defaults: {} },
    { name: "set-variable", description: "Set or update a context variable", category: "Advanced", icon: "📌", defaults: { name: "", value: "" } },
    { name: "limit-concurrency", description: "Limit concurrent executions of enclosed policies", category: "Access Restriction", icon: "🚦", defaults: { key: "", "max-count": "10" } },
    // Outbound calls
    { name: "send-request", description: "Send an HTTP request to a specified URL", category: "Advanced", icon: "📡", defaults: { mode: "new", "response-variable-name": "", timeout: "30", "ignore-error": "false" } },
    { name: "send-one-way-request", description: "Fire-and-forget HTTP request", category: "Advanced", icon: "📡", defaults: { mode: "new" } },
    // Logging & diagnostics
    { name: "log-to-eventhub", description: "Log data to Event Hub", category: "Logging", icon: "📊", defaults: { "logger-id": "" } },
    { name: "trace", description: "Add trace output for debugging", category: "Logging", icon: "🔎", defaults: { source: "", severity: "information" } },
  ],
  "on-error": [
    // Control & flow
    { name: "choose", description: "Conditionally apply policies based on expressions", category: "Advanced", icon: "🔀", defaults: {} },
    { name: "retry", description: "Retry child policies on failure", category: "Resiliency", icon: "🔄", defaults: { condition: "@(context.Response.StatusCode == 500)", count: "3", interval: "10", "max-interval": "", delta: "", "first-fast-retry": "false" } },
    { name: "limit-concurrency", description: "Limit concurrent executions of enclosed policies", category: "Access Restriction", icon: "🚦", defaults: { key: "", "max-count": "10" } },
    { name: "return-response", description: "Return a custom error response", category: "Error Handling", icon: "↩️", defaults: {} },
    // Response shaping
    { name: "set-status", description: "Set error HTTP status code", category: "Error Handling", icon: "🏷️", defaults: { code: "500", reason: "Internal Server Error" } },
    { name: "set-header", description: "Set a response header on error", category: "Transformation", icon: "📝", defaults: { name: "", value: "", "exists-action": "override" } },
    { name: "set-method", description: "Change the HTTP request method", category: "Transformation", icon: "🔧", defaults: { method: "GET" } },
    { name: "find-and-replace", description: "Find and replace string in response body", category: "Transformation", icon: "🔍", defaults: { from: "", to: "" } },
    { name: "json-to-xml", description: "Convert JSON to XML", category: "Transformation", icon: "🔄", defaults: { apply: "always" } },
    { name: "xml-to-json", description: "Convert XML to JSON", category: "Transformation", icon: "🔄", defaults: { apply: "always", "consider-accept-header": "true" } },
    { name: "mock-response", description: "Return a mocked response and abort pipeline", category: "Advanced", icon: "🎭", defaults: { "status-code": "200" } },
    // Outbound calls
    { name: "send-request", description: "Send an HTTP request to a specified URL", category: "Advanced", icon: "📡", defaults: { mode: "new", "response-variable-name": "", timeout: "30", "ignore-error": "false" } },
    { name: "send-one-way-request", description: "Fire-and-forget error notification", category: "Advanced", icon: "📡", defaults: { mode: "new" } },
    // Logging & diagnostics
    { name: "log-to-eventhub", description: "Log errors to Event Hub", category: "Logging", icon: "📊", defaults: { "logger-id": "" } },
    { name: "trace", description: "Add trace output for debugging", category: "Logging", icon: "🔎", defaults: { source: "", severity: "information" } },
    // Variables
    { name: "set-variable", description: "Set or update a context variable", category: "Advanced", icon: "📌", defaults: { name: "", value: "" } },
  ],
};

let _nextId = 1;
const genId = () => `policy-${_nextId++}`;

/* ── Category → Carbon Tag color mapping ── */
function getCategoryTagStyle(category: string) {
  switch (category) {
    case "Authentication":
      return { border: "border-[#a6c8ff]", text: "text-[#0043ce]" };
    case "Access Restriction":
      return { border: "border-[#d4bbff]", text: "text-[#6929c4]" };
    case "Transformation":
      return { border: "border-[#c6c6c6]", text: "text-[#525252]" };
    case "Caching":
      return { border: "border-[#9ef0f0]", text: "text-[#005d5d]" };
    case "Cross-Domain":
      return { border: "border-[#bae6ff]", text: "text-[#00539a]" };
    case "Routing":
      return { border: "border-[#fdd13a]", text: "text-[#8a3800]" };
    case "Resiliency":
      return { border: "border-[#82cfff]", text: "text-[#003a6d]" };
    case "Error Handling":
      return { border: "border-[#ffb3b8]", text: "text-[#a2191f]" };
    case "Advanced":
      return { border: "border-[#d4bbff]", text: "text-[#491d8b]" };
    case "Logging":
      return { border: "border-[#a6c8ff]", text: "text-[#002d9c]" };
    default:
      return { border: "border-[#c6c6c6]", text: "text-[#525252]" };
  }
}

/* ══════════════════════════════════════════════════════════
   Sub-components
   ══════════════════════════════════════════════════════════ */

/* ── Validation helpers ── */
const REQUIRED_FIELDS: Record<string, string[]> = {
  "retry": ["condition", "count", "interval"],
  "authentication-managed-identity": ["resource"],
  "authentication-basic": ["username", "password"],
};

function getMissingRequiredFields(node: PolicyNode): string[] {
  // Special case: set-backend-service — at least one of backend-id/base-url
  if (node.name === "set-backend-service") {
    if (!node.config["backend-id"]?.trim() && !node.config["base-url"]?.trim()) {
      return ["backend-id or base-url"];
    }
    return [];
  }
  // Special case: authentication-certificate — at least one of thumbprint/certificate-id
  if (node.name === "authentication-certificate") {
    if (!node.config["thumbprint"]?.trim() && !node.config["certificate-id"]?.trim()) {
      return ["thumbprint or certificate-id"];
    }
    return [];
  }
  // Standard required-field check
  const fields = REQUIRED_FIELDS[node.name];
  if (!fields) return [];
  return fields.filter((f) => !node.config[f]?.trim());
}

function isPolicyIncomplete(node: PolicyNode): boolean {
  return getMissingRequiredFields(node).length > 0;
}

/* ── PolicyChip — Carbon Tag style ── */
function PolicyChip({
  node,
  isSelected,
  onSelect,
  onDelete,
  locked,
}: {
  node: PolicyNode;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  locked?: boolean;
}) {
  const tag = getCategoryTagStyle(node.category);
  const incomplete = isPolicyIncomplete(node);
  return (
    <div
      onClick={onSelect}
      className={`relative group cursor-pointer transition-all duration-100 inline-flex
        ${isSelected
          ? "ring-2 ring-[#0f62fe] ring-offset-1"
          : incomplete
            ? "ring-2 ring-[#da1e28]/60 ring-offset-1"
            : "hover:ring-1 hover:ring-[#0f62fe]/40 hover:ring-offset-1"
        }`}
      title={incomplete ? "Configuration incomplete — click to fix" : undefined}
    >
      {/* Delete button */}
      {!locked && (
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#da1e28] text-white text-[10px]
                   flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10"
        title="Remove policy"
      >
        ×
      </button>
      )}

      <div className={`border ${incomplete ? "border-[#da1e28]/60" : tag.border} border-opacity-50 bg-white rounded px-2.5 py-1.5 flex items-center gap-1.5`}>
        {incomplete && <span className="text-[10px] leading-none" title="Requires configuration">⚠️</span>}
        <span className="text-xs leading-none">{node.icon}</span>
        <span className={`text-xs font-medium ${incomplete ? "text-[#da1e28]" : tag.text} whitespace-nowrap`}>{node.name}</span>
      </div>
    </div>
  );
}

/* ── Horizontal connector with ghost + button ── */
function Connector({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex items-center shrink-0 group/conn">
      <div className="w-6 h-px bg-[#c6c6c6]" />
      <button
        onClick={onAdd}
        className="w-5 h-5 rounded flex items-center justify-center
                   text-[#8d8d8d] opacity-30 group-hover/conn:opacity-100
                   hover:bg-[#e0e0e0] hover:text-[#161616]
                   focus:opacity-100 focus:outline-2 focus:outline-offset-1 focus:outline-[#0f62fe]
                   transition-all text-xs font-medium leading-none"
        title="Add policy"
      >
        +
      </button>
      <div className="w-6 h-px bg-[#c6c6c6]" />
    </div>
  );
}

/* ── Small arrow head ── */
function SmallArrow() {
  return (
    <div className="flex items-center shrink-0">
      <div className="w-3 h-px bg-[#c6c6c6]" />
      <div className="w-0 h-0 border-t-[3px] border-t-transparent border-b-[3px] border-b-transparent border-l-[5px] border-l-[#c6c6c6]" />
    </div>
  );
}

/* ── ScrollableFlow — wraps horizontal chips with fade edges + chevron hints ── */
function ScrollableFlow({ children, tall }: { children: React.ReactNode; tall?: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    checkOverflow();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener("scroll", checkOverflow, { passive: true });
    const ro = new ResizeObserver(checkOverflow);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", checkOverflow); ro.disconnect(); };
  }, [checkOverflow]);

  // Re-check when children change (policies added/removed)
  useEffect(() => { checkOverflow(); });

  const scroll = (dir: number) => {
    scrollRef.current?.scrollBy({ left: dir * 200, behavior: "smooth" });
  };

  return (
    <div className="relative">
      {/* Left fade + chevron */}
      {canScrollLeft && (
        <>
          <div className="absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-white to-transparent z-10 pointer-events-none rounded-l" />
          <button
            onClick={() => scroll(-1)}
            className="absolute left-1 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded bg-[#e0e0e0]/80 flex items-center justify-center text-[#525252] hover:bg-[#c6c6c6] hover:text-[#161616] transition-all hover:-translate-x-0.5 cursor-pointer"
            title="Scroll to see more policies"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" /></svg>
          </button>
        </>
      )}
      {/* Right fade + chevron */}
      {canScrollRight && (
        <>
          <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-white to-transparent z-10 pointer-events-none rounded-r" />
          <button
            onClick={() => scroll(1)}
            className="absolute right-1 top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded bg-[#e0e0e0]/80 flex items-center justify-center text-[#525252] hover:bg-[#c6c6c6] hover:text-[#161616] transition-all hover:translate-x-0.5 cursor-pointer"
            title="Scroll to see more policies"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" /></svg>
          </button>
        </>
      )}
      <div
        ref={scrollRef}
        className={`flex items-center overflow-x-auto gap-0 scrollbar-hide ${tall ? "min-h-[120px] pt-3 pb-2" : "pt-3 pb-2"}`}
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {children}
      </div>
    </div>
  );
}

/* ── Vertical spacer between sections ── */
function VerticalArrow() {
  return <div className="h-2" />;
}

/* ── Policy Picker Modal ── */
function PolicyPicker({
  laneId,
  onSelect,
  onClose,
  position,
}: {
  laneId: LaneId;
  onSelect: (template: typeof POLICY_TEMPLATES["inbound"][0]) => void;
  onClose: () => void;
  position: { x: number; y: number } | null;
}) {
  const templates = POLICY_TEMPLATES[laneId] ?? [];
  const [filter, setFilter] = useState("");
  const filtered = templates.filter(
    (t) =>
      t.name.toLowerCase().includes(filter.toLowerCase()) ||
      t.category.toLowerCase().includes(filter.toLowerCase()) ||
      t.description.toLowerCase().includes(filter.toLowerCase())
  );

  // Group by category
  const grouped = filtered.reduce<Record<string, typeof templates>>((acc, t) => {
    (acc[t.category] ??= []).push(t);
    return acc;
  }, {});

  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 bg-black/20 z-50 flex items-center justify-center">
      <div
        ref={ref}
        className="bg-white rounded-lg shadow-lg border border-[#c6c6c6] w-[520px] max-h-[480px] flex flex-col overflow-hidden"
        style={position ? { position: "absolute", left: position.x, top: position.y } : undefined}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-800">Add Policy</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {laneId === "inbound" ? "Request Processing" : laneId === "backend" ? "Backend" : laneId === "outbound" ? "Response Processing" : "Error Handling"}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">×</button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-gray-50">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search policies…"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30"
            autoFocus
          />
        </div>

        {/* Policy list */}
        <div className="overflow-y-auto flex-1 px-5 py-3">
          {Object.entries(grouped).map(([cat, items]) => (
            <div key={cat} className="mb-4">
              <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">{cat}</h4>
              <div className="space-y-1.5">
                {items.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => onSelect(t)}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#0f62fe]/8 transition-colors group"
                  >
                    <span className="text-lg">{t.icon}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-gray-700 group-hover:text-[#0f62fe]">{t.name}</p>
                      <p className="text-[10px] text-gray-400 truncate">{t.description}</p>
                    </div>
                    <svg className="w-4 h-4 text-gray-300 group-hover:text-[#0f62fe] shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-8">No matching policies</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Rate Limit Property Panel ── */
function RateLimitPanel({
  node,
  onChange,
  onClose,
}: {
  node: PolicyNode;
  onChange: (updated: PolicyNode) => void;
  onClose: () => void;
}) {
  const updateConfig = (key: string, value: string) =>
    onChange({ ...node, config: { ...node.config, [key]: value } });

  const requiredFields: { key: string; label: string; hint: string }[] = [
    { key: "calls", label: "Max calls", hint: "Maximum total number of calls allowed" },
    { key: "renewal-period", label: "Renewal period (seconds)", hint: "Sliding window duration (max 300s)" },
  ];

  const optionalFields: { key: string; label: string; hint: string }[] = [
    { key: "retry-after-header-name", label: "Retry-After header name", hint: "Custom header name (default: Retry-After)" },
    { key: "retry-after-variable-name", label: "Retry-After variable name", hint: "Variable to store retry interval" },
    { key: "remaining-calls-header-name", label: "Remaining calls header", hint: "Response header for remaining calls" },
    { key: "remaining-calls-variable-name", label: "Remaining calls variable", hint: "Variable for remaining calls count" },
    { key: "total-calls-header-name", label: "Total calls header", hint: "Response header for total calls value" },
  ];

  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <div className="bg-white border-l border-gray-200 w-96 shrink-0 flex flex-col overflow-hidden shadow-lg">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
        <div className="flex items-center gap-2">
          <span className="text-lg">{node.icon}</span>
          <div>
            <h3 className="text-xs font-bold text-gray-800">Rate Limit by Subscription</h3>
            <p className="text-[10px] text-gray-400">{node.category}</p>
          </div>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">×</button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        <p className="text-xs text-gray-500">
          Prevents API usage spikes by limiting the call rate to a specified number per time period. When exceeded, callers receive <code className="bg-gray-100 px-1 rounded text-[10px]">429 Too Many Requests</code>.
        </p>

        <a
          href="https://learn.microsoft.com/en-us/azure/api-management/rate-limit-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-blue-600 hover:underline"
        >
          Learn more about &quot;rate-limit&quot; policy.
        </a>

        {/* Required fields */}
        <div className="space-y-3">
          <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Required</h4>
          {requiredFields.map((f) => (
            <div key={f.key}>
              <label className="block text-[10px] font-semibold text-gray-600 mb-0.5">{f.label}</label>
              <p className="text-[9px] text-gray-400 mb-1">{f.hint}</p>
              <input
                type="number"
                min="1"
                max={f.key === "renewal-period" ? "300" : undefined}
                value={node.config[f.key] ?? ""}
                onChange={(e) => updateConfig(f.key, e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30 font-mono"
              />
            </div>
          ))}
        </div>

        {/* Optional/Advanced fields */}
        <div>
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 font-medium"
          >
            <svg className={`w-3 h-3 transition-transform ${showAdvanced ? "rotate-90" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
            Advanced options
          </button>
          {showAdvanced && (
            <div className="mt-3 space-y-3 pl-2 border-l-2 border-gray-100">
              {optionalFields.map((f) => (
                <div key={f.key}>
                  <label className="block text-[10px] font-semibold text-gray-600 mb-0.5">{f.label}</label>
                  <p className="text-[9px] text-gray-400 mb-1">{f.hint}</p>
                  <input
                    type="text"
                    value={node.config[f.key] ?? ""}
                    onChange={(e) => updateConfig(f.key, e.target.value)}
                    placeholder="(optional)"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30 font-mono"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── IP Filter Property Panel ── */
function IpFilterPanel({
  node,
  onChange,
  onClose,
}: {
  node: PolicyNode;
  onChange: (updated: PolicyNode) => void;
  onClose: () => void;
}) {
  const isAllow = node.config.action !== "deny";
  const ranges = node.ipRanges ?? [];

  const setAction = (action: string) =>
    onChange({ ...node, config: { ...node.config, action } });

  const addRange = () =>
    onChange({ ...node, ipRanges: [...ranges, { from: "", to: "" }] });

  const updateRange = (idx: number, field: "from" | "to", value: string) => {
    const updated = ranges.map((r, i) => (i === idx ? { ...r, [field]: value } : r));
    onChange({ ...node, ipRanges: updated });
  };

  const deleteRange = (idx: number) =>
    onChange({ ...node, ipRanges: ranges.filter((_, i) => i !== idx) });

  return (
    <div className="bg-white border-l border-gray-200 w-96 shrink-0 flex flex-col overflow-hidden shadow-lg">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
        <div className="flex items-center gap-2">
          <span className="text-lg">{node.icon}</span>
          <div>
            <h3 className="text-xs font-bold text-gray-800">Filter IP Addresses</h3>
            <p className="text-[10px] text-gray-400">{node.category}</p>
          </div>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">×</button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        <p className="text-xs text-gray-500">Set filtering of incoming requests based on allowed or blocked IP addresses.</p>

        <a
          href="https://learn.microsoft.com/azure/api-management/ip-filter-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-blue-600 hover:underline"
        >
          Learn more about &quot;ip-filter&quot; policy.
        </a>

        {/* Allow / Deny toggle */}
        <div className="flex rounded-lg overflow-hidden border border-gray-200 w-fit">
          <button
            onClick={() => setAction("allow")}
            className={`px-4 py-2 text-xs font-semibold transition-colors ${
              isAllow
                ? "bg-[#0f62fe] text-white"
                : "bg-white text-gray-500 hover:bg-gray-50"
            }`}
          >
            Allowed IPs
          </button>
          <button
            onClick={() => setAction("deny")}
            className={`px-4 py-2 text-xs font-semibold transition-colors border-l border-gray-200 ${
              !isAllow
                ? "bg-[#0f62fe] text-white"
                : "bg-white text-gray-500 hover:bg-gray-50"
            }`}
          >
            Blocked IPs
          </button>
        </div>

        {/* IP ranges table */}
        <div>
          <p className="text-[10px] text-gray-400 mb-3">
            Enter a single IP address, or a range (from–to). Leave &quot;To&quot; empty for a single address.
          </p>

          {/* Table header */}
          <div className="grid grid-cols-[1fr_1fr_36px] gap-2 mb-2">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">IP Address / From</span>
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">To (optional)</span>
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider text-center">Delete</span>
          </div>

          {/* Rows */}
          {ranges.map((range, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_36px] gap-2 mb-2 items-center">
              <input
                type="text"
                value={range.from}
                onChange={(e) => updateRange(idx, "from", e.target.value)}
                placeholder="e.g. 13.66.201.169"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30 font-mono"
              />
              <input
                type="text"
                value={range.to}
                onChange={(e) => updateRange(idx, "to", e.target.value)}
                placeholder="e.g. 13.66.140.143"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30 font-mono"
              />
              <button
                onClick={() => deleteRange(idx)}
                className="w-8 h-8 flex items-center justify-center text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                title="Delete"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                </svg>
              </button>
            </div>
          ))}

          {ranges.length === 0 && (
            <p className="text-xs text-gray-400 italic py-2">No IP ranges configured. Click below to add one.</p>
          )}

          {/* Add button */}
          <button
            onClick={addRange}
            className="flex items-center gap-1.5 text-xs text-[#0f62fe] hover:text-[#0353e9] font-medium mt-2 group"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add IP filter
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Property Editor Panel ── */
function PropertyPanel({
  node,
  onChange,
  onClose,
}: {
  node: PolicyNode;
  onChange: (updated: PolicyNode) => void;
  onClose: () => void;
}) {
  // Delegate to specialized panel for ip-filter
  if (node.name === "ip-filter") {
    return <IpFilterPanel node={node} onChange={onChange} onClose={onClose} />;
  }
  if (node.name === "rate-limit") {
    return <RateLimitPanel node={node} onChange={onChange} onClose={onClose} />;
  }

  return (
    <div className="bg-white border-l border-gray-200 w-80 shrink-0 flex flex-col overflow-hidden shadow-lg">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
        <div className="flex items-center gap-2">
          <span className="text-lg">{node.icon}</span>
          <div>
            <h3 className="text-xs font-bold text-gray-800">{node.name}</h3>
            <p className="text-[10px] text-gray-400">{node.category}</p>
          </div>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">×</button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        <p className="text-xs text-gray-500">{node.description}</p>
        <hr className="border-gray-100" />

        {/* Validation banner */}
        {(() => {
          const missing = getMissingRequiredFields(node);
          if (missing.length === 0) return null;
          return (
            <div className="flex items-start gap-2 bg-[#fff1f1] border border-[#da1e28]/30 rounded-lg px-3 py-2">
              <span className="text-sm leading-none mt-0.5">⚠️</span>
              <p className="text-[11px] text-[#da1e28]">Required: <strong>{missing.join("</strong>, <strong>")}</strong></p>
            </div>
          );
        })()}

        {Object.entries(node.config).map(([key, val]) => {
          const requiredFields = REQUIRED_FIELDS[node.name] ?? [];
          const isStandardRequired = requiredFields.includes(key);
          // "one-of" pair validation: set-backend-service (backend-id / base-url), authentication-certificate (thumbprint / certificate-id)
          const oneOfPairs: Record<string, [string, string]> = {
            "set-backend-service": ["backend-id", "base-url"],
            "authentication-certificate": ["thumbprint", "certificate-id"],
          };
          const pair = oneOfPairs[node.name];
          const isOneOfRequired = pair ? (key === pair[0] || key === pair[1]) : false;
          const isRequired = isStandardRequired || isOneOfRequired;
          const fieldEmpty = isStandardRequired && !val.trim();
          const peerKey = pair ? (key === pair[0] ? pair[1] : pair[0]) : "";
          const bothEmpty = isOneOfRequired && !val.trim() && !node.config[peerKey]?.trim();
          const showError = fieldEmpty || bothEmpty;
          return (
          <div key={key}>
            <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
              {key}{isRequired && <span className="text-[#da1e28] ml-0.5">*</span>}
            </label>
            {val.length > 40 ? (
              <textarea
                value={val}
                onChange={(e) => onChange({ ...node, config: { ...node.config, [key]: e.target.value } })}
                rows={3}
                className={`w-full border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30 font-mono
                  ${showError ? "border-[#da1e28]/50 bg-[#fff1f1]/40" : "border-gray-200"}`}
              />
            ) : (
              <input
                type="text"
                value={val}
                onChange={(e) => onChange({ ...node, config: { ...node.config, [key]: e.target.value } })}
                className={`w-full border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0f62fe]/30 font-mono
                  ${showError ? "border-[#da1e28]/50 bg-[#fff1f1]/40" : "border-gray-200"}`}
              />
            )}
          </div>
          );
        })}

        {Object.keys(node.config).length === 0 && (
          <p className="text-xs text-gray-400 italic">No configurable properties</p>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   XML Generator
   ══════════════════════════════════════════════════════════ */
function generatePolicyXml(lanes: PolicyLane[]): string {
  const indent = (n: number) => "    ".repeat(n);

  const renderNode = (node: PolicyNode, depth: number): string => {
    // Special handling for ip-filter with address ranges
    if (node.name === "ip-filter" && node.ipRanges && node.ipRanges.length > 0) {
      const action = node.config.action || "allow";
      const lines: string[] = [];
      lines.push(`${indent(depth)}<ip-filter action="${action}">`);
      for (const range of node.ipRanges) {
        if (range.from && range.to) {
          lines.push(`${indent(depth + 1)}<address-range from="${range.from}" to="${range.to}" />`);
        } else if (range.from) {
          lines.push(`${indent(depth + 1)}<address>${range.from}</address>`);
        }
      }
      lines.push(`${indent(depth)}</ip-filter>`);
      return lines.join("\n");
    }

    // Special handling for rate-limit
    if (node.name === "rate-limit") {
      const attrs = Object.entries(node.config)
        .filter(([, v]) => v !== "")
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ");
      const apis = node.rateLimitApis ?? [];
      if (apis.length === 0) {
        return `${indent(depth)}<rate-limit ${attrs} />`;
      }
      const lines: string[] = [];
      lines.push(`${indent(depth)}<rate-limit ${attrs}>`);
      for (const api of apis) {
        if (api.operations.length === 0) {
          lines.push(`${indent(depth + 1)}<api name="${api.name}" calls="${api.calls}" renewal-period="${api.renewalPeriod}" />`);
        } else {
          lines.push(`${indent(depth + 1)}<api name="${api.name}" calls="${api.calls}" renewal-period="${api.renewalPeriod}">`);
          for (const op of api.operations) {
            lines.push(`${indent(depth + 2)}<operation name="${op.name}" calls="${op.calls}" renewal-period="${op.renewalPeriod}" />`);
          }
          lines.push(`${indent(depth + 1)}</api>`);
        }
      }
      lines.push(`${indent(depth)}</rate-limit>`);
      return lines.join("\n");
    }

    // Special handling for retry — wraps <forward-request /> as child
    if (node.name === "retry") {
      const attrs = Object.entries(node.config)
        .filter(([, v]) => v !== "")
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ");
      const lines: string[] = [];
      lines.push(`${indent(depth)}<retry ${attrs}>`);
      lines.push(`${indent(depth + 1)}<forward-request buffer-request-body="true" />`);
      lines.push(`${indent(depth)}</retry>`);
      return lines.join("\n");
    }

    const attrs = Object.entries(node.config)
      .filter(([, v]) => v !== "")
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
    return `${indent(depth)}<${node.name}${attrs ? " " + attrs : ""} />`;
  };

  const sections = lanes.map((lane) => {
    const tag = lane.id;
    if (lane.nodes.length === 0) {
      return `${indent(1)}<${tag}>\n${indent(2)}<base />\n${indent(1)}</${tag}>`;
    }
    const body = lane.nodes.map((n) => renderNode(n, 2)).join("\n");
    return `${indent(1)}<${tag}>\n${indent(2)}<base />\n${body}\n${indent(1)}</${tag}>`;
  });

  return `<policies>\n${sections.join("\n")}\n</policies>`;
}

/* ── Factory: create a fresh set of 4 lanes ── */
function createDefaultLanes(): PolicyLane[] {
  return [
    {
      id: "inbound",
      label: "INBOUND",
      description: "Policies applied before the request is sent to the backend",
      headerColor: "bg-[#f4f4f4]",
      headerTextColor: "text-[#161616]",
      bgColor: "bg-white",
      borderColor: "border-[#e0e0e0]",
      accentColor: "bg-[#0f62fe]",
      nodes: [],
      note: "Can short-circuit response",
    },
    {
      id: "backend",
      label: "BACKEND",
      description: "Backend policies control backend communication",
      headerColor: "bg-[#f4f4f4]",
      headerTextColor: "text-[#161616]",
      bgColor: "bg-white",
      borderColor: "border-[#e0e0e0]",
      accentColor: "bg-[#8a3800]",
      nodes: [
        { id: "forward-request-locked", name: "forward-request", description: "Forward request to backend", category: "Routing", icon: "➡️", config: { timeout: "30", "follow-redirects": "true" } },
      ],
    },
    {
      id: "outbound",
      label: "OUTBOUND",
      description: "Policies applied after the backend response",
      headerColor: "bg-[#f4f4f4]",
      headerTextColor: "text-[#161616]",
      bgColor: "bg-white",
      borderColor: "border-[#e0e0e0]",
      accentColor: "bg-[#009d9a]",
      nodes: [],
    },
    {
      id: "on-error",
      label: "ON-ERROR",
      description: "Policies applied when an error occurs",
      headerColor: "bg-[#f4f4f4]",
      headerTextColor: "text-[#161616]",
      bgColor: "bg-white",
      borderColor: "border-[#e0e0e0]",
      accentColor: "bg-[#da1e28]",
      nodes: [],
    },
  ];
}

/* ── Scope-level badge colors ── */
function scopeLevelBadge(level: string) {
  switch (level) {
    case "product": return { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200", label: "Product" };
    case "all-apis": return { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200", label: "All APIs" };
    case "api": return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", label: "API" };
    case "operation": return { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", label: "Operation" };
    default: return { bg: "bg-gray-50", text: "text-gray-700", border: "border-gray-200", label: level };
  }
}

/* ── Softened frame styling by scope level ── */
const FRAME_STYLES: Record<string, { bg: string; border: string; labelBg: string; labelText: string }> = {
  "all-apis": { bg: "bg-gray-50/60", border: "border-gray-200/70", labelBg: "bg-gray-100", labelText: "text-gray-500" },
  "api": { bg: "bg-slate-50/50", border: "border-slate-200/70", labelBg: "bg-slate-100", labelText: "text-slate-600" },
  "operation": { bg: "bg-white", border: "border-blue-200/60", labelBg: "bg-blue-50", labelText: "text-blue-700" },
  "product": { bg: "bg-white", border: "border-purple-200/60", labelBg: "bg-purple-50", labelText: "text-purple-700" },
};

/* ── Nested scope frame rectangle (softened) ── */
function ScopeFrameWrapper({
  frames,
  depth,
  children,
}: {
  frames: ScopeFrame[];
  depth: number;
  children: ReactNode;
}) {
  if (depth >= frames.length) return <>{children}</>;

  const frame = frames[depth];
  const style = FRAME_STYLES[frame.level] ?? FRAME_STYLES["all-apis"];
  const isLast = depth === frames.length - 1;

  return (
    <div className={`relative rounded-lg ${style.bg} ${isLast ? "" : `border ${style.border}`}`}>
      {/* Subtle label tag */}
      <div className={`absolute -top-2.5 left-4 px-2 py-0.5 text-[10px] font-medium rounded ${style.labelBg} ${style.labelText} z-10`}>
        Policies from: {frame.label}
      </div>

      <div className={`${isLast ? "pt-4" : "pt-5 px-3 pb-3"}`}>
        <ScopeFrameWrapper frames={frames} depth={depth + 1}>
          {children}
        </ScopeFrameWrapper>
      </div>
    </div>
  );
}

/* ── Inherited policy chip (faded, locked) ── */
function InheritedPolicyChip({
  node,
  source,
}: {
  node: PolicyNode;
  source: string;
}) {
  const tag = getCategoryTagStyle(node.category);
  return (
    <div
      className="opacity-50 cursor-default"
      title={`Inherited policy (read-only). Edit at ${source} scope.`}
    >
      <div className={`border ${tag.border} border-opacity-30 bg-gray-50 rounded px-2 py-1 flex items-center gap-1.5`}>
        <svg className="w-3 h-3 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
        </svg>
        <span className="text-xs leading-none">{node.icon}</span>
        <span className={`text-[11px] font-medium ${tag.text} opacity-70 whitespace-nowrap`}>{node.name}</span>
      </div>
    </div>
  );
}

/* ── Inherited scope section (read-only, collapsible) ── */
function InheritedScopeSection({
  scopeLabel,
  scopeLevel,
  lanes,
}: {
  scopeLabel: string;
  scopeLevel: PolicyScopeLevel;
  lanes: PolicyLane[];
}) {
  const [expanded, setExpanded] = useState(false);
  const totalPolicies = lanes.reduce((s, l) => s + l.nodes.filter(n => n.id !== "forward-request-locked").length, 0);

  if (totalPolicies === 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 bg-gray-50/50 rounded-lg border border-gray-100">
        <span className="text-[10px]">🔒</span>
        <span className="text-[11px] text-gray-400">Inherited from <strong className="font-medium text-gray-500">{scopeLabel}</strong></span>
        <span className="text-[9px] text-gray-300 bg-gray-100 rounded px-1.5 py-0.5">read‑only at this scope</span>
        <span className="text-[10px] text-gray-300 ml-auto">No policies defined</span>
      </div>
    );
  }

  const badge = scopeLevelBadge(scopeLevel);

  return (
    <div className="rounded-lg border border-gray-100 bg-gray-50/50 overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-4 py-2.5 text-left hover:bg-gray-50 transition-colors"
      >
        <span className="text-[10px]">🔒</span>
        <span className="text-[11px] text-gray-500">
          Inherited from <strong className="font-medium text-gray-600">{scopeLabel}</strong>
        </span>
        <span className="text-[9px] text-gray-300 bg-gray-100 rounded px-1.5 py-0.5">read‑only at this scope</span>
        <span className={`text-[10px] font-medium ml-auto px-2 py-0.5 rounded-full border transition-colors ${
          expanded
            ? "bg-gray-200 text-gray-600 border-gray-300"
            : "bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200 hover:text-gray-700"
        }`} title="View inherited policies">
          {totalPolicies} {totalPolicies === 1 ? "policy" : "policies"}
        </span>
        <svg
          className={`w-3 h-3 text-gray-400 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
          fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {expanded && (
        <div className="px-4 pb-3 space-y-2">
          {/* Execution order hint */}
          <p className="text-[10px] text-gray-400 italic">
            Executed before policies defined at this scope
          </p>

          {lanes.map((lane) => {
            const nodes = lane.nodes.filter(n => n.id !== "forward-request-locked");
            if (nodes.length === 0) return null;
            return (
              <div key={lane.id} className="flex items-center gap-2 flex-wrap">
                <span className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider w-16 shrink-0">{lane.label}</span>
                {nodes.map((node) => (
                  <InheritedPolicyChip key={node.id} node={node} source={scopeLabel} />
                ))}
              </div>
            );
          })}

          {/* Read-only microcopy */}
          <p className="text-[9px] text-gray-300 pt-1 border-t border-gray-100">
            Applied at runtime · Cannot be edited here
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Product Policies flyout panel ── */
function ProductPoliciesPanel({
  products,
  onClose,
}: {
  products: { product: Product; policies: ProductPolicies }[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const laneLabels = [
    { key: "inbound" as const, label: "INBOUND", color: "bg-gray-400" },
    { key: "outbound" as const, label: "OUTBOUND", color: "bg-gray-400" },
    { key: "backend" as const, label: "BACKEND", color: "bg-gray-400" },
    { key: "onError" as const, label: "ON-ERROR", color: "bg-gray-400" },
  ];

  return (
    <div className="fixed inset-0 bg-black/10 z-50 flex items-center justify-center">
      <div
        ref={ref}
        className="bg-white rounded-lg shadow-xl border border-gray-200 w-[420px] max-h-[520px] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-800">Product Policies <span className="font-normal text-gray-400">(Read-only · Applied at runtime by subscription)</span></h3>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">×</button>
        </div>

        {/* Product list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {products.map(({ product, policies }) => {
            const allEntries = [
              ...policies.inbound.map((p) => ({ ...p, lane: "inbound" })),
              ...policies.outbound.map((p) => ({ ...p, lane: "outbound" })),
              ...policies.backend.map((p) => ({ ...p, lane: "backend" })),
              ...policies.onError.map((p) => ({ ...p, lane: "onError" })),
            ];

            return (
              <div key={product.id}>
                <h4 className="text-sm font-bold text-gray-800 mb-2">{product.name}</h4>

                {laneLabels.map(({ key, label, color }) => {
                  const entries = key === "onError" ? policies.onError : policies[key];
                  if (entries.length === 0) return null;
                  return (
                    <div key={key} className="mb-2">
                      <div className="flex items-center gap-1.5 mb-1">
                        <div className={`w-2 h-2 rounded-sm ${color}`} />
                        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{label}</span>
                      </div>
                      <div className="space-y-1 pl-3.5">
                        {entries.map((entry, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <span className="text-emerald-500 text-xs">✓</span>
                            <span className="text-xs text-gray-700">{entry.name}</span>
                            {entry.detail && (
                              <span className="text-[10px] text-gray-400">({entry.detail})</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {allEntries.length === 0 && (
                  <p className="text-[10px] text-gray-300 italic pl-3.5">No policies defined</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-100">
          <p className="text-[10px] text-gray-400 italic">
            Product policies apply at runtime based on the subscription used.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── Product policies row in inherited area ── */
function ProductPoliciesRow({
  scopeKey,
  scopeLevel,
}: {
  scopeKey: string;
  scopeLevel: PolicyScopeLevel;
}) {
  const [showPanel, setShowPanel] = useState(false);

  // Determine the API id from the scope
  let apiId: string | null = null;
  if (scopeLevel === "api") {
    apiId = scopeKey.replace("api:", "");
  } else if (scopeLevel === "operation") {
    const parts = scopeKey.split(":");
    apiId = parts[1];
  } else if (scopeLevel === "all-apis") {
    apiId = null; // all-apis: show all products
  }

  // Get products relevant to this scope
  const products = apiId
    ? getProductsForApi(apiId)
    : MOCK_APIS.flatMap((api) => getProductsForApi(api.id))
        .filter((v, i, a) => a.findIndex((x) => x.product.id === v.product.id) === i);

  if (products.length === 0) return null;

  const totalProductPolicies = products.reduce((s, { policies }) =>
    s + policies.inbound.length + policies.outbound.length + policies.backend.length + policies.onError.length, 0);

  return (
    <>
      <div className="rounded-lg border border-gray-100 bg-gray-50/50 overflow-hidden">
        <button
          onClick={() => setShowPanel(true)}
          className="w-full flex items-center gap-2 px-4 py-2.5 text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-[10px]">🔒</span>
          <span className="text-[11px] text-gray-500">
            <strong className="font-medium text-gray-600">Products</strong> ({products.length})
          </span>
          <span className="text-[9px] text-gray-300 bg-gray-100 rounded px-1.5 py-0.5">read‑only at this scope</span>
          <span className={`text-[10px] font-medium ml-auto px-2 py-0.5 rounded-full border transition-colors
            bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200 hover:text-gray-700
          `} title="View product policies">
            {totalProductPolicies} {totalProductPolicies === 1 ? "policy" : "policies"}
          </span>
          <svg
            className="w-3 h-3 text-gray-400"
            fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
          </svg>
        </button>

        {/* Product names preview */}
        <div className="px-4 pb-2 flex items-center gap-1.5 flex-wrap">
          {products.map(({ product }, i) => (
            <span key={product.id} className="text-[10px] text-gray-500">
              {i > 0 && <span className="text-gray-300 mr-1.5">·</span>}{product.name}
            </span>
          ))}
        </div>
      </div>

      {showPanel && (
        <ProductPoliciesPanel products={products} onClose={() => setShowPanel(false)} />
      )}
    </>
  );
}

/* ══════════════════════════════════════════════════════════
   Effective Policy XML Generator (merged from all scopes)
   ══════════════════════════════════════════════════════════ */
interface EffectivePolicyEntry {
  node: PolicyNode;
  sourceLabel: string;
  sourceLevel: PolicyScopeLevel;
}

function buildEffectivePolicyEntries(
  currentLanes: PolicyLane[],
  currentLabel: string,
  currentLevel: PolicyScopeLevel,
  parentLanesList: PolicyLane[][],
  parentScopes: { key: string; label: string; level: PolicyScopeLevel }[],
): Record<LaneId, EffectivePolicyEntry[]> {
  const laneIds: LaneId[] = ["inbound", "backend", "outbound", "on-error"];
  const result: Record<LaneId, EffectivePolicyEntry[]> = {
    inbound: [], backend: [], outbound: [], "on-error": [],
  };

  for (const laneId of laneIds) {
    // Gather nodes from parent scopes (in order)
    for (let i = 0; i < parentLanesList.length; i++) {
      const parentLane = parentLanesList[i].find((l) => l.id === laneId);
      if (parentLane) {
        for (const node of parentLane.nodes) {
          if (node.id !== "forward-request-locked") {
            result[laneId].push({ node, sourceLabel: parentScopes[i].label, sourceLevel: parentScopes[i].level });
          }
        }
      }
    }
    // Gather nodes from current scope
    const currentLane = currentLanes.find((l) => l.id === laneId);
    if (currentLane) {
      for (const node of currentLane.nodes) {
        if (node.id !== "forward-request-locked") {
          result[laneId].push({ node, sourceLabel: currentLabel, sourceLevel: currentLevel });
        }
      }
    }
  }
  return result;
}

function generateEffectivePolicyXml(
  currentLanes: PolicyLane[],
  currentLabel: string,
  currentLevel: PolicyScopeLevel,
  parentLanesList: PolicyLane[][],
  parentScopes: { key: string; label: string; level: PolicyScopeLevel }[],
): string {
  const indent = (n: number) => "    ".repeat(n);

  const renderNode = (node: PolicyNode, depth: number): string => {
    const attrs = Object.entries(node.config)
      .filter(([, v]) => v !== "")
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
    return `${indent(depth)}<${node.name}${attrs ? " " + attrs : ""} />`;
  };

  const entries = buildEffectivePolicyEntries(currentLanes, currentLabel, currentLevel, parentLanesList, parentScopes);
  const laneIds: LaneId[] = ["inbound", "backend", "outbound", "on-error"];

  const sections = laneIds.map((laneId) => {
    const tag = laneId;
    const laneEntries = entries[laneId];

    if (laneEntries.length === 0) {
      return `${indent(1)}<${tag}>\n${indent(2)}<!-- no policies -->\n${indent(1)}</${tag}>`;
    }

    const body = laneEntries.map(({ node, sourceLabel }) =>
      `${indent(2)}${renderNode(node, 0).trim()}  <!-- from: ${sourceLabel} -->`
    ).join("\n");
    return `${indent(1)}<${tag}>\n${body}\n${indent(1)}</${tag}>`;
  });

  return `<!-- Effective policy (merged from all scopes) -->\n<policies>\n${sections.join("\n")}\n</policies>`;
}

/* ── Effective Policy visual diff panel ── */
function EffectivePolicyPanel({
  currentLanes,
  currentLabel,
  currentLevel,
  parentLanesList,
  parentScopes,
  onCopy,
  xmlCopied,
}: {
  currentLanes: PolicyLane[];
  currentLabel: string;
  currentLevel: PolicyScopeLevel;
  parentLanesList: PolicyLane[][];
  parentScopes: { key: string; label: string; level: PolicyScopeLevel }[];
  onCopy: () => void;
  xmlCopied: boolean;
}) {
  const [viewMode, setViewMode] = useState<"visual" | "xml">("visual");
  const entries = buildEffectivePolicyEntries(currentLanes, currentLabel, currentLevel, parentLanesList, parentScopes);
  const laneIds: LaneId[] = ["inbound", "backend", "outbound", "on-error"];

  // Gather all unique sources in order
  const allSources: { label: string; level: PolicyScopeLevel }[] = [
    ...parentScopes.map((ps) => ({ label: ps.label, level: ps.level })),
    { label: currentLabel, level: currentLevel },
  ];

  return (
    <div className="bg-white w-[420px] shrink-0 flex flex-col overflow-hidden border-l border-gray-200 shadow-lg">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Effective Policy</h3>
          <p className="text-[10px] text-gray-400 mt-0.5">Merged from {allSources.length} scope{allSources.length > 1 ? "s" : ""}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded overflow-hidden border border-gray-200 text-[10px]">
            <button
              onClick={() => setViewMode("visual")}
              className={`px-2.5 py-1 font-medium transition-colors ${viewMode === "visual" ? "bg-[#0f62fe] text-white" : "bg-white text-gray-500 hover:bg-gray-50"}`}
            >Diff</button>
            <button
              onClick={() => setViewMode("xml")}
              className={`px-2.5 py-1 font-medium border-l border-gray-200 transition-colors ${viewMode === "xml" ? "bg-[#0f62fe] text-white" : "bg-white text-gray-500 hover:bg-gray-50"}`}
            >XML</button>
          </div>
          <button
            onClick={onCopy}
            className="text-[10px] text-gray-400 hover:text-gray-700 border border-gray-200 rounded px-2 py-1 hover:border-gray-400 transition-colors"
          >
            {xmlCopied ? "✓" : "Copy"}
          </button>
        </div>
      </div>

      {/* Scope legend */}
      <div className="px-5 py-3 border-b border-gray-50 space-y-1">
        {allSources.map((src, i) => {
          const badge = scopeLevelBadge(src.level);
          const isCurrentScope = i === allSources.length - 1;
          return (
            <div key={src.label} className="flex items-center gap-2">
              <span className="text-[10px]">{isCurrentScope ? "✏️" : "✅"}</span>
              <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded ${badge.bg} ${badge.text}`}>{badge.label}</span>
              <span className="text-[11px] text-gray-600">{src.label}</span>
              {isCurrentScope && <span className="text-[9px] text-[#0f62fe] font-medium">(this scope)</span>}
            </div>
          );
        })}
      </div>

      {viewMode === "visual" ? (
        <div className="flex-1 overflow-auto px-5 py-4 space-y-4">
          {laneIds.map((laneId) => {
            const laneEntries = entries[laneId];
            if (laneEntries.length === 0) return (
              <div key={laneId}>
                <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">{laneId}</h4>
                <p className="text-[10px] text-gray-300 italic">No policies</p>
              </div>
            );
            return (
              <div key={laneId}>
                <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">{laneId}</h4>
                <div className="space-y-1">
                  {laneEntries.map((entry, idx) => {
                    const srcBadge = scopeLevelBadge(entry.sourceLevel);
                    const isCurrent = entry.sourceLabel === currentLabel;
                    return (
                      <div
                        key={`${entry.node.id}-${idx}`}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded border ${
                          isCurrent
                            ? "bg-blue-50/60 border-blue-200/70"
                            : "bg-gray-50/60 border-gray-100"
                        }`}
                      >
                        <span className="text-xs">{entry.node.icon}</span>
                        <span className="text-[11px] font-medium text-gray-700 flex-1">{entry.node.name}</span>
                        <span className={`text-[8px] font-semibold px-1.5 py-0.5 rounded ${srcBadge.bg} ${srcBadge.text} whitespace-nowrap`}>
                          {entry.sourceLabel}
                        </span>
                        <span className="text-[9px]">{isCurrent ? "✏️" : "🔒"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <pre className="flex-1 overflow-auto p-5 text-xs font-mono leading-relaxed whitespace-pre bg-gray-900 text-green-300">
          {generateEffectivePolicyXml(currentLanes, currentLabel, currentLevel, parentLanesList, parentScopes)}
        </pre>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   Main Component
   ══════════════════════════════════════════════════════════ */
export default function PolicyEditor({
  scopeKey = "all-apis",
  scopeLevel = "all-apis",
  scopeLabel = "All APIs",
  scopeBreadcrumb = "All APIs",
  allScopeLanesRef,
}: {
  scopeKey?: string;
  scopeLevel?: string;
  scopeLabel?: string;
  scopeBreadcrumb?: string;
  allScopeLanesRef?: React.MutableRefObject<Record<string, PolicyLane[]>>;
}) {

  /* Per-scope policy storage — use shared ref if provided */
  const localRef = useRef<Record<string, PolicyLane[]>>({});
  const allScopeLanes = allScopeLanesRef ?? localRef;

  // Get or create lanes for the current scope
  if (!allScopeLanes.current[scopeKey]) {
    allScopeLanes.current[scopeKey] = createDefaultLanes();
  }

  const [lanes, setLanesRaw] = useState<PolicyLane[]>(allScopeLanes.current[scopeKey]);

  // Wrap setLanes to persist changes back to the ref
  const setLanes: typeof setLanesRaw = useCallback((action) => {
    setLanesRaw((prev) => {
      const next = typeof action === "function" ? action(prev) : action;
      allScopeLanes.current[scopeKey] = next;
      return next;
    });
  }, [scopeKey]);

  // Switch lanes when scope changes
  useEffect(() => {
    if (!allScopeLanes.current[scopeKey]) {
      allScopeLanes.current[scopeKey] = createDefaultLanes();
    }
    setLanesRaw(allScopeLanes.current[scopeKey]);
    setSelectedNodeId(null);
  }, [scopeKey]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [pickerState, setPickerState] = useState<{ laneId: LaneId; insertIndex: number } | null>(null);
  const [showXml, setShowXml] = useState(false);
  const [xmlCopied, setXmlCopied] = useState(false);
  const [dragState, setDragState] = useState<{ laneId: string; nodeIndex: number } | null>(null);
  const [showEffective, setShowEffective] = useState(false);
  const [showRuntimeDetails, setShowRuntimeDetails] = useState(false);
  const [expandedLanes, setExpandedLanes] = useState<Record<LaneId, boolean>>({
    inbound: true,
    backend: false,
    outbound: false,
    "on-error": false,
  });

  /* ── Compute parent scopes for inherited policy display ── */
  const parentScopes = getParentScopeKeys(scopeKey, scopeLevel as PolicyScopeLevel);
  const parentLanesList = parentScopes.map((ps) => allScopeLanes.current[ps.key] ?? createDefaultLanes());

  /* ── Runtime summary (inherited + product policies) ── */
  const inheritedPolicyCount = parentLanesList.reduce(
    (sum, pLanes) => sum + pLanes.reduce((s, l) => s + l.nodes.filter(n => n.id !== "forward-request-locked").length, 0), 0
  );

  // Product policy info for summary
  let runtimeApiId: string | null = null;
  if (scopeLevel === "api") runtimeApiId = scopeKey.replace("api:", "");
  else if (scopeLevel === "operation") runtimeApiId = scopeKey.split(":")[1];
  const runtimeProducts = scopeLevel !== "product"
    ? (runtimeApiId
        ? getProductsForApi(runtimeApiId)
        : MOCK_APIS.flatMap((a) => getProductsForApi(a.id))
            .filter((v, i, arr) => arr.findIndex((x) => x.product.id === v.product.id) === i))
    : [];
  const runtimeProductPolicyCount = runtimeProducts.reduce(
    (s, { policies: p }) => s + p.inbound.length + p.outbound.length + p.backend.length + p.onError.length, 0
  );
  const runtimeProductNames = runtimeProducts.map(({ product }) => product.name);
  const hasRuntimePolicies = inheritedPolicyCount > 0 || runtimeProducts.length > 0;

  const toggleLane = (laneId: LaneId) =>
    setExpandedLanes((prev) => ({ ...prev, [laneId]: !prev[laneId] }));

  const selectedNode = lanes.flatMap((l) => l.nodes).find((n) => n.id === selectedNodeId) ?? null;

  /* ── Add policy ── */
  const openPicker = useCallback((laneId: LaneId, insertIndex: number) => {
    setPickerState({ laneId, insertIndex });
  }, []);

  const addPolicy = useCallback(
    (template: typeof POLICY_TEMPLATES["inbound"][0]) => {
      if (!pickerState) return;
      const newNode: PolicyNode = {
        id: genId(),
        name: template.name,
        description: template.description,
        category: template.category,
        icon: template.icon,
        config: { ...template.defaults },
        ...(template.name === "ip-filter" ? { ipRanges: [{ from: "", to: "" }] } : {}),
        ...(template.name === "rate-limit" ? { rateLimitApis: [] } : {}),
      };
      setLanes((prev) =>
        prev.map((lane) =>
          lane.id === pickerState.laneId
            ? { ...lane, nodes: [...lane.nodes.slice(0, pickerState.insertIndex), newNode, ...lane.nodes.slice(pickerState.insertIndex)] }
            : lane
        )
      );
      setSelectedNodeId(newNode.id);
      setExpandedLanes((prev) => ({ ...prev, [pickerState.laneId]: true }));
      setPickerState(null);
    },
    [pickerState]
  );

  /* ── Delete policy ── */
  const deletePolicy = useCallback((nodeId: string) => {
    if (nodeId === "forward-request-locked") return; // Cannot delete mandatory forward-request
    setLanes((prev) =>
      prev.map((lane) => ({ ...lane, nodes: lane.nodes.filter((n) => n.id !== nodeId) }))
    );
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  }, [selectedNodeId]);

  /* ── Update policy config ── */
  const updatePolicy = useCallback((updated: PolicyNode) => {
    setLanes((prev) =>
      prev.map((lane) => ({
        ...lane,
        nodes: lane.nodes.map((n) => (n.id === updated.id ? updated : n)),
      }))
    );
  }, []);

  /* ── Drag & Drop ── */
  const handleDragStart = (laneId: string, nodeIndex: number) => {
    setDragState({ laneId, nodeIndex });
  };

  const handleDrop = (targetLaneId: string, targetIndex: number) => {
    if (!dragState) return;
    const sourceLane = lanes.find((l) => l.id === dragState.laneId);
    if (!sourceLane) return;
    const node = sourceLane.nodes[dragState.nodeIndex];
    if (!node) return;

    setLanes((prev) => {
      // Remove from source
      const afterRemove = prev.map((lane) =>
        lane.id === dragState.laneId
          ? { ...lane, nodes: lane.nodes.filter((_, i) => i !== dragState.nodeIndex) }
          : lane
      );
      // Insert at target
      return afterRemove.map((lane) =>
        lane.id === targetLaneId
          ? { ...lane, nodes: [...lane.nodes.slice(0, targetIndex), node, ...lane.nodes.slice(targetIndex)] }
          : lane
      );
    });
    setDragState(null);
  };

  /* ── Copy XML ── */
  const copyXml = () => {
    const xml = showEffective
      ? generateEffectivePolicyXml(lanes, scopeLabel, scopeLevel as PolicyScopeLevel, parentLanesList, parentScopes)
      : generatePolicyXml(lanes);
    navigator.clipboard.writeText(xml);
    setXmlCopied(true);
    setTimeout(() => setXmlCopied(false), 2000);
  };

  const totalPolicies = lanes.reduce((s, l) => s + l.nodes.filter(n => n.id !== "forward-request-locked").length, 0);

  return (
    <div className="flex flex-col h-screen bg-[#fafafa]">
      {/* ─── Header ─── */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-gray-800 flex items-center gap-2">
                <svg className="w-4 h-4 text-[#0f62fe]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                </svg>
                Editing: {scopeLabel}
              </h1>
              {(() => {
                const badge = scopeLevelBadge(scopeLevel);
                return (
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${badge.bg} ${badge.text} ${badge.border}`}>
                    {badge.label}
                  </span>
                );
              })()}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">{scopeBreadcrumb}</p>
            {/* ── Inline runtime summary ── */}
            {hasRuntimePolicies && (
              <div className="flex items-center gap-1.5 mt-1">
                <span className="text-[10px] text-emerald-600">✓</span>
                <span className="text-[10px] text-gray-400">
                  Runtime:
                  {parentScopes.map((ps, i) => {
                    const cnt = (allScopeLanes.current[ps.key] ?? createDefaultLanes())
                      .reduce((s, l) => s + l.nodes.filter(n => n.id !== "forward-request-locked").length, 0);
                    return <span key={ps.key}>{i > 0 ? " · " : " "}<span className="text-gray-500">{ps.label}</span> ({cnt})</span>;
                  })}
                  {runtimeProducts.length > 0 && (
                    <>
                      {parentScopes.length > 0 && " · "}
                      <span className="text-gray-500">Products: {runtimeProductNames.join(", ")}</span>
                      {" "}({runtimeProductPolicyCount})
                    </>
                  )}
                </span>
                {runtimeProducts.length > 0 && (
                  <button
                    onClick={() => setShowRuntimeDetails(!showRuntimeDetails)}
                    className={`text-[10px] font-medium ml-1 px-2 py-0.5 rounded-full border transition-colors ${
                      showRuntimeDetails
                        ? "bg-[#0f62fe]/10 text-[#0f62fe] border-[#0f62fe]/30"
                        : "bg-gray-100 text-gray-500 border-gray-200 hover:bg-[#0f62fe]/10 hover:text-[#0f62fe] hover:border-[#0f62fe]/30"
                    }`}
                  >
                    Products ({runtimeProducts.length}) · {showRuntimeDetails ? "Hide" : "View"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">{totalPolicies} {totalPolicies === 1 ? "policy" : "policies"}</span>

          {/* Effective policy toggle */}
          {parentScopes.length > 0 && (
            <button
              onClick={() => { setShowEffective(!showEffective); if (!showEffective) setShowXml(true); }}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                showEffective
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-gray-500 border-gray-200 hover:border-emerald-400 hover:text-emerald-600"
              }`}
              title="Show the merged effective policy from all inherited scopes"
            >
              {showEffective ? "✓ Effective Policy" : "Effective Policy"}
            </button>
          )}

          <button
            onClick={() => {
              if (showEffective) { setShowEffective(false); setShowXml(false); }
              else { setShowXml(!showXml); }
            }}
            className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
              showXml || showEffective
                ? "bg-[#0f62fe] text-white border-[#0f62fe]"
                : "bg-white text-[#525252] border-[#c6c6c6] hover:border-[#0f62fe] hover:text-[#0f62fe]"
            }`}
          >
            {showXml || showEffective ? "Hide" : "View XML"}
          </button>
        </div>
      </div>

      {/* ─── Main content ─── */}
      <div className="flex flex-1 overflow-hidden">
        {/* ─── Canvas area ─── */}
        <div className="flex-1 overflow-auto p-6">

          {/* ─── Product policies (shown on "View details") ─── */}
          {runtimeProducts.length > 0 && showRuntimeDetails && (
            <div className="mb-4">
              <ProductPoliciesRow scopeKey={scopeKey} scopeLevel={scopeLevel as PolicyScopeLevel} />
            </div>
          )}

          {/* ─── Inherited scope sections (always visible) ─── */}
          {parentScopes.length > 0 && (
            <div className="space-y-3 mb-4">
              {parentScopes.map((ps) => (
                <InheritedScopeSection
                  key={ps.key}
                  scopeLabel={ps.label}
                  scopeLevel={ps.level}
                  lanes={allScopeLanes.current[ps.key] ?? createDefaultLanes()}
                />
              ))}
            </div>
          )}

          {/* ─── "Defined at this scope" separator ─── */}
          {parentScopes.length > 0 && (
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-4 rounded-full bg-[#0f62fe]" />
              <span className="text-[10px]">✏️</span>
              <span className="text-[11px] font-semibold text-[#0f62fe]">
                Defined at this scope ({scopeLevelBadge(scopeLevel).label}: {scopeLabel})
              </span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>
          )}

          {/* ─── Scope hierarchy frames ─── */}
          <div className={`${parentScopes.length > 0 ? "border-l-2 border-[#0f62fe]/20 pl-3 rounded-sm" : ""}`}>
          <ScopeFrameWrapper frames={buildScopeFrames(scopeKey, scopeLevel as PolicyScopeLevel)} depth={0}>
          {/* ─── Lanes ─── */}
          <div className="flex flex-col items-stretch bg-white rounded-lg">
            {lanes.map((lane, laneIdx) => (
              <div key={lane.id}>
                {/* Separator between lanes */}
                {laneIdx > 0 && (
                  <>
                    <VerticalArrow />
                    <div className="h-px bg-gray-200" />
                  </>
                )}

                {/* ─── BACKEND: thin system boundary divider ─── */}
                {lane.id === "backend" ? (
                  <div
                    className="border-y border-[#e0e0e0] bg-[#fafafa] px-5 py-1"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDrop(lane.id, lane.nodes.length)}
                  >
                    {(() => {
                      const userNodes = lane.nodes.filter(n => n.id !== "forward-request-locked");
                      const forwardRequestIdx = lane.nodes.findIndex(n => n.id === "forward-request-locked");
                      const insertBeforeForward = forwardRequestIdx >= 0 ? forwardRequestIdx : lane.nodes.length;
                      return (
                        <>
                          <div className="flex items-center gap-2">
                            <div className="w-0.5 h-2.5 rounded-full bg-[#8a3800] shrink-0" />
                            <span className="text-[10px] text-[#8d8d8d]">BACKEND</span>

                            {userNodes.length > 0 && (
                              <span className="text-[9px] text-[#a8a8a8]">
                                · routing, authentication, and retry policies apply
                              </span>
                            )}

                            <div className="flex-1" />

                            <button
                              onClick={() => openPicker(lane.id, insertBeforeForward)}
                              className="text-[10px] text-[#a8a8a8] hover:text-[#525252] transition-colors"
                              title="Add routing, retry, circuit-breaker, or authentication policy"
                            >
                              + policy
                            </button>
                            <button
                              onClick={() => toggleLane(lane.id)}
                              className="text-[#8d8d8d] hover:text-[#525252] transition-colors"
                            >
                              <svg
                                className={`w-3 h-3 transition-transform duration-200 ${expandedLanes[lane.id] ? "rotate-180" : ""}`}
                                fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                              </svg>
                            </button>
                          </div>

                          {/* Expanded: show user-added policies + locked forward-request */}
                          {expandedLanes[lane.id] && (
                            <div className="mt-2 pt-3 border-t border-[#e0e0e0]">
                              <ScrollableFlow>
                                {userNodes.map((node, idx) => (
                                  <div key={node.id} className="flex items-center">
                                    {idx > 0 && <SmallArrow />}
                                    <div draggable onDragStart={() => handleDragStart(lane.id, idx)}>
                                      <PolicyChip
                                        node={node}
                                        isSelected={selectedNodeId === node.id}
                                        onSelect={() => setSelectedNodeId(selectedNodeId === node.id ? null : node.id)}
                                        onDelete={() => deletePolicy(node.id)}
                                      />
                                    </div>
                                  </div>
                                ))}
                                {/* forward-request — always last, locked */}
                                {userNodes.length > 0 && <SmallArrow />}
                                <div className="inline-flex items-center border border-[#e0e0e0] bg-[#f4f4f4] rounded px-2.5 py-1.5 gap-1.5 opacity-70" title="forward-request · Always runs last · Cannot be removed">
                                  <span className="text-xs leading-none">➡️</span>
                                  <span className="text-xs font-medium text-[#525252] whitespace-nowrap">forward-request</span>
                                  <span className="text-[9px] text-[#a8a8a8]">🔒</span>
                                </div>
                              </ScrollableFlow>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                /* ─── STANDARD LANE (inbound / outbound / on-error) ─── */
                <div
                  className={`transition-colors duration-200 ${
                    expandedLanes[lane.id] ? "bg-[#fafcff]" : ""
                  }`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(lane.id, lane.nodes.length)}
                >
                  {/* Section header — accent bar + label */}
                  <button
                    onClick={() => toggleLane(lane.id)}
                    className="w-full text-left focus:outline-none flex border-b border-[#e0e0e0]"
                  >
                    <div className={`w-1 shrink-0 ${expandedLanes[lane.id] ? lane.accentColor : "bg-gray-300"}`} />
                    <div className="flex items-center gap-3 px-4 py-2.5 flex-1 min-w-0">
                      <h2 className={`text-xs tracking-widest uppercase text-[#161616] ${expandedLanes[lane.id] ? "font-bold" : "font-semibold"}`}>{lane.label}</h2>
                      <div className="flex-1" />
                      {lane.nodes.length > 0 && (
                        <span className="text-[10px] text-[#525252] bg-[#e0e0e0] px-2 py-0.5 rounded">
                          {lane.nodes.length}
                        </span>
                      )}
                      <svg
                        className={`w-3.5 h-3.5 text-[#525252] transition-transform duration-200 ${expandedLanes[lane.id] ? "rotate-180" : ""}`}
                        fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                      </svg>
                    </div>
                  </button>

                  {/* Collapsible content on white */}
                  {expandedLanes[lane.id] && (
                  <>
                  <div className="px-5 pt-2.5 pb-1 flex items-center gap-3">
                    <p className="text-xs text-[#525252]">
                      {lane.id === "inbound" && (<>Policies applied <strong>before</strong> the request is sent to the backend</>)}
                      {lane.id === "outbound" && (<>Policies applied <strong>after</strong> the backend response</>)}
                      {lane.id === "on-error" && (<>Policies applied <strong>when</strong> an error occurs</>)}
                    </p>
                    <span className="text-[9px] text-gray-400 bg-gray-50 border border-gray-200 rounded px-1.5 py-0.5 whitespace-nowrap" title="Execution order in the APIM request pipeline">
                      {lane.id === "inbound" && "⬇ Executed before backend"}
                      {lane.id === "outbound" && "⬆ Executed after backend"}
                      {lane.id === "on-error" && "⚠ Executed only on error"}
                    </span>
                  </div>

                  {/* Policy chips — horizontal flow on white */}
                  <div className={`px-5 pt-5 pb-4 ${lane.id === "inbound" ? "min-h-[120px]" : "min-h-[60px]"}`}>
                    <ScrollableFlow tall={lane.id === "inbound"}>
                      <Connector onAdd={() => openPicker(lane.id, 0)} />

                      {lane.nodes.map((node, idx) => (
                        <div key={node.id} className="flex items-center">
                          <SmallArrow />
                          <div
                            draggable
                            onDragStart={() => handleDragStart(lane.id, idx)}
                          >
                            <PolicyChip
                              node={node}
                              isSelected={selectedNodeId === node.id}
                              onSelect={() => setSelectedNodeId(selectedNodeId === node.id ? null : node.id)}
                              onDelete={() => deletePolicy(node.id)}
                            />
                          </div>
                          <SmallArrow />
                          <Connector onAdd={() => openPicker(lane.id, idx + 1)} />
                        </div>
                      ))}
                    </ScrollableFlow>
                  </div>

                  {/* Lane note */}
                  {lane.note && (
                    <div className="px-5 py-2 border-t border-[#e0e0e0]">
                      <p className="text-[10px] text-[#6f6f6f]">• {lane.note}</p>
                    </div>
                  )}
                  </>
                  )}
                </div>
                )}
              </div>
            ))}
          </div>
          </ScopeFrameWrapper>
          </div>
        </div>

        {/* ─── Side panel: Property Editor or XML ─── */}
        {selectedNode && !showXml && (
          <PropertyPanel
            node={selectedNode}
            onChange={updatePolicy}
            onClose={() => setSelectedNodeId(null)}
          />
        )}

        {showXml && !showEffective && (
          <div className="bg-gray-900 text-green-300 w-96 shrink-0 flex flex-col overflow-hidden border-l border-gray-700">
            <div className="px-5 py-4 border-b border-gray-700 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider">Generated Policy XML</h3>
              </div>
              <button
                onClick={copyXml}
                className="text-xs text-gray-400 hover:text-white border border-gray-600 rounded px-2 py-1 hover:border-gray-400 transition-colors"
              >
                {xmlCopied ? "✓ Copied" : "Copy"}
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-5 text-xs font-mono leading-relaxed whitespace-pre">
              {generatePolicyXml(lanes)}
            </pre>
          </div>
        )}

        {showEffective && (
          <EffectivePolicyPanel
            currentLanes={lanes}
            currentLabel={scopeLabel}
            currentLevel={scopeLevel as PolicyScopeLevel}
            parentLanesList={parentLanesList}
            parentScopes={parentScopes}
            onCopy={copyXml}
            xmlCopied={xmlCopied}
          />
        )}
      </div>

      {/* ─── Policy Picker Modal ─── */}
      {pickerState && (
        <PolicyPicker
          laneId={pickerState.laneId}
          onSelect={addPolicy}
          onClose={() => setPickerState(null)}
          position={null}
        />
      )}
    </div>
  );
}
