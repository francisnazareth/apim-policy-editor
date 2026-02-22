"use client";

import { useState } from "react";
import {
  MOCK_PRODUCTS,
  MOCK_APIS,
  buildScope,
  getMethodColor,
  type PolicyScope,
} from "@/data/mockData";

/* ── Chevron icon ── */
function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={`w-3 h-3 text-gray-400 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2.5}
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
    </svg>
  );
}

/* ── Policy scope icon per level ── */
function ScopeIcon({ level }: { level: string }) {
  switch (level) {
    case "product":
      return <span className="text-xs">📦</span>;
    case "all-apis":
      return <span className="text-xs">🌐</span>;
    case "api":
      return <span className="text-xs">🔌</span>;
    case "operation":
      return <span className="text-xs">⚡</span>;
    default:
      return null;
  }
}

/* ── Collapse / Expand icon ── */
function CollapseIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      className={`w-4 h-4 transition-transform duration-200 ${collapsed ? "rotate-180" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={2}
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
    </svg>
  );
}

export default function Sidebar({
  activeScope,
  onScopeChange,
  collapsed,
  onToggleCollapse,
}: {
  activeScope: PolicyScope;
  onScopeChange: (scope: PolicyScope) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const [expandedProducts, setExpandedProducts] = useState(false);
  const [expandedApis, setExpandedApis] = useState(true);
  const [expandedApiIds, setExpandedApiIds] = useState<Record<string, boolean>>({});

  const toggleApi = (apiId: string) =>
    setExpandedApiIds((prev) => ({ ...prev, [apiId]: !prev[apiId] }));

  const isActive = (key: string) => activeScope.key === key;

  /* ── Collapsed state: narrow strip with expand button ── */
  if (collapsed) {
    return (
      <div className="w-10 bg-[#fafafa] border-r border-gray-200 flex flex-col items-center h-full shrink-0 transition-all duration-300">
        <button
          onClick={onToggleCollapse}
          className="mt-3 p-1.5 rounded-md hover:bg-gray-200 text-gray-500 hover:text-gray-700 transition-colors"
          title="Expand sidebar"
        >
          <CollapseIcon collapsed={true} />
        </button>
        {/* Vertical label */}
        <div className="mt-4 -rotate-90 origin-center whitespace-nowrap">
          <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">API Mgmt</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-64 bg-[#fafafa] border-r border-gray-200 flex flex-col h-full shrink-0 overflow-hidden transition-all duration-300">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-white flex items-start justify-between">
        <div>
          <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider">API Management</h2>
          <p className="text-[10px] text-gray-400 mt-0.5">Select scope to edit policies</p>
        </div>
        <button
          onClick={onToggleCollapse}
          className="p-1 rounded-md hover:bg-gray-200 text-gray-400 hover:text-gray-700 transition-colors mt-0.5"
          title="Collapse sidebar"
        >
          <CollapseIcon collapsed={false} />
        </button>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-2">

        {/* ─── Products Section ─── */}
        <div>
          <button
            onClick={() => setExpandedProducts(!expandedProducts)}
            className="w-full flex items-center gap-2 px-4 py-2 text-left hover:bg-gray-100 transition-colors"
          >
            <ChevronIcon expanded={expandedProducts} />
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">Products</span>
            <span className="text-[10px] text-gray-400 ml-auto">{MOCK_PRODUCTS.length}</span>
          </button>

          {expandedProducts && (
            <div className="ml-2">
              {MOCK_PRODUCTS.map((product) => {
                const scope = buildScope("product", { productId: product.id });
                return (
                  <button
                    key={product.id}
                    onClick={() => onScopeChange(scope)}
                    className={`w-full flex items-center gap-2 px-4 py-1.5 text-left transition-colors rounded-r-lg mr-2
                      ${isActive(scope.key)
                        ? "bg-[#0f62fe]/10 text-[#0f62fe] border-l-2 border-[#0f62fe]"
                        : "hover:bg-gray-100 text-gray-600 border-l-2 border-transparent"
                      }`}
                    title={product.description}
                  >
                    <ScopeIcon level="product" />
                    <span className="text-xs font-medium truncate">{product.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ─── Divider ─── */}
        <div className="mx-4 my-2 border-t border-gray-200" />

        {/* ─── APIs Section ─── */}
        <div>
          <button
            onClick={() => setExpandedApis(!expandedApis)}
            className="w-full flex items-center gap-2 px-4 py-2 text-left hover:bg-gray-100 transition-colors"
          >
            <ChevronIcon expanded={expandedApis} />
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">APIs</span>
            <span className="text-[10px] text-gray-400 ml-auto">{MOCK_APIS.length}</span>
          </button>

          {expandedApis && (
            <div className="ml-2">
              {/* All APIs node */}
              {(() => {
                const scope = buildScope("all-apis");
                return (
                  <button
                    onClick={() => onScopeChange(scope)}
                    className={`w-full flex items-center gap-2 px-4 py-1.5 text-left transition-colors rounded-r-lg mr-2
                      ${isActive(scope.key)
                        ? "bg-[#0f62fe]/10 text-[#0f62fe] border-l-2 border-[#0f62fe]"
                        : "hover:bg-gray-100 text-gray-600 border-l-2 border-transparent"
                      }`}
                  >
                    <ScopeIcon level="all-apis" />
                    <span className="text-xs font-semibold truncate">All APIs</span>
                  </button>
                );
              })()}

              {/* Individual APIs */}
              {MOCK_APIS.map((api) => {
                const apiScope = buildScope("api", { apiId: api.id });
                const isExpanded = expandedApiIds[api.id] ?? false;

                return (
                  <div key={api.id}>
                    {/* API row */}
                    <div className="flex items-center">
                      <button
                        onClick={() => toggleApi(api.id)}
                        className="pl-4 pr-1 py-1.5 text-gray-400 hover:text-gray-600"
                      >
                        <ChevronIcon expanded={isExpanded} />
                      </button>
                      <button
                        onClick={() => onScopeChange(apiScope)}
                        className={`flex-1 flex items-center gap-2 pr-4 py-1.5 text-left transition-colors rounded-r-lg mr-2
                          ${isActive(apiScope.key)
                            ? "bg-[#0f62fe]/10 text-[#0f62fe]"
                            : "hover:bg-gray-100 text-gray-600"
                          }`}
                        title={api.description}
                      >
                        <ScopeIcon level="api" />
                        <span className="text-xs font-medium truncate">{api.name}</span>
                      </button>
                    </div>

                    {/* Operations */}
                    {isExpanded && (
                      <div className="ml-8">
                        {api.operations.map((op) => {
                          const opScope = buildScope("operation", { apiId: api.id, operationId: op.id });
                          return (
                            <button
                              key={op.id}
                              onClick={() => onScopeChange(opScope)}
                              className={`w-full flex items-center gap-2 px-3 py-1.5 text-left transition-colors rounded-r-lg mr-2
                                ${isActive(opScope.key)
                                  ? "bg-[#0f62fe]/10 text-[#0f62fe] border-l-2 border-[#0f62fe]"
                                  : "hover:bg-gray-100 text-gray-600 border-l-2 border-transparent"
                                }`}
                              title={`${op.method} ${op.urlTemplate}`}
                            >
                              <span className={`text-[9px] font-bold px-1 py-0.5 rounded border ${getMethodColor(op.method)} leading-none`}>
                                {op.method}
                              </span>
                              <span className="text-[11px] font-mono truncate text-gray-500">
                                {op.urlTemplate}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-2 border-t border-gray-200 bg-white">
        <p className="text-[9px] text-gray-400 leading-relaxed">
          Policies are inherited: All APIs → API → Operation. Product policies apply across all APIs in the product.
        </p>
      </div>
    </div>
  );
}
