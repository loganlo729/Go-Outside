
import React, {
  useCallback,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";

import { SafeAreaView } from "react-native-safe-area-context";

// ==================================================
// Components
// ==================================================

import CommunityCard from "../../../../src/components/communities/CommunityCard";

// ==================================================
// Services
// ==================================================

import {
  getCommunityCategories,
  getPublishedCommunities,
} from "../../../../src/services/communities";

// ==================================================
// Types
// ==================================================

import type {
  CommunityRecord,
} from "../../../../src/types/community";

// ==================================================
// Community Category View All
// ==================================================

export default function CommunityCategoryScreen() {
  const router = useRouter();

  const { categoryID } = useLocalSearchParams<{
    categoryID: string;
  }>();

  // ==================================================
  // State
  // ==================================================

  const [communities, setCommunities] =
    useState<CommunityRecord[]>([]);

  const [categoryName, setCategoryName] =
    useState("Communities");

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] = useState("");

  // ==================================================
  // Load Communities
  // ==================================================

  const load = useCallback(async () => {
    setError("");

    try {
      const [
        communityData,
        categories,
      ] = await Promise.all([
        getPublishedCommunities(),
        getCommunityCategories(),
      ]);

      // ----------------------------------------------
      // Published Communities in Selected Category
      // ----------------------------------------------

      const categoryCommunities =
        communityData.filter(
          (community) =>
            community.categoryID === categoryID &&
            community.status === "publicActive"
        );

      setCommunities(categoryCommunities);

      // ----------------------------------------------
      // Category Name
      // ----------------------------------------------

      const category = categories.find(
        (item) =>
          item.categoryID === categoryID
      );

      setCategoryName(
        category?.categoryName ?? "Communities"
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load communities."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [categoryID]);

  // ==================================================
  // Reload When Screen Is Focused
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load])
  );

  // ==================================================
  // Pull To Refresh
  // ==================================================

  function handleRefresh() {
    if (refreshing) {
      return;
    }

    setRefreshing(true);
    void load();
  }

  // ==================================================
  // Search Communities
  // ==================================================

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return communities;
    }

    return communities.filter(
      (community) =>
        [
          community.communityTitle,
          community.communityDescription,
          community.locationName,
          community.ownerName,
          community.stateCode,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(query)
        )
    );
  }, [communities, search]);

  // ==================================================
  // Back Navigation
  // ==================================================

  function handleBack() {
    router.replace(
      "/communities/all_communities"
    );
  }

  // ==================================================
  // Render
  // ==================================================

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top"]}
    >
      <FlatList
        data={
          loading || error
            ? []
            : filtered
        }
        keyExtractor={(item) =>
          item.communityID
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#476F41"
            colors={["#476F41"]}
          />
        }

        // ========================================
        // Header
        // ========================================

        ListHeaderComponent={
          <View style={styles.header}>

            {/* Back Button */}

            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Back to All Communities"
            >
              <Text style={styles.backText}>
                ← Back to All Communities
              </Text>
            </Pressable>

            {/* Category Title */}

            <Text style={styles.heading}>
              {categoryName}
            </Text>

            {/* Search */}

            <TextInput
              style={styles.search}
              value={search}
              onChangeText={setSearch}
              placeholder="Search communities..."
              placeholderTextColor="#8D97A6"
              returnKeyType="search"
              accessibilityLabel="Search communities in this category"
            />
          </View>
        }

        // ========================================
        // Community Cards
        // ========================================

        renderItem={({ item }) => (
          <CommunityCard
            community={item}
            from="all_communities"
            variant="list"
          />
        )}

        // ========================================
        // Spacing Between Cards
        // ========================================

        ItemSeparatorComponent={() => (
          <View style={styles.separator} />
        )}

        // ========================================
        // Loading / Error / Empty
        // ========================================

        ListEmptyComponent={
          <View style={styles.emptyState}>
            {loading ? (
              <ActivityIndicator
                size="large"
                color="#476F41"
              />
            ) : error ? (
              <>
                <Text style={styles.message}>
                  {error}
                </Text>

                <Pressable
                  style={styles.retryButton}
                  onPress={() => {
                    setLoading(true);
                    void load();
                  }}
                >
                  <Text style={styles.retryText}>
                    Retry
                  </Text>
                </Pressable>
              </>
            ) : (
              <Text style={styles.message}>
                No communities found.
              </Text>
            )}
          </View>
        }
      />
    </SafeAreaView>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  // ==================================================
  // Page
  // ==================================================

  safeArea: {
    flex: 1,
    backgroundColor: "#C7DDC9",
  },

  list: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 40,
  },

  // ==================================================
  // Header
  // ==================================================

  header: {
    paddingTop: 24,
    paddingBottom: 26,
    gap: 22,
  },

  backButton: {
    alignSelf: "flex-start",
    paddingVertical: 4,
  },

  backText: {
    color: "#244D2D",
    fontSize: 15,
    fontWeight: "800",
  },

  heading: {
    color: "#18232B",
    fontSize: 29,
    fontWeight: "800",
  },

  // ==================================================
  // Search
  // ==================================================

  search: {
    width: "100%",
    height: 48,
    paddingHorizontal: 15,

    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#B6D0B9",
    borderRadius: 10,

    color: "#203326",
    fontSize: 14,
  },

  // ==================================================
  // Community Card Spacing
  // ==================================================

  separator: {
    height: 20,
  },

  // ==================================================
  // Feedback
  // ==================================================

  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 42,
    gap: 15,
  },

  message: {
    color: "#526854",
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
  },

  retryButton: {
    backgroundColor: "#476F41",
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },

  retryText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  pressed: {
    opacity: 0.7,
  },
});
