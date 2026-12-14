
import React, {
  useCallback,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";

// ==================================================
// Supabase
// ==================================================

import { supabase } from "../../../lib/supabase";

// ==================================================
// Types
// ==================================================

type CommunityInvite = {
  inviteID: string;
  communityID: string;
  createdBy: string;
  createdAt: string | null;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  isActive: boolean;
};

type Props = {
  communityID: string;
  ownerID: string;
  isOwner: boolean;
  onInvitesChange?: () => void;
};

type InviteStatus =
  | "active"
  | "deactivated"
  | "expired"
  | "exhausted";

// ==================================================
// Constants
// ==================================================

const DEFAULT_MAX_USES = 25;
const DEFAULT_EXPIRATION_DAYS = 30;

// ==================================================
// Helpers
// ==================================================

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
}

function formatDate(
  value: string | null | undefined
): string {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function extractInviteCode(
  data: unknown
): string {
  if (typeof data === "string") {
    return data.trim();
  }

  if (Array.isArray(data)) {
    return data.length
      ? extractInviteCode(data[0])
      : "";
  }

  if (data && typeof data === "object") {
    const record = data as Record<
      string,
      unknown
    >;

    for (const key of [
      "code",
      "invite_code",
      "inviteCode",
      "plain_code",
      "plainCode",
    ]) {
      const value = record[key];

      if (typeof value === "string") {
        return value.trim();
      }
    }
  }

  return "";
}

function getInviteStatus(
  invite: CommunityInvite
): InviteStatus {
  if (!invite.isActive) {
    return "deactivated";
  }

  if (
    invite.expiresAt &&
    new Date(invite.expiresAt).getTime() <=
      Date.now()
  ) {
    return "expired";
  }

  if (
    invite.maxUses !== null &&
    invite.useCount >= invite.maxUses
  ) {
    return "exhausted";
  }

  return "active";
}

// ==================================================
// Community Invitation Codes
// ==================================================

export default function CommunityInviteCodes({
  communityID,
  ownerID,
  isOwner,
  onInvitesChange,
}: Props) {
  // ==================================================
  // State
  // ==================================================

  const [invites, setInvites] =
    useState<CommunityInvite[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [generating, setGenerating] =
    useState(false);

  const [revokingID, setRevokingID] =
    useState<string | null>(null);

  const [generatedCode, setGeneratedCode] =
    useState("");

  const [copied, setCopied] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [inviteToRevoke, setInviteToRevoke] =
    useState<CommunityInvite | null>(null);

  const busyRef = useRef(false);

  // ==================================================
  // Verify Owner
  // ==================================================

  const verifyOwner = useCallback(
    async () => {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (
        !isOwner ||
        !user ||
        user.id !== ownerID
      ) {
        throw new Error(
          "Only the community owner can manage invitation codes."
        );
      }

      return user.id;
    },
    [isOwner, ownerID]
  );

  // ==================================================
  // Fetch Invitations
  // ==================================================

  const fetchInvites = useCallback(
    async (): Promise<CommunityInvite[]> => {
      await verifyOwner();

      const {
        data,
        error: queryError,
      } = await supabase
        .from("CommunityInvite")
        .select(
          "inviteID, communityID, createdBy, createdAt, expiresAt, maxUses, useCount, isActive"
        )
        .eq("communityID", communityID)
        .order("createdAt", {
          ascending: false,
        });

      if (queryError) {
        throw queryError;
      }

      return (data ?? []) as CommunityInvite[];
    },
    [communityID, verifyOwner]
  );

  // ==================================================
  // Load Invitations
  // ==================================================

  const loadInvites = useCallback(
    async () => {
      if (!isOwner) {
        setInvites([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setError("");

      try {
        const records =
          await fetchInvites();

        setInvites(records);
      } catch (err) {
        setError(
          getErrorMessage(
            err,
            "Unable to load invitations."
          )
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isOwner, fetchInvites]
  );

  // ==================================================
  // Load on Focus
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadInvites();

      return () => {
        // Plaintext codes are not retained
        // after leaving this screen.
        setGeneratedCode("");
        setCopied(false);
        setSuccess("");
      };
    }, [loadInvites])
  );

  // ==================================================
  // Refresh Invitations
  // ==================================================

  async function handleRefresh() {
    if (busyRef.current || refreshing) {
      return;
    }

    setRefreshing(true);
    await loadInvites();
  }

  // ==================================================
  // Generate Invitation Code
  // ==================================================

  async function handleGenerateCode() {
    if (
      !isOwner ||
      busyRef.current
    ) {
      return;
    }

    busyRef.current = true;

    setGenerating(true);
    setGeneratedCode("");
    setCopied(false);
    setError("");
    setSuccess("");

    try {
      await verifyOwner();

      // ----------------------------------------------
      // Fixed Settings
      // ----------------------------------------------

      const expiresAt = new Date(
        Date.now() +
          DEFAULT_EXPIRATION_DAYS *
            24 *
            60 *
            60 *
            1000
      ).toISOString();

      // ----------------------------------------------
      // Generate Code Through Supabase
      // ----------------------------------------------

      const {
        data,
        error: rpcError,
      } = await supabase.rpc(
        "create_community_invite",
        {
          p_community_id: communityID,
          p_max_uses: DEFAULT_MAX_USES,
          p_expires_at: expiresAt,
        }
      );

      if (rpcError) {
        throw rpcError;
      }

      // ----------------------------------------------
      // Extract Newly Generated Code
      // ----------------------------------------------

      const code = extractInviteCode(data);

      // ----------------------------------------------
      // Refresh Existing Invitations
      // ----------------------------------------------

      try {
        const updated = await fetchInvites();
        setInvites(updated);
      } catch (refreshError) {
        console.error(
          "Invitation created, but list refresh failed:",
          refreshError
        );
      }

      onInvitesChange?.();

      if (!code) {
        setError(
          "The invitation was created, but the server did not return a readable code."
        );

        return;
      }

      // ----------------------------------------------
      // Show Newly Generated Code
      // ----------------------------------------------

      setGeneratedCode(code);

      setSuccess(
        "Invitation code created. Copy it before closing this section."
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to generate invitation code."
        )
      );
    } finally {
      busyRef.current = false;
      setGenerating(false);
    }
  }

  // ==================================================
  // Copy Generated Code
  // ==================================================

  async function handleCopyCode() {
    if (!generatedCode) {
      return;
    }

    try {
      await Clipboard.setStringAsync(
        generatedCode
      );

      setCopied(true);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to copy invitation code."
        )
      );
    }
  }

  // ==================================================
  // Deactivate Invitation
  // ==================================================

  async function handleDeactivate() {
    if (
      !inviteToRevoke ||
      !isOwner ||
      busyRef.current
    ) {
      return;
    }

    const inviteID =
      inviteToRevoke.inviteID;

    busyRef.current = true;
    setRevokingID(inviteID);
    setError("");
    setSuccess("");

    try {
      await verifyOwner();

      const {
        error: rpcError,
      } = await supabase.rpc(
        "revoke_community_invite",
        {
          p_invite_id: inviteID,
        }
      );

      if (rpcError) {
        throw rpcError;
      }

      // ----------------------------------------------
      // Refresh Invitation List
      // ----------------------------------------------

      const updated = await fetchInvites();

      setInvites(updated);

      setInviteToRevoke(null);

      onInvitesChange?.();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to deactivate invitation."
        )
      );
    } finally {
      busyRef.current = false;
      setRevokingID(null);
    }
  }

  // ==================================================
  // Owner Restriction
  // ==================================================

  if (!isOwner) {
    return null;
  }

  // ==================================================
  // Render
  // ==================================================

  return (
    <View style={styles.container}>
      {/* ========================================
          Header
      ======================================== */}

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.heading}>
            Invitation Codes
          </Text>

          <Text style={styles.subtitle}>
            Generate and manage codes for
            people you want to invite.
          </Text>
        </View>

        {/* Generate Button */}

        <Pressable
          style={[
            styles.generateButton,
            generating && styles.disabled,
          ]}
          onPress={() =>
            void handleGenerateCode()
          }
          disabled={
            generating ||
            revokingID !== null
          }
          accessibilityRole="button"
        >
          {generating ? (
            <ActivityIndicator
              color="#FFFFFF"
              size="small"
            />
          ) : (
            <>
              <Ionicons
                name="add"
                size={17}
                color="#FFFFFF"
              />

              <Text style={styles.generateText}>
                Generate Code
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* ========================================
          Feedback
      ======================================== */}

      {!!error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {error}
          </Text>
        </View>
      )}

      {!!success && (
        <View style={styles.successBox}>
          <Text style={styles.successText}>
            {success}
          </Text>
        </View>
      )}

      {/* ========================================
          New Invitation Code
      ======================================== */}

      {!!generatedCode && (
        <View style={styles.newCodeCard}>
          <View style={styles.newCodeHeader}>
            <Text style={styles.newCodeTitle}>
              New Invitation Code
            </Text>

            <Pressable
              onPress={() => {
                setGeneratedCode("");
                setCopied(false);
                setSuccess("");
              }}
              accessibilityRole="button"
              accessibilityLabel="Close generated code"
            >
              <Ionicons
                name="close"
                size={21}
                color="#526854"
              />
            </Pressable>
          </View>

          <Text style={styles.newCodeDescription}>
            Copy this code now. It cannot be
            displayed again after you leave
            this page.
          </Text>

          {/* Code Display */}

          <View style={styles.codeBox}>
            <Text
              style={styles.codeText}
              selectable
            >
              {generatedCode}
            </Text>
          </View>

          {/* Copy Button */}

          <Pressable
            style={styles.copyButton}
            onPress={() =>
              void handleCopyCode()
            }
            accessibilityRole="button"
          >
            <Ionicons
              name={
                copied
                  ? "checkmark"
                  : "copy-outline"
              }
              size={17}
              color="#FFFFFF"
            />

            <Text style={styles.copyButtonText}>
              {copied
                ? "Copied"
                : "Copy Code"}
            </Text>
          </Pressable>
        </View>
      )}

      {/* ========================================
          Existing Invitations Header
      ======================================== */}

      <View style={styles.listHeader}>
        <Text style={styles.sectionHeading}>
          Existing Invitations
        </Text>

        <Pressable
          style={styles.refreshButton}
          onPress={() =>
            void handleRefresh()
          }
          disabled={
            refreshing ||
            generating ||
            revokingID !== null
          }
          accessibilityRole="button"
        >
          {refreshing ? (
            <ActivityIndicator
              color="#476F41"
              size="small"
            />
          ) : (
            <Text style={styles.refreshText}>
              Refresh
            </Text>
          )}
        </Pressable>
      </View>

      {/* ========================================
          Invitation List
      ======================================== */}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#476F41"
          />

          <Text style={styles.message}>
            Loading invitations...
          </Text>
        </View>
      ) : invites.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons
            name="ticket-outline"
            size={30}
            color="#789576"
          />

          <Text style={styles.emptyTitle}>
            No Existing Invitations
          </Text>

          <Text style={styles.message}>
            Generated invitation codes will
            appear here.
          </Text>
        </View>
      ) : (
        <View style={styles.invitationList}>
          {invites.map((invite) => {
            const status =
              getInviteStatus(invite);

            const isActive =
              status === "active";

            const statusLabel =
              status === "active"
                ? "Active"
                : status === "deactivated"
                ? "Deactivated"
                : status === "expired"
                ? "Expired"
                : "Used Up";

            const usageText =
              invite.maxUses === null
                ? `${invite.useCount} uses`
                : `${invite.useCount} / ${invite.maxUses} uses`;

            return (
              <View
                key={invite.inviteID}
                style={styles.invitationCard}
              >
                {/* Title / Status */}

                <View style={styles.invitationTop}>
                  <Text
                    style={styles.invitationTitle}
                  >
                    Invitation
                  </Text>

                  <View
                    style={[
                      styles.statusBadge,
                      !isActive &&
                        styles.inactiveBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        !isActive &&
                          styles.inactiveText,
                      ]}
                    >
                      {statusLabel}
                    </Text>
                  </View>
                </View>

                {/* Creation Date */}

                <Text style={styles.invitationDetail}>
                  Created{" "}
                  {formatDate(
                    invite.createdAt
                  )}
                </Text>

                {/* Expiration Date */}

                <Text style={styles.invitationDetail}>
                  Expires{" "}
                  {formatDate(
                    invite.expiresAt
                  )}
                </Text>

                {/* Usage */}

                <Text style={styles.invitationDetail}>
                  {usageText}
                </Text>

                {/* Deactivation */}

                {isActive && (
                  <Pressable
                    style={styles.deactivateButton}
                    onPress={() =>
                      setInviteToRevoke(invite)
                    }
                    disabled={
                      generating ||
                      revokingID !== null
                    }
                    accessibilityRole="button"
                  >
                    <Text
                      style={styles.deactivateText}
                    >
                      Deactivate
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* ========================================
          Deactivation Confirmation
      ======================================== */}

      <Modal
        visible={inviteToRevoke !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!busyRef.current) {
            setInviteToRevoke(null);
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Deactivate Invitation?
            </Text>

            <Text style={styles.modalDescription}>
              This invitation code will no
              longer allow new members to
              join the community.
            </Text>

            <Text style={styles.modalNote}>
              Existing members will not
              be affected.
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() =>
                  setInviteToRevoke(null)
                }
                disabled={revokingID !== null}
              >
                <Text style={styles.cancelText}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={styles.confirmButton}
                onPress={() =>
                  void handleDeactivate()
                }
                disabled={revokingID !== null}
              >
                {revokingID ? (
                  <ActivityIndicator
                    size="small"
                    color="#FFFFFF"
                  />
                ) : (
                  <Text
                    style={styles.confirmText}
                  >
                    Deactivate
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ==================================================
// Styles
// ==================================================

const styles = StyleSheet.create({
  container: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE6D8",
    borderRadius: 12,
    padding: 18,
    gap: 20,
  },

  // ==================================================
  // Header
  // ==================================================

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: 14,
  },

  headerText: {
    flex: 1,
    minWidth: 160,
    gap: 8,
  },

  heading: {
    color: "#365F34",
    fontSize: 23,
    fontWeight: "800",
  },

  subtitle: {
    color: "#718079",
    fontSize: 13,
    lineHeight: 20,
  },

  generateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 15,
    backgroundColor: "#476F41",
    borderRadius: 10,
  },

  generateText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  disabled: {
    opacity: 0.55,
  },

  // ==================================================
  // Feedback
  // ==================================================

  errorBox: {
    padding: 13,
    borderRadius: 9,
    backgroundColor: "#FFF0EF",
    borderWidth: 1,
    borderColor: "#E9B4AE",
  },

  errorText: {
    color: "#B42318",
    fontSize: 13,
    lineHeight: 20,
  },

  successBox: {
    padding: 13,
    borderRadius: 9,
    backgroundColor: "#EAF5EA",
    borderWidth: 1,
    borderColor: "#C8DCC5",
  },

  successText: {
    color: "#365F34",
    fontSize: 13,
    lineHeight: 20,
  },

  // ==================================================
  // Generated Code
  // ==================================================

  newCodeCard: {
    backgroundColor: "#F1F7EE",
    borderWidth: 1,
    borderColor: "#C8DCC5",
    borderRadius: 12,
    padding: 16,
    gap: 14,
  },

  newCodeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },

  newCodeTitle: {
    flex: 1,
    color: "#365F34",
    fontSize: 19,
    fontWeight: "800",
  },

  newCodeDescription: {
    color: "#63715F",
    fontSize: 13,
    lineHeight: 20,
  },

  codeBox: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CAD9C8",
    borderRadius: 9,
    padding: 15,
  },

  codeText: {
    color: "#203326",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
    textAlign: "center",
  },

  copyButton: {
    minHeight: 44,
    backgroundColor: "#476F41",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },

  copyButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  // ==================================================
  // Existing Invitations Header
  // ==================================================

  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 8,
  },

  sectionHeading: {
    flex: 1,
    color: "#203326",
    fontSize: 19,
    fontWeight: "800",
  },

  refreshButton: {
    minHeight: 39,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#8FB28A",
    alignItems: "center",
    justifyContent: "center",
  },

  refreshText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "700",
  },

  // ==================================================
  // Invitation List
  // ==================================================

  invitationList: {
    gap: 12,
  },

  invitationCard: {
    backgroundColor: "#F8FAF6",
    borderWidth: 1,
    borderColor: "#DFE8DC",
    borderRadius: 12,
    padding: 16,
    gap: 9,
  },

  invitationTop: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 5,
  },

  invitationTitle: {
    color: "#203326",
    fontSize: 17,
    fontWeight: "800",
  },

  statusBadge: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#DCEFE2",
  },

  statusText: {
    color: "#28735B",
    fontSize: 11,
    fontWeight: "800",
  },

  inactiveBadge: {
    backgroundColor: "#E8E9E6",
  },

  inactiveText: {
    color: "#667067",
  },

  invitationDetail: {
    color: "#718079",
    fontSize: 13,
    lineHeight: 19,
  },

  deactivateButton: {
    alignSelf: "flex-start",
    marginTop: 9,
    borderWidth: 1,
    borderColor: "#D96F66",
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },

  deactivateText: {
    color: "#B42318",
    fontSize: 13,
    fontWeight: "800",
  },

  // ==================================================
  // Empty / Loading
  // ==================================================

  center: {
    alignItems: "center",
    paddingVertical: 30,
    gap: 12,
  },

  emptyState: {
    alignItems: "center",
    paddingVertical: 30,
    gap: 12,
  },

  emptyTitle: {
    color: "#203326",
    fontSize: 16,
    fontWeight: "800",
  },

  message: {
    color: "#718079",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },

  // ==================================================
  // Confirmation Modal
  // ==================================================

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    paddingHorizontal: 22,
  },

  modalCard: {
    padding: 22,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    gap: 15,
  },

  modalTitle: {
    color: "#203326",
    fontSize: 20,
    fontWeight: "800",
  },

  modalDescription: {
    color: "#526854",
    fontSize: 14,
    lineHeight: 21,
  },

  modalNote: {
    color: "#718079",
    fontSize: 12,
    lineHeight: 19,
  },

  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },

  cancelButton: {
    flex: 1,
    minHeight: 43,
    borderWidth: 1,
    borderColor: "#CAD9C8",
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },

  cancelText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "800",
  },

  confirmButton: {
    flex: 1,
    minHeight: 43,
    backgroundColor: "#B42318",
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },

  confirmText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});
