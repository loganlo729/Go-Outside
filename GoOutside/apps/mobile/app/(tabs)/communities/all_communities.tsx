
import React, {
  useCallback,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useFocusEffect } from "expo-router";

import { SafeAreaView } from "react-native-safe-area-context";

// ==================================================
// Components
// ==================================================

import CommunitiesNav from "../../../src/components/communities/CommunitiesNav";

import CommunityFilter from "../../../src/components/communities/CommunityFilters";

import CommunitySection from "../../../src/components/communities/CommunitySection";

// ==================================================
// Services
// ==================================================

import {
  getCommunityCategories,
  getPublishedCommunities,
} from "../../../src/services/communities";

// ==================================================
// Types
// ==================================================

import type {
  CommunityCategory,
  CommunityRecord,
} from "../../../src/types/community";

// ==================================================
// All Communities Screen
// ==================================================

export default function AllCommunitiesScreen() {
  // ==================================================
  // State
  // ==================================================

  const [communities, setCommunities] =
    useState<CommunityRecord[]>([]);

  const [categories, setCategories] =
    useState<CommunityCategory[]>([]);

  const [search, setSearch] = useState("");

  const [
    selectedCategories,
    setSelectedCategories,
  ] = useState<string[]>([]);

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
        categoryData,
      ] = await Promise.all([
        getPublishedCommunities(),
        getCommunityCategories(),
      ]);

      setCommunities(communityData);
      setCategories(categoryData);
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
  }, []);

  // ==================================================
  // Refresh When Screen Is Focused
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
  // Category Filters
  // ==================================================

  function toggleCategory(categoryID: string) {
    setSelectedCategories((previous) =>
      previous.includes(categoryID)
        ? previous.filter(
            (id) => id !== categoryID
          )
        : [...previous, categoryID]
    );
  }

  function clearCategories() {
    setSelectedCategories([]);
  }

  // ==================================================
  // Search and Filter
  // ==================================================

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return communities.filter((community) => {
      const isPublished =
        community.status === "publicActive";

      const matchesSearch =
        !query ||
        [
          community.communityTitle,
          community.communityDescription,
          community.ownerName,
          community.locationName,
          community.stateCode,
          community.locationID,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(query)
        );

      const matchesCategory =
        selectedCategories.length === 0 ||
        (
          community.categoryID != null &&
          selectedCategories.includes(
            community.categoryID
          )
        );

      return (
        isPublished &&
        matchesSearch &&
        matchesCategory
      );
    });
  }, [
    communities,
    search,
    selectedCategories,
  ]);

  // ==================================================
  // Visible Category Sections
  // ==================================================

  const visibleSections = useMemo(() => {
    return categories
      .filter(
        (category) =>
          selectedCategories.length === 0 ||
          selectedCategories.includes(
            category.categoryID
          )
      )
      .map((category) => ({
        category,
        communities: filtered.filter(
          (community) =>
            community.categoryID ===
            category.categoryID
        ),
      }))
      .filter(
        (section) =>
          section.communities.length > 0
      );
  }, [
    categories,
    filtered,
    selectedCategories,
  ]);

  // ==================================================
  // Render
  // ==================================================

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top"]}
    >
      {/* ========================================
          Navigation
      ======================================== */}

      <CommunitiesNav active="all_communities" />

      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#476F41"
            colors={["#476F41"]}
          />
        }
      >
        {/* ========================================
            Header
        ======================================== */}

        <Text style={styles.heading}>
          All Communities
        </Text>

        {/* ========================================
            Search
        ======================================== */}

        <View style={styles.searchContainer}>
          <TextInput
            style={styles.search}
            placeholder="Search all communities..."
            placeholderTextColor="#8D97A6"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            accessibilityLabel="Search all communities"
          />
        </View>

        {/* ========================================
            Category Filters
        ======================================== */}

        <CommunityFilter
          categories={categories}
          selectedCategories={
            selectedCategories
          }
          onToggleCategory={toggleCategory}
          onClearCategories={clearCategories}
        />

        {/* ========================================
            Content
        ======================================== */}

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#476F41"
            style={styles.loading}
          />
        ) : error ? (
          <View style={styles.feedback}>
            <Text style={styles.message}>
              {error}
            </Text>

            <Pressable
              onPress={() => {
                setLoading(true);
                void load();
              }}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : visibleSections.length === 0 ? (
          <Text style={styles.message}>
            No communities found. Try adjusting
            your search or filters.
          </Text>
        ) : (
          <View style={styles.sections}>
            {visibleSections.map(
              ({ category, communities }) => (
                <CommunitySection
                  key={category.categoryID}
                  title={category.categoryName}
                  communities={communities}
                  from="all_communities"
                  viewAllCategoryID={
                    category.categoryID
                  }
                />
              )
            )}
          </View>
        )}

        <View style={styles.bottomSpace} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F6F8F3",
  },

  scroll: {
    flex: 1,
  },

  heading: {
    marginHorizontal: 16,
    marginTop: 24,
    marginBottom: 20,
    color: "#203326",
    fontSize: 28,
    fontWeight: "800",
  },

  searchContainer: {
    marginHorizontal: 16,
  },

  search: {
    height: 48,
    paddingHorizontal: 15,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE6D8",
    borderRadius: 10,
    fontSize: 14,
    color: "#203326",
  },

  sections: {
    marginTop: 4,
  },

  loading: {
    marginTop: 45,
  },

  message: {
    marginTop: 45,
    marginHorizontal: 24,
    color: "#718079",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
  },

  feedback: {
    alignItems: "center",
  },

  retryButton: {
    marginTop: 16,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 9,
    backgroundColor: "#476F41",
  },

  retryText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },

  bottomSpace: {
    height: 32,
  },
});
