"use client";

import { useState, useRef } from "react";
import Sidebar from "@/components/Sidebar";
import PolicyEditor from "@/components/PolicyEditor";
import { buildScope, type PolicyScope } from "@/data/mockData";

export default function Home() {
  const [activeScope, setActiveScope] = useState<PolicyScope>(
    buildScope("all-apis")
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Shared ref for all scope lanes — persists across scope switches
  const allScopeLanesRef = useRef<Record<string, import("@/components/PolicyEditor").PolicyLane[]>>({});

  return (
    <main className="h-screen flex">
      <Sidebar
        activeScope={activeScope}
        onScopeChange={setActiveScope}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />
      <div className="flex-1 min-w-0">
        <PolicyEditor
          scopeKey={activeScope.key}
          scopeLevel={activeScope.level}
          scopeLabel={activeScope.label}
          scopeBreadcrumb={activeScope.breadcrumb}
          allScopeLanesRef={allScopeLanesRef}
        />
      </div>
    </main>
  );
}
