
import React from "react";

// ==================================================
// React Native
// ==================================================

import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

// ==================================================
// Navigation and Icons
// ==================================================

import { useRouter } from "expo-router";

import { Ionicons } from "@expo/vector-icons";

// ==================================================
// Components
// ==================================================

import CommunityJoinButton from "./CommunityJoinButton";

// ==================================================
// Supabase
// ==================================================

import { supabase } from "../../lib/supabase";

// ==================================================
// Types
// ==================================================

import type {
  CommunityOrigin,
  CommunityRecord,
} from "../../types/community";

// ==================================================
// Props
// ==================================================

type Props = {
  community: CommunityRecord;
  from?: CommunityOrigin;
  variant?: "carousel" | "grid" | "list";
};

// ==================================================
// Helpers
// ==================================================

function formatTitle(
  title: string | null,
  maxLength = 30
): string {
  if (!title) {
    return "Untitled Community";
  }

  return title.length > maxLength
    ? `${title.slice(0, maxLength)}...`
    : title;
}

// ==================================================
// Community Card
// ==================================================

export default function CommunityCard({
  community,
  from = "all_communities",
  variant = "carousel",
}: Props) {
  const router = useRouter();

  // ==================================================
  // Community Information
  // ==================================================

  const isList = variant === "list";

  const isDraft =
    community.status === "drafted";

  const isPublished =
    community.status === "publicActive";

  const communityTitle =
    community.communityTitle ||
    "Untitled Community";

  const location =
    community.locationName ||
    community.stateCode ||
    "Location not set";

  const owner =
    community.ownerName || "Unknown";

  const hasImage =
    community.communityImageURL?.startsWith(
      "https://"
    );

  // ==================================================
  // Navigation
  // ==================================================

  function openCommunity() {
    router.push({
      pathname: "/communities/[communityID]",
      params: {
        communityID: community.communityID,
        from,
      },
    });
  }

  // ==================================================
  // Shared Community Image
  // ==================================================

  const image = hasImage ? (
    <Image
      source={{
        uri: community.communityImageURL!,
      }}
      style={[
        styles.image,
        isList && styles.listImage,
      ]}
      resizeMode="cover"
    />
  ) : (
    <View
      style={[
        styles.imagePlaceholder,
        isList && styles.listImage,
      ]}
    >
      <Text
        style={styles.placeholderText}
        numberOfLines={2}
      >
        GO OUTSIDE
      </Text>
    </View>
  );

  // ==================================================
  // Shared Visibility Badge
  // ==================================================

  const visibilityBadge = (
    <View
      style={[
        styles.badge,
        community.accessType === "private" &&
          styles.privateBadge,
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          community.accessType === "private" &&
            styles.privateBadgeText,
        ]}
      >
        {community.accessType === "public"
          ? "Public"
          : "Private"}
      </Text>
    </View>
  );

  // ==================================================
  // Draft Badge
  // ==================================================

  const draftBadge = isDraft ? (
    <View style={styles.draftBadge}>
      <Text style={styles.draftText}>
        Draft
      </Text>
    </View>
  ) : null;

  // ==================================================
  // Membership Button
  // ==================================================

  const membershipButton = isPublished ? (
    <CommunityJoinButton
      community={community}
      supabase={supabase}
      compact
    />
  ) : null;

  // ==================================================
  // View All List Layout
  // ==================================================

  if (isList) {
    return (
      <View style={styles.listCard}>
        {/* ========================================
            Clickable Community Details
        ======================================== */}

        <Pressable
          style={({ pressed }) => [
            styles.listBody,
            pressed && styles.pressed,
          ]}
          onPress={openCommunity}
          accessibilityRole="button"
          accessibilityLabel={
            `View details for ${communityTitle}`
          }
        >
          {/* Community Image */}

          {image}

          {/* Community Details */}

          <View style={styles.listContent}>
            <Text style={styles.listLabel}>
              Community
            </Text>

            {/* Title */}

            <Text
              style={styles.listTitle}
              numberOfLines={2}
            >
              {communityTitle}
            </Text>

            {/* Location */}

            <View style={styles.locationRow}>
              <Ionicons
                name="location-outline"
                size={14}
                color="#8591A5"
              />

              <Text
                style={styles.listLocation}
                numberOfLines={2}
              >
                {location}
              </Text>
            </View>

            {/* Owner */}

            <Text
              style={styles.listOwner}
              numberOfLines={2}
            >
              Owned by:{" "}
              <Text style={styles.ownerName}>
                {owner}
              </Text>
            </Text>
          </View>
        </Pressable>

        {/* ========================================
            Separate Card Footer
        ======================================== */}

        <View style={styles.listFooter}>
          {/* Visibility and Draft Badges */}

          <View style={styles.listFooterBadges}>
            {visibilityBadge}
            {draftBadge}
          </View>

          {/* Membership Action */}

          {membershipButton}
        </View>
      </View>
    );
  }

  // ==================================================
  // Carousel and Grid Layout
  // ==================================================

  return (
    <View
      style={[
        styles.card,
        variant === "grid" && styles.gridCard,
      ]}
    >
      {/* ========================================
          Clickable Community Details
      ======================================== */}

      <Pressable
        style={({ pressed }) => [
          styles.cardNavigation,
          pressed && styles.pressed,
        ]}
        onPress={openCommunity}
        accessibilityRole="button"
        accessibilityLabel={
          `View details for ${communityTitle}`
        }
      >
        {/* Community Image */}

        {image}

        {/* Community Information */}

        <View style={styles.content}>
          {/* Title */}

          <Text
            style={styles.title}
            numberOfLines={2}
          >
            {formatTitle(communityTitle)}
          </Text>

          {/* Location */}

          <View style={styles.locationRow}>
            <Ionicons
              name="location-outline"
              size={13}
              color="#748379"
            />

            <Text
              style={styles.location}
              numberOfLines={1}
            >
              {location}
            </Text>
          </View>

          {/* Owner */}

          <Text
            style={styles.owner}
            numberOfLines={1}
          >
            Owned by:{" "}
            <Text style={styles.ownerName}>
              {owner}
            </Text>
          </Text>
        </View>
      </Pressable>

      {/* ========================================
          Separate Card Footer
      ======================================== */}

      <View style={styles.footer}>
        {/* Visibility */}

        <View style={styles.footerBadges}>
          {visibilityBadge}
          {draftBadge}
        </View>

        {/* Membership Button */}

        {membershipButton}
      </View>
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  // ==================================================
  // Carousel / Grid Card
  // ==================================================

  card: {
    width: 240,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE5DF",
    borderRadius: 14,
    overflow: "hidden",
  },

  gridCard: {
    width: "100%",
    height: "100%",
  },

  cardNavigation: {
    flexGrow: 1,
  },

  pressed: {
    opacity: 0.8,
  },

  // ==================================================
  // Shared Image
  // ==================================================

  image: {
    width: "100%",
    height: 135,
    backgroundColor: "#E3EAE3",
  },

  imagePlaceholder: {
    height: 135,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E3EAE3",
  },

  placeholderText: {
    color: "#4C7A45",
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },

  // ==================================================
  // Carousel Content
  // ==================================================

  content: {
    padding: 12,
    gap: 9,
  },

  title: {
    color: "#203326",
    fontSize: 17,
    fontWeight: "800",
    minHeight: 40,
  },

  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minWidth: 0,
  },

  location: {
    flex: 1,
    color: "#748379",
    fontSize: 12,
  },

  owner: {
    color: "#718079",
    fontSize: 12,
  },

  ownerName: {
    color: "#40516C",
    fontWeight: "800",
  },

  // ==================================================
  // Carousel Footer
  // ==================================================

  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,

    paddingHorizontal: 12,
    paddingVertical: 12,

    marginTop: "auto",
    borderTopWidth: 1,
    borderTopColor: "#E3EAE3",
  },

  footerBadges: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    flexShrink: 1,
    gap: 6,
  },

  // ==================================================
  // View All Horizontal Card
  // ==================================================

  listCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE5DF",
    borderRadius: 17,
    overflow: "hidden",
  },

  // --------------------------------------------------
  // Image and Details
  // --------------------------------------------------

  listBody: {
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 174,
  },

  listImage: {
    width: "30%",
    height: 174,
  },

  listContent: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 15,
    paddingVertical: 17,
    gap: 10,
  },

  listLabel: {
    color: "#46988E",
    fontSize: 12,
    fontWeight: "800",
  },

  listTitle: {
    color: "#203326",
    fontSize: 18,
    fontWeight: "800",
    lineHeight: 23,
  },

  listLocation: {
    flex: 1,
    color: "#8591A5",
    fontSize: 13,
    lineHeight: 18,
  },

  listOwner: {
    color: "#77839A",
    fontSize: 13,
    lineHeight: 19,
  },

  // ==================================================
  // View All Footer
  // ==================================================

  listFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,

    paddingHorizontal: 16,
    paddingVertical: 13,

    borderTopWidth: 1,
    borderTopColor: "#E2E8EF",
    minHeight: 61,
  },

  listFooterBadges: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    flexShrink: 1,
    gap: 8,
  },

  // ==================================================
  // Visibility Badges
  // ==================================================

  badge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: "#D7EFEB",
  },

  badgeText: {
    color: "#207E75",
    fontSize: 11,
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
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },

  draftText: {
    color: "#5B645A",
    fontSize: 11,
    fontWeight: "700",
  },
});
