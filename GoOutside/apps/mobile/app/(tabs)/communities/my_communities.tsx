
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

import {
  useFocusEffect,
  useRouter,
} from "expo-router";

import { SafeAreaView } from "react-native-safe-area-context";

// ==================================================
// Components
// ==================================================

import CommunitiesNav from "../../../src/components/communities/CommunitiesNav";

import CommunitySection from "../../../src/components/communities/CommunitySection";

// ==================================================
// Services
// ==================================================

import {
  getCommunityUserID,
  getMyCommunities,
} from "../../../src/services/communities";

// ==================================================
// Types
// ==================================================

import type {
  CommunityRecord,
} from "../../../src/types/community";

// ==================================================
// My Communities Screen
// ==================================================

export default function MyCommunitiesScreen() {
  const router = useRouter();

  // ==================================================
  // State
  // ==================================================

  const [owned, setOwned] =
    useState<CommunityRecord[]>([]);

  const [joined, setJoined] =
    useState<CommunityRecord[]>([]);

  const [search, setSearch] = useState("");

  const [signedIn, setSignedIn] =
    useState(false);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] = useState("");

  // ==================================================
  // Load Communities
  // ==================================================

  const load = useCallback(async () => {
    setError("");

    try {
      const userID =
        await getCommunityUserID();

      setSignedIn(!!userID);

      if (!userID) {
        setOwned([]);
        setJoined([]);
        return;
      }

      const result =
        await getMyCommunities();

      setOwned(result.owned);
      setJoined(result.joined);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "";

      if (
        message.toLowerCase().includes(
          "auth session missing"
        ) ||
        message.toLowerCase().includes(
          "session missing"
        )
      ) {
        setSignedIn(false);
        setOwned([]);
        setJoined([]);
        setError("");
      } else {
        setError(
          message ||
          "Unable to load your communities."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // ==================================================
  // Reload on Focus
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load])
  );

  // ==================================================
  // Refresh
  // ==================================================

  function handleRefresh() {
    if (refreshing) {
      return;
    }

    setRefreshing(true);
    void load();
  }

  // ==================================================
  // Search
  // ==================================================

  const matchesSearch = useCallback(
    (community: CommunityRecord) => {
      const query =
        search.trim().toLowerCase();

      if (!query) {
        return true;
      }

      return [
        community.communityTitle,
        community.communityDescription,
        community.locationName,
        community.ownerName,
        community.stateCode,
        community.locationID,
      ].some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(query)
      );
    },
    [search]
  );

  // ==================================================
  // Group Communities
  // ==================================================

  const joinedCommunities = useMemo(
    () =>
      joined.filter(
        matchesSearch
      ),
    [joined, matchesSearch]
  );

  const ownedCommunities = useMemo(
    () =>
      owned.filter(
        (community) =>
          community.status === "publicActive" &&
          matchesSearch(community)
      ),
    [owned, matchesSearch]
  );

  const draftedCommunities = useMemo(
    () =>
      owned.filter(
        (community) =>
          community.status === "drafted" &&
          matchesSearch(community)
      ),
    [owned, matchesSearch]
  );

  // ==================================================
  // Empty State
  // ==================================================

  const hasCommunities =
    joinedCommunities.length > 0 ||
    ownedCommunities.length > 0 ||
    draftedCommunities.length > 0;

  const hasAnyCommunities =
    joined.length > 0 ||
    owned.length > 0;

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

      <CommunitiesNav active="my_communities" />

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
          My Communities
        </Text>

        {/* ========================================
            Search and Create
        ======================================== */}

        <View style={styles.actions}>
          <TextInput
            style={styles.search}
            placeholder="Search your communities..."
            placeholderTextColor="#8D97A6"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            accessibilityLabel="Search your communities"
          />

          {signedIn && (
            <Pressable
              style={({ pressed }) => [
                styles.createButton,
                pressed && styles.pressed,
              ]}
              onPress={() =>
                router.push(
                  "/communities/create_community"
                )
              }
              accessibilityRole="button"
            >
              <Text style={styles.createText}>
                + Create Community
              </Text>
            </Pressable>
          )}
        </View>

        {/* ========================================
            Content
        ======================================== */}

        {loading ? (
          <ActivityIndicator
            color="#476F41"
            size="large"
            style={styles.loading}
          />
        ) : error ? (
          <View style={styles.feedback}>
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
          </View>
        ) : !signedIn ? (
          <View style={styles.loginPrompt}>
            <Text style={styles.loginTitle}>
              Log in to see your communities
            </Text>

            <Text style={styles.loginDescription}>
              View communities you've joined,
              created, and saved as drafts.
            </Text>

            <Pressable
              style={styles.loginButton}
              onPress={() =>
                router.push(
                  "/login_sign_up/login"
                )
              }
            >
              <Text style={styles.loginButtonText}>
                Log In
              </Text>
            </Pressable>
          </View>
        ) : !hasCommunities ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>
              No communities found
            </Text>

            <Text style={styles.emptyDescription}>
              {search.trim()
                ? "Try adjusting your search."
                : !hasAnyCommunities
                  ? "You haven't joined or created any communities yet."
                  : "No communities match your search."}
            </Text>
          </View>
        ) : (
          <View style={styles.sections}>
            {/* ====================================
                Joined Communities
            ==================================== */}

            {joinedCommunities.length > 0 && (
              <CommunitySection
                title="Joined Communities"
                communities={joinedCommunities}
                from="my_communities"
                viewAllSection="joined"
              />
            )}

            {/* ====================================
                Owned Communities
            ==================================== */}

            {ownedCommunities.length > 0 && (
              <CommunitySection
                title="Owned Communities"
                communities={ownedCommunities}
                from="my_communities"
                viewAllSection="owned"
              />
            )}

            {/* ====================================
                Drafted Communities
            ==================================== */}

            {draftedCommunities.length > 0 && (
              <CommunitySection
                title="Drafted Communities"
                communities={draftedCommunities}
                from="my_communities"
                viewAllSection="drafted"
              />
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
    marginBottom: 18,
    color: "#203326",
    fontSize: 28,
    fontWeight: "800",
  },

  actions: {
    marginHorizontal: 16,
    gap: 12,
  },

  search: {
    height: 48,
    paddingHorizontal: 15,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE6D8",
    borderRadius: 10,
    color: "#203326",
    fontSize: 14,
  },

  createButton: {
    alignSelf: "flex-end",
    backgroundColor: "#476F41",
    borderRadius: 9,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },

  createText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  pressed: {
    opacity: 0.7,
  },

  sections: {
    marginTop: 4,
  },

  loading: {
    marginTop: 45,
  },

  feedback: {
    alignItems: "center",
  },

  message: {
    marginHorizontal: 24,
    marginTop: 45,
    textAlign: "center",
    color: "#718079",
    fontSize: 14,
    lineHeight: 22,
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

  emptyState: {
    paddingHorizontal: 24,
    paddingVertical: 55,
    alignItems: "center",
    gap: 12,
  },

  emptyTitle: {
    color: "#203326",
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },

  emptyDescription: {
    color: "#77839A",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },

  loginPrompt: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 65,
    gap: 14,
  },

  loginTitle: {
    color: "#203326",
    fontSize: 23,
    fontWeight: "800",
    textAlign: "center",
  },

  loginDescription: {
    color: "#77839A",
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
  },

  loginButton: {
    marginTop: 12,
    paddingVertical: 13,
    paddingHorizontal: 32,
    backgroundColor: "#476F41",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },

  bottomSpace: {
    height: 32,
  },
});
