
import React from "react";

// ==================================================
// React Native
// ==================================================

import {
  StyleSheet,
  View,
} from "react-native";

// ==================================================
// Components
// ==================================================

import CommunityJoinRequests from "./CommunityJoinRequests";

import CommunityInviteCodes from "./CommunityInviteCodes";

// ==================================================
// Types
// ==================================================

import type {
  CommunityRecord,
} from "../../../types/community";

type Props = {
  community: CommunityRecord;
  isOwner: boolean;
  onRefreshCommunity?: () => void;
};

// ==================================================
// Community Management
// ==================================================

export default function CommunityManagement({
  community,
  isOwner,
  onRefreshCommunity,
}: Props) {
  // ==================================================
  // Community Information
  // ==================================================

  const communityID =
    community.communityID;

  const ownerID =
    community.ownerID;

  const isPrivate =
    community.accessType === "private";

  const isPublished =
    community.status === "publicActive";

  const allowJoinRequests =
    community.allowJoinRequests === true;

  const allowInviteCodes =
    community.allowInviteCodes === true;

  // ==================================================
  // Owner Restriction
  // ==================================================

  if (!isOwner) {
    return null;
  }

  // ==================================================
  // Published Private Communities Only
  // ==================================================

  if (!isPrivate || !isPublished) {
    return null;
  }

  // ==================================================
  // Render Enabled Management Tools
  // ==================================================

  return (
    <View style={styles.container}>
      {/* ========================================
          Join Requests
          Only When Enabled
      ======================================== */}

      {allowJoinRequests && (
        <CommunityJoinRequests
          communityID={communityID}
          ownerID={ownerID}
          isOwner={isOwner}
          onRequestsChange={
            onRefreshCommunity
          }
        />
      )}

      {/* ========================================
          Invitation Codes
          Only When Enabled
      ======================================== */}

      {allowInviteCodes && (
        <CommunityInviteCodes
          communityID={communityID}
          ownerID={ownerID}
          isOwner={isOwner}
          onInvitesChange={
            onRefreshCommunity
          }
        />
      )}
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  container: {
    width: "100%",
    gap: 18,
  },
});

