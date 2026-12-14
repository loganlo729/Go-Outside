
"use client";

// ==================================================
// Imports
// ==================================================

import CommunityJoinRequests from "./CommunityJoinRequests";

import CommunityInviteCodes from "./CommunityInviteCodes";

// ==================================================
// Types
// ==================================================

type Props = {
  communityID: string;
  ownerID: string;
  isOwner: boolean;
  allowJoinRequests: boolean;
  allowInviteCodes: boolean;
  accessType: string;
};

// ==================================================
// Community Management
// ==================================================

export default function CommunityManagement({
  communityID,
  ownerID,
  isOwner,
  allowJoinRequests,
  allowInviteCodes,
  accessType,
}: Props) {
  // --------------------------------------------------
  // Owner Only
  // --------------------------------------------------

  if (!isOwner) {
    return null;
  }

  // --------------------------------------------------
  // Available Features
  // --------------------------------------------------

  const isPrivate =
    accessType === "private";

  const supportsJoinRequests =
    isPrivate && allowJoinRequests;

  const supportsInviteCodes =
    isPrivate && allowInviteCodes;

  // ==================================================
  // Render
  // ==================================================

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      {/* ========================================
          Join Requests
      ======================================== */}

      {supportsJoinRequests && (
        <CommunityJoinRequests
          communityID={communityID}
          ownerID={ownerID}
        />
      )}

      {/* ========================================
          Invitation Codes
      ======================================== */}

      {supportsInviteCodes && (
        <CommunityInviteCodes
          communityID={communityID}
          ownerID={ownerID}
        />
      )}

      {/* ========================================
          Public or Closed Communities
      ======================================== */}

      {!supportsJoinRequests &&
        !supportsInviteCodes && (
          <section
            style={{
              padding: 24,
              background: "#ffffff",
              border: "1px solid #dce6d8",
              borderRadius: 14,
            }}
          >
            <h2
              style={{
                margin: "0 0 10px",
                color: "#2f6136",
                fontSize: 20,
                fontWeight: 800,
              }}
            >
              Membership Management
            </h2>

            <p
              style={{
                margin: 0,
                color: "#738076",
                fontSize: 14,
                lineHeight: 1.6,
              }}
            >
              {isPrivate
                ? "This community is not currently accepting membership requests or invitation codes."
                : "This is a public community. Users can join without requesting approval."}
            </p>
          </section>
        )}
    </div>
  );
}
