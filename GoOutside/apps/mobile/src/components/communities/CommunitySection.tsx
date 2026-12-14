import React from "react";

import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useRouter } from "expo-router";

import CommunityCard from "./CommunityCard";

import type {
  CommunityOrigin,
  CommunityRecord,
} from "../../types/community";

// ==================================================
// Types
// ==================================================

export type CommunityCollectionSection =
  | "joined"
  | "owned"
  | "drafted";

type Props = {
  title: string;
  communities: CommunityRecord[];
  from?: CommunityOrigin;
  viewAllCategoryID?: string;
  viewAllSection?: CommunityCollectionSection;
};

// ==================================================
// Community Section
// ==================================================

export default function CommunitySection({
  title,
  communities,
  from = "all_communities",
  viewAllCategoryID,
  viewAllSection,
}: Props) {
  const router = useRouter();

  // ==================================================
  // Navigation
  // ==================================================

  function handleViewAll() {
    if (viewAllCategoryID) {
      router.push({
        pathname: "/communities/category/[categoryID]",
        params: {
          categoryID: viewAllCategoryID,
          from,
        },
      });

      return;
    }

    if (viewAllSection) {
      router.push({
        pathname: "/communities/collections/[sectionID]",
        params: {
          sectionID: viewAllSection,
          from: "my_communities",
        },
      });
    }
  }

  // ==================================================
  // Empty Section
  // ==================================================

  if (communities.length === 0) {
    return null;
  }

  const hasViewAll =
    !!viewAllCategoryID || !!viewAllSection;

  // ==================================================
  // Render
  // ==================================================

  return (
    <View style={styles.section}>
      {/* ========================================
          Header
      ======================================== */}

      <View style={styles.header}>
        <Text
          style={styles.title}
          numberOfLines={2}
        >
          {title}
        </Text>

        {hasViewAll && (
          <Pressable
            style={({ pressed }) => [
              styles.viewAllButton,
              pressed && styles.pressed,
            ]}
            onPress={handleViewAll}
            accessibilityRole="button"
            accessibilityLabel={`View all ${title}`}
          >
            <Text style={styles.viewAllText}>
              View All →
            </Text>
          </Pressable>
        )}
      </View>

      {/* ========================================
          Horizontal Community Cards
      ======================================== */}

      <FlatList
        data={communities}
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) =>
          item.communityID
        }
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <CommunityCard
            community={item}
            from={from}
          />
        )}
      />
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  section: {
    marginTop: 22,
    marginHorizontal: 16,
    paddingVertical: 18,
    backgroundColor: "#C7DDC9",
    borderWidth: 1,
    borderColor: "#B6D0B9",
    borderRadius: 16,
    overflow: "hidden",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 14,
    gap: 12,
  },

  title: {
    flex: 1,
    color: "#203326",
    fontSize: 20,
    fontWeight: "800",
  },

  viewAllButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#A8C6AA",
    borderRadius: 9,
  },

  viewAllText: {
    color: "#476F41",
    fontSize: 12,
    fontWeight: "800",
  },

  pressed: {
    opacity: 0.7,
  },

  list: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 2,
  },
});
