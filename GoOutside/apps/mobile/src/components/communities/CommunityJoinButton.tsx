
import React, {
  useCallback,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  useFocusEffect,
  useRouter,
} from "expo-router";

import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  CommunityRecord,
} from "../../types/community";

// ==================================================
// Types
// ==================================================

export type MembershipStatus =
  | "loading"
  | "loggedOut"
  | "owner"
  | "notJoined"
  | "pending"
  | "joined";

type Props = {
  community: CommunityRecord;
  supabase: SupabaseClient;
  compact?: boolean;
  onMembershipChange?: (
    status: MembershipStatus
  ) => void;
};

// ==================================================
// Helpers
// ==================================================

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (
    error !== null &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
}

// ==================================================
// Community Join Button
// ==================================================

export default function CommunityJoinButton({
  community,
  supabase,
  compact = false,
  onMembershipChange,
}: Props) {
  const router = useRouter();

  // ==================================================
  // State
  // ==================================================

  const [status, setStatus] =
    useState<MembershipStatus>("loading");

  const [busy, setBusy] = useState(false);

  const [showInviteModal, setShowInviteModal] =
    useState(false);

  const [showLeaveModal, setShowLeaveModal] =
    useState(false);

  const [inviteCode, setInviteCode] =
    useState("");

  const [inviteError, setInviteError] =
    useState("");

  // ==================================================
  // Community Information
  // ==================================================

  const communityID = community.communityID;

  const communityTitle =
    community.communityTitle || "this community";

  const isPublished =
    community.status === "publicActive";

  const isPublic =
    community.accessType === "public";

  const allowJoinRequests =
    community.allowJoinRequests;

  const allowInviteCodes =
    community.allowInviteCodes;

  // ==================================================
  // Update Membership Status
  // ==================================================

  const updateStatus = useCallback(
    (nextStatus: MembershipStatus) => {
      setStatus(nextStatus);
      onMembershipChange?.(nextStatus);
    },
    [onMembershipChange]
  );

  // ==================================================
  // Load Membership
  // ==================================================

  const loadMembership = useCallback(
    async () => {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (
          authError &&
          authError.name !==
            "AuthSessionMissingError"
        ) {
          throw authError;
        }

        if (!user) {
          updateStatus("loggedOut");
          return;
        }

        // ------------------------------------------
        // Owner
        // ------------------------------------------

        if (user.id === community.ownerID) {
          updateStatus("owner");
          return;
        }

        // ------------------------------------------
        // Existing Membership
        // ------------------------------------------

        const {
          data: member,
          error: memberError,
        } = await supabase
          .from("CommunityMember")
          .select("userID")
          .eq("communityID", communityID)
          .eq("userID", user.id)
          .maybeSingle();

        if (memberError) {
          throw memberError;
        }

        if (member) {
          updateStatus("joined");
          return;
        }

        // ------------------------------------------
        // Pending Request
        // ------------------------------------------

        if (!isPublic && allowJoinRequests) {
          const {
            data: request,
            error: requestError,
          } = await supabase
            .from("CommunityJoinRequest")
            .select("requestID")
            .eq("communityID", communityID)
            .eq("userID", user.id)
            .eq("status", "pending")
            .maybeSingle();

          if (requestError) {
            throw requestError;
          }

          if (request) {
            updateStatus("pending");
            return;
          }
        }

        updateStatus("notJoined");
      } catch (error) {
        console.error(
          "Unable to load membership:",
          error
        );

        updateStatus("notJoined");
      }
    },
    [
      supabase,
      communityID,
      community.ownerID,
      isPublic,
      allowJoinRequests,
      updateStatus,
    ]
  );

  // ==================================================
  // Refresh When Screen Is Focused
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function refresh() {
        if (active) {
          await loadMembership();
        }
      }

      void refresh();

      return () => {
        active = false;
      };
    }, [loadMembership])
  );

  // ==================================================
  // Get Current User
  // ==================================================

  async function getUserID(): Promise<string> {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      throw error;
    }

    if (!user) {
      throw new Error(
        "You must be logged in."
      );
    }

    return user.id;
  }

  // ==================================================
  // Join Public Community
  // ==================================================

  async function handleJoin() {
    if (
      busy ||
      !isPublished ||
      !isPublic ||
      status !== "notJoined"
    ) {
      return;
    }

    setBusy(true);

    try {
      const userID = await getUserID();

      const { error } = await supabase
        .from("CommunityMember")
        .insert({
          communityID,
          userID,
        });

      if (error) {
        throw error;
      }

      updateStatus("joined");
    } catch (error) {
      Alert.alert(
        "Unable to Join",
        getErrorMessage(
          error,
          "Unable to join this community."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Request to Join
  // ==================================================

  async function handleRequestJoin() {
    if (
      busy ||
      !isPublished ||
      isPublic ||
      !allowJoinRequests ||
      status !== "notJoined"
    ) {
      return;
    }

    setBusy(true);

    try {
      const userID = await getUserID();

      // Check for a previous request.
      const {
        data: existing,
        error: lookupError,
      } = await supabase
        .from("CommunityJoinRequest")
        .select("requestID, status")
        .eq("communityID", communityID)
        .eq("userID", userID)
        .maybeSingle();

      if (lookupError) {
        throw lookupError;
      }

      if (existing?.status === "pending") {
        updateStatus("pending");
        return;
      }

      if (existing) {
        const { error } = await supabase
          .from("CommunityJoinRequest")
          .update({
            status: "pending",
          })
          .eq("requestID", existing.requestID)
          .eq("userID", userID);

        if (error) {
          throw error;
        }
      } else {
        const { error } = await supabase
          .from("CommunityJoinRequest")
          .insert({
            communityID,
            userID,
            status: "pending",
          });

        if (error) {
          throw error;
        }
      }

      updateStatus("pending");
    } catch (error) {
      Alert.alert(
        "Unable to Request Access",
        getErrorMessage(
          error,
          "Unable to request membership."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Leave Community
  // ==================================================

  async function handleLeave() {
    if (busy || status !== "joined") {
      return;
    }

    setBusy(true);

    try {
      const userID = await getUserID();

      const {
        data,
        error,
      } = await supabase
        .from("CommunityMember")
        .delete()
        .eq("communityID", communityID)
        .eq("userID", userID)
        .select("userID");

      if (error) {
        throw error;
      }

      if (!data?.length) {
        throw new Error(
          "Membership could not be removed."
        );
      }

      updateStatus("notJoined");
      setShowLeaveModal(false);
    } catch (error) {
      Alert.alert(
        "Unable to Leave",
        getErrorMessage(
          error,
          "Unable to leave this community."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Redeem Invite Code
  // ==================================================

  async function handleRedeemInvite() {
    const code = inviteCode.trim();

    if (
      busy ||
      !code ||
      !isPublished ||
      !allowInviteCodes
    ) {
      return;
    }

    setBusy(true);
    setInviteError("");

    try {
      await getUserID();

      const { error } = await supabase.rpc(
        "redeem_community_invite",
        {
          p_community_id: communityID,
          p_code: code,
        }
      );

      if (error) {
        throw error;
      }

      updateStatus("joined");
      setInviteCode("");
      setShowInviteModal(false);
    } catch (error) {
      setInviteError(
        getErrorMessage(
          error,
          "Invalid or expired invitation code."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Button Action
  // ==================================================

  function handlePress() {
    if (
      busy ||
      status === "loading" ||
      status === "owner" ||
      status === "pending"
    ) {
      return;
    }

    if (status === "loggedOut") {
      router.push("/login_sign_up/login");
      return;
    }

    if (status === "joined") {
      setShowLeaveModal(true);
      return;
    }

    if (!isPublished) {
      return;
    }

    if (isPublic) {
      void handleJoin();
      return;
    }

    if (allowJoinRequests) {
      void handleRequestJoin();
      return;
    }

    if (allowInviteCodes) {
      setShowInviteModal(true);
    }
  }

  // ==================================================
  // Button Label
  // ==================================================

  let label = "Join";

  if (status === "loading") {
    label = "Loading...";
  } else if (status === "owner") {
    label = "Owner";
  } else if (status === "joined") {
    label = "Joined";
  } else if (status === "pending") {
    label = "Pending";
  } else if (status === "loggedOut") {
    label = "Log In";
  } else if (!isPublished) {
    label = "Draft";
  } else if (!isPublic) {
    if (allowJoinRequests) {
      label = "Request to Join";
    } else if (allowInviteCodes) {
      label = "Enter Code";
    } else {
      label = "Closed";
    }
  }

  const solid =
    status === "owner" ||
    status === "joined";

  const disabled =
    busy ||
    !isPublished ||
    status === "loading" ||
    status === "owner" ||
    status === "pending" ||
    (
      status === "notJoined" &&
      !isPublic &&
      !allowJoinRequests &&
      !allowInviteCodes
    );

  // ==================================================
  // Render
  // ==================================================

  return (
    <>
      {/* ========================================
          Join Button
      ======================================== */}

      <Pressable
        onPress={handlePress}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.button,
          compact && styles.compactButton,
          solid && styles.solidButton,
          disabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        {busy || status === "loading" ? (
          <ActivityIndicator
            size="small"
            color={
              solid ? "#FFFFFF" : "#476F41"
            }
          />
        ) : (
          <Text
            numberOfLines={1}
            style={[
              styles.buttonText,
              compact && styles.compactText,
              solid && styles.solidText,
            ]}
          >
            {label}
          </Text>
        )}
      </Pressable>

      {/* ========================================
          Invite Code Modal
      ======================================== */}

      <Modal
        visible={showInviteModal}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setShowInviteModal(false)
        }
      >
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>
              Enter Invitation Code
            </Text>

            <Text style={styles.description}>
              Enter a code to join {communityTitle}.
            </Text>

            <TextInput
              style={styles.input}
              value={inviteCode}
              onChangeText={setInviteCode}
              placeholder="Invitation code"
              placeholderTextColor="#8D97A6"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
            />

            {!!inviteError && (
              <Text style={styles.error}>
                {inviteError}
              </Text>
            )}

            <View style={styles.actions}>
              <Pressable
                style={styles.cancelButton}
                disabled={busy}
                onPress={() =>
                  setShowInviteModal(false)
                }
              >
                <Text style={styles.cancelText}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={styles.confirmButton}
                disabled={busy || !inviteCode.trim()}
                onPress={() =>
                  void handleRedeemInvite()
                }
              >
                <Text style={styles.confirmText}>
                  {busy ? "Joining..." : "Join"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================
          Leave Confirmation
      ======================================== */}

      <Modal
        visible={showLeaveModal}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setShowLeaveModal(false)
        }
      >
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>
              Leave Community?
            </Text>

            <Text style={styles.description}>
              Are you sure you want to leave{" "}
              {communityTitle}?
            </Text>

            <View style={styles.actions}>
              <Pressable
                style={styles.cancelButton}
                disabled={busy}
                onPress={() =>
                  setShowLeaveModal(false)
                }
              >
                <Text style={styles.cancelText}>
                  Keep Membership
                </Text>
              </Pressable>

              <Pressable
                style={styles.leaveButton}
                disabled={busy}
                onPress={() =>
                  void handleLeave()
                }
              >
                <Text style={styles.confirmText}>
                  {busy ? "Leaving..." : "Leave"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  button: {
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1.5,
    borderColor: "#476F41",
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },

  compactButton: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },

  buttonText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "800",
  },

  compactText: {
    fontSize: 11,
  },

  solidButton: {
    backgroundColor: "#476F41",
  },

  solidText: {
    color: "#FFFFFF",
  },

  disabled: {
    opacity: 0.65,
  },

  pressed: {
    opacity: 0.75,
  },

  overlay: {
    flex: 1,
    backgroundColor: "rgba(22,35,25,0.6)",
    justifyContent: "center",
    paddingHorizontal: 22,
  },

  modal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 22,
    gap: 18,
  },

  modalTitle: {
    color: "#203326",
    fontSize: 21,
    fontWeight: "800",
  },

  description: {
    color: "#63715F",
    fontSize: 14,
    lineHeight: 22,
  },

  input: {
    height: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#CAD9C8",
    borderRadius: 9,
    color: "#203326",
    fontSize: 15,
  },

  error: {
    color: "#B42318",
    fontSize: 13,
  },

  actions: {
    flexDirection: "row",
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderColor: "#8FB28A",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  cancelText: {
    color: "#476F41",
    fontSize: 12,
    fontWeight: "800",
  },

  confirmButton: {
    flex: 1,
    minHeight: 42,
    backgroundColor: "#476F41",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  leaveButton: {
    flex: 1,
    minHeight: 42,
    backgroundColor: "#B42318",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  confirmText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
});
