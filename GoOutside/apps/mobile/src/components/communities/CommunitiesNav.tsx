
import React from "react";

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useRouter } from "expo-router";

import type {
  CommunityOrigin,
} from "../../types/community";

// ==================================================
// Types
// ==================================================

type Props = {
  active: CommunityOrigin;
};

// ==================================================
// Communities Navigation
// ==================================================

export default function CommunitiesNav({
  active,
}: Props) {
  const router = useRouter();

  return (
    <View style={styles.container}>
      {/* ========================================
          All Communities
      ======================================== */}

      <Pressable
        style={[
          styles.tab,
          active === "all_communities" &&
            styles.activeTab,
        ]}
        onPress={() => {
          if (active !== "all_communities") {
            router.replace(
              "/communities/all_communities"
            );
          }
        }}
        accessibilityRole="tab"
        accessibilityState={{
          selected: active === "all_communities",
        }}
      >
        <Text
          style={[
            styles.tabText,
            active === "all_communities" &&
              styles.activeText,
          ]}
        >
          All Communities
        </Text>
      </Pressable>

      {/* ========================================
          My Communities
      ======================================== */}

      <Pressable
        style={[
          styles.tab,
          active === "my_communities" &&
            styles.activeTab,
        ]}
        onPress={() => {
          if (active !== "my_communities") {
            router.replace(
              "/communities/my_communities"
            );
          }
        }}
        accessibilityRole="tab"
        accessibilityState={{
          selected: active === "my_communities",
        }}
      >
        <Text
          style={[
            styles.tabText,
            active === "my_communities" &&
              styles.activeText,
          ]}
        >
          My Communities
        </Text>
      </Pressable>
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: "#F6F8F3",
    borderBottomWidth: 1,
    borderBottomColor: "#DCE6D8",
    paddingHorizontal: 16,
  },

  tab: {
    paddingVertical: 17,
    paddingHorizontal: 8,
    marginRight: 20,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },

  activeTab: {
    borderBottomColor: "#5B9D92",
  },

  tabText: {
    color: "#657066",
    fontSize: 14,
    fontWeight: "600",
  },

  activeText: {
    color: "#476F41",
    fontWeight: "800",
  },
});
