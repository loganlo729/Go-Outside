
import React from "react";

// ==================================================
// React Native
// ==================================================

import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

// ==================================================
// Types
// ==================================================

export type CommunityHubTab =
  | "overview"
  | "events"
  | "manage";

type Props = {
  activeTab: CommunityHubTab;
  onChange: (tab: CommunityHubTab) => void;
  isOwner?: boolean;
  canViewEvents?: boolean;
};

// ==================================================
// Tab Configuration
// ==================================================

type TabDefinition = {
  id: CommunityHubTab;
  label: string;
};

const BASE_TABS: TabDefinition[] = [
  {
    id: "overview",
    label: "Overview",
  },
  {
    id: "events",
    label: "Events",
  },
];

const MANAGE_TAB: TabDefinition = {
  id: "manage",
  label: "Manage",
};

// ==================================================
// Community Tabs
// ==================================================

export default function CommunityTabs({
  activeTab,
  onChange,
  isOwner = false,
  canViewEvents = true,
}: Props) {
  // ==================================================
  // Visible Tabs
  // ==================================================

  const tabs: TabDefinition[] = [
    ...BASE_TABS.filter(
      (tab) =>
        tab.id !== "events" ||
        canViewEvents
    ),
    ...(isOwner ? [MANAGE_TAB] : []),
  ];

  // ==================================================
  // Render
  // ==================================================

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabList}
      >
        {tabs.map((tab) => {
          const selected =
            activeTab === tab.id;

          return (
            <Pressable
              key={tab.id}
              onPress={() => onChange(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{
                selected,
              }}
              style={({ pressed }) => [
                styles.tab,
                selected && styles.activeTab,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  selected && styles.activeTabText,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  container: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#DCE6D8",
  },

  tabList: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 12,
    paddingHorizontal: 12,
  },

  tab: {
    minWidth: 90,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 15,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },

  activeTab: {
    borderBottomColor: "#46988E",
  },

  tabText: {
    color: "#6C7E70",
    fontSize: 14,
    fontWeight: "700",
  },

  activeTabText: {
    color: "#203326",
    fontWeight: "800",
  },

  pressed: {
    opacity: 0.7,
  },
});
