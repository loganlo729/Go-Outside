
import React, {
  useCallback,
  useEffect,
  useState,
} from "react";

// ==================================================
// React Native
// ==================================================

import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

// ==================================================
// Navigation
// ==================================================

import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";

import { SafeAreaView } from "react-native-safe-area-context";

// ==================================================
// Components
// ==================================================

import CommunitiesNav from "../../../src/components/communities/CommunitiesNav";

import CommunityJoinButton, {
  type MembershipStatus,
} from "../../../src/components/communities/CommunityJoinButton";

// ==================================================
// Community Hub
// ==================================================

import CommunityTabs, {
  type CommunityHubTab,
} from "../../../src/components/communities/hub/CommunityTabs";

import CommunityOverview from "../../../src/components/communities/hub/CommunityOverview";

import CommunityEvents from "../../../src/components/communities/hub/CommunityEvents";

import CommunityManagement from "../../../src/components/communities/hub/CommunityManagement";

// ==================================================
// Services
// ==================================================

import {
  getCommunityByID,
} from "../../../src/services/communities";

// ==================================================
// Supabase
// ==================================================

import { supabase } from "../../../src/lib/supabase";

// ==================================================
// Types
// ==================================================

import type {
  CommunityRecord,
} from "../../../src/types/community";

// ==================================================
// Community Details Screen
// ==================================================

