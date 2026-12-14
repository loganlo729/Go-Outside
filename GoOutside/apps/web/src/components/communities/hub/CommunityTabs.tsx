
"use client";

// ==================================================
// Imports
// ==================================================

import styles from "./CommunityTabs.module.css";

// ==================================================
// Types
// ==================================================

export type CommunityHubTab =
  | "overview"
  | "events"
  | "manage";

type CommunityTabsProps = {
  activeTab: CommunityHubTab;
  onTabChange: (tab: CommunityHubTab) => void;
  isOwner: boolean;
  canViewContent: boolean;
};

// ==================================================
// Component
// ==================================================

export default function CommunityTabs({
  activeTab,
  onTabChange,
  isOwner,
  canViewContent,
}: CommunityTabsProps) {
  // --------------------------------------------------
  // Available Tabs
  // --------------------------------------------------

  const tabs: {
    id: CommunityHubTab;
    label: string;
  }[] = [
    {
      id: "overview",
      label: "Overview",
    },
    ...(canViewContent
      ? [
          {
            id: "events" as const,
            label: "Events",
          },
        ]
      : []),
    ...(isOwner
      ? [
          {
            id: "manage" as const,
            label: "Manage",
          },
        ]
      : []),
  ];

  // ==================================================
  // Render
  // ==================================================

  return (
    <nav
      className={styles.tabs}
      aria-label="Community sections"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`${styles.tab} ${
            activeTab === tab.id ? styles.active : ""
          }`}
          aria-current={
            activeTab === tab.id ? "page" : undefined
          }
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
