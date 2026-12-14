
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
  View,
} from "react-native";

import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";

import { SafeAreaView } from "react-native-safe-area-context";

// Components
import CommunitiesNav from "../../../../src/components/communities/CommunitiesNav";
import CommunityCard from "../../../../src/components/communities/CommunityCard";

// Services
import {
  getCommunityUserID,
  getMyCommunities,
} from "../../../../src/services/communities";

// Types
import type {
  CommunityRecord,
} from "../../../../src/types/community";

// ==================================================
// Types
// ==================================================

type CollectionSection =
  | "joined"
  | "owned"
  | "drafted";

function isCollectionSection(
  value: string
): value is CollectionSection {
  return (
    value === "joined" ||
    value === "owned" ||
    value === "drafted"
  );
}

const SECTION_TITLES: Record<
  CollectionSection,
  string
> = {
  joined: "Joined Communities",
  owned: "Owned Communities",
  drafted: "Drafted Communities",
};

// ==================================================
// Community Collection Screen
// ==================================================

export default function CommunityCollectionScreen() {
  const router = useRouter();

  const { sectionID } =
    useLocalSearchParams<{
      sectionID: string;
    }>();

  // ==================================================
  // State
  // ==================================================

  const [owned, setOwned] =
    useState<CommunityRecord[]>([]);

  const [joined, setJoined] =
    useState<CommunityRecord[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [signedIn, setSignedIn] =
    useState(false);

  const [error, setError] = useState("");

  // ==================================================
  // Section
  // ==================================================

  const section =
    sectionID && isCollectionSection(sectionID)
      ? sectionID
      : null;

  const title = section
    ? SECTION_TITLES[section]
    : "Communities";

  // ==================================================
  // Load Communities
  // ==================================================

  const load = useCallback(async () => {
    setError("");

    try {
      const userID = await getCommunityUserID();

      setSignedIn(!!userID);

      if (!userID) {
        setOwned([]);
        setJoined([]);
        return;
      }

      const result = await getMyCommunities();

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
          "Unable to load communities."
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
  // Select Collection
  // ==================================================

  const communities = useMemo(() => {
    switch (section) {
      case "joined":
        return joined;

      case "owned":
        return owned.filter(
          (community) =>
            community.status === "publicActive"
        );

      case "drafted":
        return owned.filter(
          (community) =>
            community.status === "drafted"
        );

      default:
        return [];
    }
  }, [section, joined, owned]);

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
  // Render
  // ==================================================

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top"]}
    >
      <CommunitiesNav active="my_communities" />

      <FlatList
        data={
          !loading &&
          !error &&
          signedIn &&
          section
            ? communities
            : []
        }
        keyExtractor={(item) =>
          item.communityID
        }
        renderItem={({ item }) => (
          <CommunityCard
            community={item}
            from="my_communities"
            variant="list"
          />
        )}
        ItemSeparatorComponent={() => (
          <View style={styles.separator} />
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#476F41"
            colors={["#476F41"]}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Pressable
              onPress={() =>
                router.replace(
                  "/communities/my_communities"
                )
              }
              accessibilityRole="button"
            >
              <Text style={styles.backText}>
                ← Back to My Communities
              </Text>
            </Pressable>

            <Text style={styles.title}>
              {title}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            {loading ? (
              <ActivityIndicator
                size="large"
                color="#476F41"
              />
            ) : !section ? (
              <Text style={styles.message}>
                Invalid community collection.
              </Text>
            ) : error ? (
              <Text style={styles.message}>
                {error}
              </Text>
            ) : !signedIn ? (
              <>
                <Text style={styles.message}>
                  Log in to view your communities.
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
  safeArea: {
    flex: 1,
    backgroundColor: "#C7DDC9",
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 40,
  },

  header: {
    paddingTop: 24,
    paddingBottom: 26,
    gap: 26,
  },

  backText: {
    color: "#244D2D",
    fontSize: 15,
    fontWeight: "800",
  },

  title: {
    color: "#18232B",
    fontSize: 29,
    fontWeight: "800",
  },

  separator: {
    height: 20,
  },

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

  loginButton: {
    backgroundColor: "#476F41",
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },

  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
});