export default function CommunityDetailsScreen() {
  const router = useRouter();

  const { communityID, from } =
    useLocalSearchParams<{
      communityID: string;
      from?: string;
    }>();

  // ==================================================
  // Navigation
  // ==================================================

  const origin =
    from === "my_communities"
      ? "my_communities"
      : "all_communities";

  const backPath =
    origin === "my_communities"
      ? "/communities/my_communities"
      : "/communities/all_communities";

  // ==================================================
  // Community State
  // ==================================================

  const [community, setCommunity] =
    useState<CommunityRecord | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  // ==================================================
  // Authentication and Membership
  // ==================================================

  const [viewerID, setViewerID] =
    useState<string | null>(null);

  const [authLoading, setAuthLoading] =
    useState(true);

  const [membershipStatus, setMembershipStatus] =
    useState<MembershipStatus>("loading");

  // ==================================================
  // Community Hub
  // ==================================================

  const [activeTab, setActiveTab] =
    useState<CommunityHubTab>("overview");

  // ==================================================
  // Load Current User
  // ==================================================

  useEffect(() => {
    let active = true;

    async function loadViewer() {
      setAuthLoading(true);

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (active) {
          setViewerID(user?.id ?? null);
        }
      } catch (err) {
        console.error(
          "Unable to load community viewer:",
          err
        );

        if (active) {
          setViewerID(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    void loadViewer();

    // ----------------------------------------------
    // Respond to Login / Logout
    // ----------------------------------------------

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (active) {
          setViewerID(
            session?.user?.id ?? null
          );
        }
      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // ==================================================
  // Load Community Details
  // ==================================================

  const loadCommunity = useCallback(
    async () => {
      setError("");

      try {
        if (!communityID) {
          throw new Error(
            "Invalid community ID."
          );
        }

        const record =
          await getCommunityByID(
            communityID
          );

        setCommunity(record);

        if (!record) {
          setError(
            "Community not found."
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load community."
        );
      } finally {
        setLoading(false);
      }
    },
    [communityID]
  );

  // ==================================================
  // Reload on Screen Focus
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      setLoading(true);

      void loadCommunity();
    }, [loadCommunity])
  );

  // ==================================================
  // Refresh Community from Management
  // ==================================================

  const handleRefreshCommunity = useCallback(
    () => {
      void loadCommunity();
    },
    [loadCommunity]
  );

  // ==================================================
  // Membership Status Callback
  // ==================================================

  const handleMembershipChange = useCallback(
    (status: MembershipStatus) => {
      setMembershipStatus(status);
    },
    []
  );

  // ==================================================
  // Ownership and Visibility
  // ==================================================

  const isOwner =
    !!community &&
    !!viewerID &&
    community.ownerID === viewerID;

  const isMember =
    membershipStatus === "joined";

  const isDraft =
    community?.status === "drafted";

  const isPublished =
    community?.status === "publicActive";

  const isPrivate =
    community?.accessType === "private";

  // ==================================================
  // Community Content Permissions
  // ==================================================

  const canViewContent =
    !authLoading &&
    membershipStatus !== "loading" &&
    (
      isOwner ||
      (
        isPublished &&
        (
          !isPrivate ||
          isMember
        )
      )
    );

  // ==================================================
  // Reset Inaccessible Tabs
  // ==================================================

  useEffect(() => {
    if (
      activeTab === "manage" &&
      !authLoading &&
      !isOwner
    ) {
      setActiveTab("overview");
    }

    if (
      activeTab === "events" &&
      !authLoading &&
      membershipStatus !== "loading" &&
      !canViewContent
    ) {
      setActiveTab("overview");
    }
  }, [
    activeTab,
    authLoading,
    membershipStatus,
    isOwner,
    canViewContent,
  ]);

  // ==================================================
  // Back Navigation
  // ==================================================

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(backPath);
    }
  }

  // ==================================================
  // Loading State
  // ==================================================

  if (loading || authLoading) {
    return (
      <SafeAreaView
        style={styles.safeArea}
        edges={["top"]}
      >
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#476F41"
          />

          <Text style={styles.loadingText}>
            Loading community...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ==================================================
  // Error / Community Not Found
  // ==================================================

  if (error || !community) {
    return (
      <SafeAreaView
        style={styles.safeArea}
        edges={["top"]}
      >
        <CommunitiesNav active={origin} />

        <View style={styles.center}>
          <Text style={styles.errorText}>
            {error || "Community not found."}
          </Text>

          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
          >
            <Text style={styles.backText}>
              ← Back to Communities
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ==================================================
  // Community Information
  // ==================================================

  const communityTitle =
    community.communityTitle ||
    "Untitled Community";

  const communityOwner =
    community.ownerName ||
    "Unknown";

  // ==================================================
  // Render
  // ==================================================

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={["top"]}
    >
      {/* ========================================
          Communities Navigation
      ======================================== */}

      <CommunitiesNav active={origin} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ========================================
            Back Navigation
        ======================================== */}

        <Pressable
          onPress={handleBack}
          style={styles.backButton}
          accessibilityRole="button"
        >
          <Text style={styles.backText}>
            ← Back to Communities
          </Text>
        </Pressable>

        {/* ========================================
            Community Image
        ======================================== */}

        {community.communityImageURL ? (
          <Image
            source={{
              uri: community.communityImageURL,
            }}
            style={styles.heroImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.heroPlaceholder}>
            <Text style={styles.placeholderText}>
              GO OUTSIDE
            </Text>
          </View>
        )}

        {/* ========================================
            Community Header
        ======================================== */}

        <View style={styles.header}>
          {/* Title */}

          <Text style={styles.title}>
            {communityTitle}
          </Text>

          {/* Owner */}

          <Text style={styles.owner}>
            Owned by:{" "}
            <Text style={styles.ownerName}>
              {communityOwner}
            </Text>
          </Text>

          {/* ====================================
              Badges and Membership
          ==================================== */}

          <View style={styles.membershipRow}>
            {/* Access Badge */}

            <View
              style={[
                styles.badge,
                isPrivate && styles.privateBadge,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  isPrivate &&
                    styles.privateBadgeText,
                ]}
              >
                {isPrivate
                  ? "Private"
                  : "Public"}
              </Text>
            </View>

            {/* Draft Badge */}

            {isDraft && (
              <View style={styles.draftBadge}>
                <Text style={styles.draftText}>
                  Draft
                </Text>
              </View>
            )}

            {/* Membership Control */}

            {isPublished && (
              <CommunityJoinButton
                community={community}
                supabase={supabase}
                onMembershipChange={
                  handleMembershipChange
                }
              />
            )}
          </View>
        </View>

        {/* ========================================
            Community Hub Tabs
        ======================================== */}

        <View style={styles.tabsContainer}>
          <CommunityTabs
            activeTab={activeTab}
            onChange={setActiveTab}
            isOwner={isOwner}
            canViewEvents={canViewContent}
          />
        </View>

        {/* ========================================
            Overview Tab
        ======================================== */}

        {activeTab === "overview" && (
          <CommunityOverview
            community={community}
          />
        )}

        {/* ========================================
            Events Tab
        ======================================== */}

        {activeTab === "events" &&
          canViewContent && (
            <CommunityEvents
              communityID={
                community.communityID
              }
              ownerID={
                community.ownerID
              }
              isOwner={isOwner}
              canViewContent={
                canViewContent
              }
              isPublished={
                isPublished
              }
            />
          )}

        {/* ========================================
            Manage Tab
        ======================================== */}

        {activeTab === "manage" &&
          isOwner && (
            <CommunityManagement
              community={community}
              isOwner={isOwner}
              onRefreshCommunity={
                handleRefreshCommunity
              }
            />
          )}

        {/* ========================================
            Bottom Spacing
        ======================================== */}

        <View style={styles.bottomSpace} />
      </ScrollView>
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
    backgroundColor: "#F6F8F3",
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 35,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 18,
  },

  loadingText: {
    color: "#718079",
    fontSize: 14,
  },

  errorText: {
    color: "#B42318",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },

  // ==================================================
  // Back Button
  // ==================================================

  backButton: {
    alignSelf: "flex-start",
    marginBottom: 18,
    paddingVertical: 4,
  },

  backText: {
    color: "#3F6D3F",
    fontSize: 14,
    fontWeight: "700",
  },

  // ==================================================
  // Community Image
  // ==================================================

  heroImage: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    backgroundColor: "#E5EDE4",
  },

  heroPlaceholder: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 14,
    backgroundColor: "#E5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },

  placeholderText: {
    color: "#31988F",
    fontSize: 24,
    fontWeight: "800",
  },

  // ==================================================
  // Community Header
  // ==================================================

  header: {
    marginTop: 20,
    marginBottom: 24,
  },

  title: {
    color: "#203326",
    fontSize: 27,
    fontWeight: "800",
    lineHeight: 34,
  },

  owner: {
    color: "#63715F",
    fontSize: 14,
    marginTop: 9,
  },

  ownerName: {
    color: "#263C2C",
    fontWeight: "700",
  },

  // ==================================================
  // Membership
  // ==================================================

  membershipRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 9,
    marginTop: 15,
  },

  // ==================================================
  // Visibility Badge
  // ==================================================

  badge: {
    backgroundColor: "#D7EFEB",
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  badgeText: {
    color: "#207E75",
    fontSize: 12,
    fontWeight: "700",
  },

  privateBadge: {
    backgroundColor: "#E9E6F3",
  },

  privateBadgeText: {
    color: "#64548B",
  },

  // ==================================================
  // Draft Badge
  // ==================================================

  draftBadge: {
    backgroundColor: "#E8E9E6",
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },

  draftText: {
    color: "#5B645A",
    fontSize: 12,
    fontWeight: "700",
  },

  // ==================================================
  // Hub Tabs
  // ==================================================

  tabsContainer: {
    marginBottom: 20,
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#DCE6D8",
  },

  // ==================================================
  // Footer Spacing
  // ==================================================

  bottomSpace: {
    height: 24,
  },
});

