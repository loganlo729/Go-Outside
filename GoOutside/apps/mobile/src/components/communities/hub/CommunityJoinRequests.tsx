
import React, {
  useCallback,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useFocusEffect } from "expo-router";

import { Ionicons } from "@expo/vector-icons";

// ==================================================
// Supabase
// ==================================================

import { supabase } from "../../../lib/supabase";

// ==================================================
// Types
// ==================================================

type JoinRequest = {
  requestID: string;
  communityID: string;
  userID: string;
  status: string;
  requestedAt: string | null;
};

type RequestWithProfile = JoinRequest & {
  displayName: string;
};

type RequestAction = "approve" | "reject";

type Props = {
  communityID: string;
  ownerID: string;
  isOwner: boolean;
  onRequestsChange?: () => void;
};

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
  value: string | null
): string {
  if (!value) {
    return "Date unavailable";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ==================================================
// Community Join Requests
// ==================================================

export default function CommunityJoinRequests({
  communityID,
  ownerID,
  isOwner,
  onRequestsChange,
}: Props) {
  // ==================================================
  // State
  // ==================================================

  const [requests, setRequests] =
    useState<RequestWithProfile[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [processingID, setProcessingID] =
    useState<string | null>(null);

  const [pendingAction, setPendingAction] =
    useState<{
      request: RequestWithProfile;
      action: RequestAction;
    } | null>(null);

  const processingRef = useRef(false);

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
          "Only the community owner can manage membership requests."
        );
      }

      return user.id;
    },
    [isOwner, ownerID]
  );

  // ==================================================
  // Fetch Pending Requests
  // ==================================================

  const fetchRequests = useCallback(
    async (): Promise<RequestWithProfile[]> => {
      await verifyOwner();

      // ----------------------------------------------
      // Load Pending Requests
      // ----------------------------------------------

      const {
        data: requestData,
        error: requestError,
      } = await supabase
        .from("CommunityJoinRequest")
        .select(
          "requestID, communityID, userID, status, requestedAt"
        )
        .eq("communityID", communityID)
        .eq("status", "pending")
        .order("requestedAt", {
          ascending: true,
        });

      if (requestError) {
        throw requestError;
      }

      const records =
        (requestData ?? []) as JoinRequest[];

      if (records.length === 0) {
        return [];
      }

      // ----------------------------------------------
      // Load Profile Display Names
      // ----------------------------------------------

      const userIDs = Array.from(
        new Set(
          records.map(
            (request) => request.userID
          )
        )
      );

      const {
        data: profileData,
        error: profileError,
      } = await supabase
        .from("Profile")
        .select("userID, displayName")
        .in("userID", userIDs);

      if (profileError) {
        throw profileError;
      }

      const profileMap = new Map<
        string,
        string
      >();

      for (const profile of profileData ?? []) {
        profileMap.set(
          profile.userID,
          profile.displayName || "Unknown User"
        );
      }

      // ----------------------------------------------
      // Combine Requests and Profiles
      // ----------------------------------------------

      return records.map((request) => ({
        ...request,
        displayName:
          profileMap.get(request.userID) ||
          "Unknown User",
      }));
    },
    [communityID, verifyOwner]
  );

  // ==================================================
  // Load Requests
  // ==================================================

  const load = useCallback(async () => {
    if (!isOwner) {
      setRequests([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setError("");

    try {
      const records =
        await fetchRequests();

      setRequests(records);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to load join requests."
        )
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchRequests, isOwner]);

  // ==================================================
  // Refresh When Screen Gains Focus
  // ==================================================

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load])
  );

  // ==================================================
  // Manual Refresh
  // ==================================================

  async function handleRefresh() {
    if (refreshing || processingRef.current) {
      return;
    }

    setRefreshing(true);
    await load();
  }

  // ==================================================
  // Open Confirmation
  // ==================================================

  function confirmAction(
    request: RequestWithProfile,
    action: RequestAction
  ) {
    if (
      processingRef.current ||
      !isOwner
    ) {
      return;
    }

    setPendingAction({
      request,
      action,
    });
  }

  // ==================================================
  // Process Join Request
  // ==================================================

  async function handleProcessRequest() {
    if (
      !pendingAction ||
      processingRef.current ||
      !isOwner
    ) {
      return;
    }

    const {
      request,
      action,
    } = pendingAction;

    processingRef.current = true;

    setProcessingID(request.requestID);
    setError("");

    try {
      await verifyOwner();

      // ----------------------------------------------
      // Atomic Server-Side Approval / Rejection
      // ----------------------------------------------

      const {
        error: rpcError,
      } = await supabase.rpc(
        "process_community_join_request",
        {
          p_request_id: request.requestID,
          p_action: action,
        }
      );

      if (rpcError) {
        throw rpcError;
      }

      // ----------------------------------------------
      // Update Local State
      // ----------------------------------------------

      setRequests((previous) =>
        previous.filter(
          (item) =>
            item.requestID !== request.requestID
        )
      );

      setPendingAction(null);

      onRequestsChange?.();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          `Unable to ${action} this request.`
        )
      );

      setPendingAction(null);
    } finally {
      processingRef.current = false;
      setProcessingID(null);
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
            Join Requests
          </Text>

          <Text style={styles.subtitle}>
            Review requests to join your community.
          </Text>
        </View>

        <Pressable
          style={styles.refreshButton}
          onPress={() =>
            void handleRefresh()
          }
          disabled={
            refreshing ||
            processingID !== null
          }
          accessibilityRole="button"
          accessibilityLabel="Refresh join requests"
        >
          {refreshing ? (
            <ActivityIndicator
              size="small"
              color="#476F41"
            />
          ) : (
            <Ionicons
              name="refresh"
              size={19}
              color="#476F41"
            />
          )}
        </Pressable>
      </View>

      {/* ========================================
          Pending Request Count
      ======================================== */}

      {!loading && (
        <View style={styles.countRow}>
          <Text style={styles.countText}>
            {requests.length} Pending{" "}
            {requests.length === 1
              ? "Request"
              : "Requests"}
          </Text>
        </View>
      )}

      {/* ========================================
          Errors
      ======================================== */}

      {!!error && (
        <Text style={styles.error}>
          {error}
        </Text>
      )}

      {/* ========================================
          Loading
      ======================================== */}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#476F41"
          />

          <Text style={styles.message}>
            Loading join requests...
          </Text>
        </View>
      ) : requests.length === 0 ? (
        // ========================================
        // Empty State
        // ========================================

        <View style={styles.emptyState}>
          <Ionicons
            name="people-outline"
            size={32}
            color="#789576"
          />

          <Text style={styles.emptyTitle}>
            No Pending Requests
          </Text>

          <Text style={styles.message}>
            New membership requests will
            appear here.
          </Text>
        </View>
      ) : (
        // ========================================
        // Pending Requests
        // ========================================

        <View style={styles.requestList}>
          {requests.map((request) => {
            const isProcessing =
              processingID === request.requestID;

            return (
              <View
                key={request.requestID}
                style={styles.requestCard}
              >
                {/* User Information */}

                <View style={styles.userRow}>
                  <View style={styles.avatar}>
                    <Ionicons
                      name="person"
                      size={21}
                      color="#476F41"
                    />
                  </View>

                  <View style={styles.userInfo}>
                    <Text
                      style={styles.userName}
                      numberOfLines={2}
                    >
                      {request.displayName}
                    </Text>

                    <Text style={styles.requestDate}>
                      Requested{" "}
                      {formatDate(
                        request.requestedAt
                      )}
                    </Text>
                  </View>
                </View>

                {/* Actions */}

                <View style={styles.actions}>
                  <Pressable
                    style={[
                      styles.rejectButton,
                      isProcessing &&
                        styles.disabled,
                    ]}
                    disabled={
                      processingID !== null
                    }
                    onPress={() =>
                      confirmAction(
                        request,
                        "reject"
                      )
                    }
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={17}
                      color="#B42318"
                    />

                    <Text style={styles.rejectText}>
                      Reject
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.approveButton,
                      isProcessing &&
                        styles.disabled,
                    ]}
                    disabled={
                      processingID !== null
                    }
                    onPress={() =>
                      confirmAction(
                        request,
                        "approve"
                      )
                    }
                    accessibilityRole="button"
                  >
                    {isProcessing ? (
                      <ActivityIndicator
                        size="small"
                        color="#FFFFFF"
                      />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={17}
                          color="#FFFFFF"
                        />

                        <Text style={styles.approveText}>
                          Approve
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* ========================================
          Confirmation Modal
      ======================================== */}

      <Modal
        visible={pendingAction !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!processingRef.current) {
            setPendingAction(null);
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {/* Title */}

            <Text style={styles.modalTitle}>
              {pendingAction?.action === "approve"
                ? "Approve Request?"
                : "Reject Request?"}
            </Text>

            {/* Description */}

            <Text style={styles.modalDescription}>
              {pendingAction?.action === "approve"
                ? `Approve ${pendingAction.request.displayName} to join this community?`
                : `Reject the membership request from ${pendingAction?.request.displayName ?? "this user"}?`}
            </Text>

            {/* Explanation */}

            {pendingAction?.action ===
              "approve" && (
              <Text style={styles.modalNote}>
                This user will become a community
                member and gain access to
                member-only content.
              </Text>
            )}

            {/* Actions */}

            <View style={styles.modalActions}>
              <Pressable
                style={styles.cancelButton}
                onPress={() =>
                  setPendingAction(null)
                }
                disabled={
                  processingID !== null
                }
              >
                <Text style={styles.cancelText}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={[
                  styles.confirmButton,
                  pendingAction?.action === "reject" &&
                    styles.confirmRejectButton,
                ]}
                onPress={() =>
                  void handleProcessRequest()
                }
                disabled={
                  processingID !== null
                }
              >
                {processingID ? (
                  <ActivityIndicator
                    color="#FFFFFF"
                    size="small"
                  />
                ) : (
                  <Text style={styles.confirmText}>
                    {pendingAction?.action === "approve"
                      ? "Approve"
                      : "Reject"}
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
  // ==================================================
  // Container
  // ==================================================

  container: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE6D8",
    borderRadius: 12,
    padding: 17,
    gap: 16,
  },

  // ==================================================
  // Header
  // ==================================================

  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },

  headerText: {
    flex: 1,
  },

  heading: {
    color: "#203326",
    fontSize: 19,
    fontWeight: "800",
  },

  subtitle: {
    color: "#63715F",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
  },

  refreshButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#CAD9C8",
    borderRadius: 9,
  },

  // ==================================================
  // Request Count
  // ==================================================

  countRow: {
    alignSelf: "flex-start",
    backgroundColor: "#E5F1E3",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },

  countText: {
    color: "#476F41",
    fontSize: 12,
    fontWeight: "800",
  },

  // ==================================================
  // Request List
  // ==================================================

  requestList: {
    gap: 12,
  },

  requestCard: {
    padding: 15,
    backgroundColor: "#F9FBF7",
    borderWidth: 1,
    borderColor: "#DFE8DC",
    borderRadius: 11,
    gap: 16,
  },

  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  avatar: {
    width: 43,
    height: 43,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "#E5F1E3",
  },

  userInfo: {
    flex: 1,
    gap: 4,
  },

  userName: {
    color: "#203326",
    fontSize: 15,
    fontWeight: "800",
  },

  requestDate: {
    color: "#718079",
    fontSize: 12,
  },

  // ==================================================
  // Actions
  // ==================================================

  actions: {
    flexDirection: "row",
    gap: 10,
  },

  approveButton: {
    flex: 1,
    minHeight: 43,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#476F41",
    borderRadius: 9,
  },

  approveText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  rejectButton: {
    flex: 1,
    minHeight: 43,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9B4AE",
    borderRadius: 9,
  },

  rejectText: {
    color: "#B42318",
    fontSize: 13,
    fontWeight: "800",
  },

  disabled: {
    opacity: 0.55,
  },

  // ==================================================
  // Feedback
  // ==================================================

  center: {
    alignItems: "center",
    paddingVertical: 30,
    gap: 12,
  },

  emptyState: {
    alignItems: "center",
    paddingVertical: 30,
    paddingHorizontal: 15,
    gap: 10,
  },

  emptyTitle: {
    color: "#203326",
    fontSize: 16,
    fontWeight: "800",
  },

  message: {
    color: "#63715F",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },

  error: {
    color: "#B42318",
    fontSize: 13,
    lineHeight: 20,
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
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 22,
    gap: 16,
  },

  modalTitle: {
    color: "#203326",
    fontSize: 21,
    fontWeight: "800",
  },

  modalDescription: {
    color: "#526854",
    fontSize: 14,
    lineHeight: 22,
  },

  modalNote: {
    color: "#718079",
    fontSize: 12,
    lineHeight: 19,
  },

  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },

  cancelButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#CAD9C8",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  cancelText: {
    color: "#476F41",
    fontSize: 13,
    fontWeight: "800",
  },

  confirmButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: "#476F41",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  confirmRejectButton: {
    backgroundColor: "#B42318",
  },

  confirmText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});
