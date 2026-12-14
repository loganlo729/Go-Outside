
import React from "react";

// ==================================================
// React Native
// ==================================================

import {
  StyleSheet,
  Text,
  View,
} from "react-native";

// ==================================================
// Types
// ==================================================

import type {
  CommunityRecord,
} from "../../../types/community";

type Props = {
  community: CommunityRecord;
};

// ==================================================
// Helpers
// ==================================================

function formatCreatedDate(
  value: string | null | undefined
): string {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// ==================================================
// Community Overview
// ==================================================

export default function CommunityOverview({
  community,
}: Props) {
  // ==================================================
  // Community Information
  // ==================================================

  const description =
    community.communityDescription ||
    "No description has been provided.";

  const location =
    community.locationName ||
    community.stateCode ||
    "Not selected";

  const category =
    community.categoryName ||
    "Uncategorized";

  const created =
    formatCreatedDate(community.createdAt);

  // ==================================================
  // Render
  // ==================================================

  return (
    <View style={styles.container}>
      {/* ========================================
          About This Community
      ======================================== */}

      <View style={styles.descriptionCard}>
        <Text style={styles.sectionTitle}>
          About This Community
        </Text>

        <Text style={styles.description}>
          {description}
        </Text>
      </View>

      {/* ========================================
          Community Information
      ======================================== */}

      <View style={styles.infoCard}>
        <Text style={styles.sectionTitle}>
          Community Information
        </Text>

        {/* Location */}

        <InfoRow
          label="Location"
          value={location}
        />

        {/* Category */}

        <InfoRow
          label="Category"
          value={category}
        />

        {/* Created */}

        <InfoRow
          label="Created"
          value={created}
          last
        />
      </View>
    </View>
  );
}

// ==================================================
// Information Row
// ==================================================

type InfoRowProps = {
  label: string;
  value: string;
  last?: boolean;
};

function InfoRow({
  label,
  value,
  last = false,
}: InfoRowProps) {
  return (
    <View
      style={[
        styles.infoRow,
        last && styles.lastInfoRow,
      ]}
    >
      <Text style={styles.infoLabel}>
        {label}
      </Text>

      <Text style={styles.infoValue}>
        {value}
      </Text>
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  // ==================================================
  // Main Container
  // ==================================================

  container: {
    width: "100%",
    gap: 16,
  },

  // ==================================================
  // About Community
  // ==================================================

  descriptionCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: "#DCE6D8",
    borderLeftColor: "#4C7A45",
    borderRadius: 12,
    padding: 19,
  },

  // ==================================================
  // Community Information
  // ==================================================

  infoCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE6D8",
    borderRadius: 12,
    padding: 19,
  },

  // ==================================================
  // Section Headers
  // ==================================================

  sectionTitle: {
    color: "#2F6136",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 14,
  },

  // ==================================================
  // Description
  // ==================================================

  description: {
    color: "#425246",
    fontSize: 14,
    lineHeight: 23,
  },

  // ==================================================
  // Information Rows
  // ==================================================

  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EEE5",
    gap: 12,
  },

  lastInfoRow: {
    borderBottomWidth: 0,
  },

  infoLabel: {
    width: 90,
    color: "#638060",
    fontSize: 12,
    fontWeight: "700",
  },

  infoValue: {
    flex: 1,
    color: "#263C2C",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
  },
});
