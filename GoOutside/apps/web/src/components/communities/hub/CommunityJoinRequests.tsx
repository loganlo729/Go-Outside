
"use client";

// ==================================================
// Imports
// ==================================================

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import { getSupabaseClient } from "../../../lib/supabase/client";

import styles from "./CommunityJoinRequests.module.css";

// ==================================================
// Types
// ==================================================

type CommunityJoinRequestRecord = {
  requestID: string;
  communityID: string;
  userID: string;
  status: string;
  requestedAt: string | null;
};

type JoinRequestWithProfile =
  CommunityJoinRequestRecord & {
    applicantName: string;
  };

type RequestAction = "approve" | "reject";

type Props = {
  communityID: string;
  ownerID: string;
};

// ==================================================
// Formatting
// ==================================================

function formatRequestDate(
  value: string | null
): string {
  if (!value) {
    return "Unknown date";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ==================================================
// Component
// ==================================================

export default function CommunityJoinRequests({
  communityID,
  ownerID,
}: Props) {
  // ==================================================
  // State
  // ==================================================

  const [requests, setRequests] =
    useState<JoinRequestWithProfile[]>([]);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [processingID, setProcessingID] =
    useState<string | null>(null);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [isOwner, setIsOwner] = useState(false);

  // ==================================================
  // Load Pending Join Requests
  // ==================================================

  const loadRequests = useCallback(
    async () => {
      const supabase = getSupabaseClient();

      // ----------------------------------------
      // Verify Current User
      // ----------------------------------------

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (!user || user.id !== ownerID) {
        return {
          isOwner: false,
          requests: [] as JoinRequestWithProfile[],
        };
      }

      // ----------------------------------------
      // Retrieve Pending Requests
      // ----------------------------------------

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
        (requestData ?? []) as CommunityJoinRequestRecord[];

      // ----------------------------------------
      // Retrieve Applicant Profiles
      // ----------------------------------------

      const userIDs = Array.from(
        new Set(
          records.map((request) => request.userID)
        )
      );

      const profileNames = new Map<string, string>();

      if (userIDs.length > 0) {
        const {
          data: profiles,
          error: profileError,
        } = await supabase
          .from("Profile")
          .select("userID, displayName")
          .in("userID", userIDs);

        if (profileError) {
          console.error(
            "Unable to load applicant profiles:",
            profileError
          );
        } else {
          for (const profile of profiles ?? []) {
            profileNames.set(
              profile.userID,
              profile.displayName || "Unknown User"
            );
          }
        }
      }

      // ----------------------------------------
      // Combine Requests and Profiles
      // ----------------------------------------

      const enriched = records.map((request) => ({
        ...request,
        applicantName:
          profileNames.get(request.userID) ??
          "Unknown User",
      }));

      return {
        isOwner: true,
        requests: enriched,
      };
    },
    [communityID, ownerID]
  );

  // ==================================================
  // Refresh Requests
  // ==================================================

  const refreshRequests = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const result = await loadRequests();

        setIsOwner(result.isOwner);
        setRequests(result.requests);
      } catch (loadError) {
        console.error(
          "Unable to load join requests:",
          loadError
        );

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load join requests."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [loadRequests]
  );

  // ==================================================
  // Initial Load
  // ==================================================

  useEffect(() => {
    void refreshRequests();
  }, [refreshRequests]);

  // ==================================================
  // Approve or Reject Request
  // ==================================================

  async function handleRequestAction(
    requestID: string,
    action: RequestAction
  ) {
    if (
      processingID ||
      !isOwner
    ) {
      return;
    }

    setProcessingID(requestID);
    setError("");
    setSuccess("");

    try {
      const supabase = getSupabaseClient();

      // ----------------------------------------
      // Secure Database Function
      // ----------------------------------------

      const {
        error: actionError,
      } = await supabase.rpc(
        "process_community_join_request",
        {
          p_request_id: requestID,
          p_action: action,
        }
      );

      if (actionError) {
        throw actionError;
      }

      // ----------------------------------------
      // Remove Processed Request
      // ----------------------------------------

      setRequests((previous) =>
        previous.filter(
          (request) =>
            request.requestID !== requestID
        )
      );

      setSuccess(
        action === "approve"
          ? "Join request approved. The user is now a member."
          : "Join request rejected."
      );
    } catch (actionError) {
      console.error(
        "Unable to process join request:",
        actionError
      );

      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to process join request."
      );
    } finally {
      setProcessingID(null);
    }
  }

  // ==================================================
  // Render
  // ==================================================

  if (loading) {
    return (
      <section className={styles.container}>
        <h2 className={styles.heading}>
          Pending Join Requests
        </h2>

        <p className={styles.message}>
          Loading join requests...
        </p>
      </section>
    );
  }

  if (!isOwner) {
    return null;
  }

  return (
    <section className={styles.container}>

      {/* ========================================
          Section Header
      ======================================== */}

      <div className={styles.header}>
        <div>
          <h2 className={styles.heading}>
            Pending Join Requests
          </h2>

          <p className={styles.subtitle}>
            Review people requesting access
            to this community.
          </p>
        </div>

        <button
          type="button"
          className={styles.refreshButton}
          onClick={() =>
            void refreshRequests(true)
          }
          disabled={
            refreshing || processingID !== null
          }
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* ========================================
          Feedback
      ======================================== */}

      {error && (
        <p
          role="alert"
          className={styles.error}
        >
          {error}
        </p>
      )}

      {success && (
        <p
          role="status"
          className={styles.success}
        >
          {success}
        </p>
      )}

      {/* ========================================
          No Pending Requests
      ======================================== */}

      {requests.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>
            No Pending Requests
          </p>

          <p className={styles.emptyDescription}>
            New requests to join your community
            will appear here.
          </p>
        </div>
      ) : (
        /* ========================================
            Request List
        ======================================== */

        <div className={styles.requestList}>
          {requests.map((request) => {
            const isProcessing =
              processingID === request.requestID;

            return (
              <div
                key={request.requestID}
                className={styles.requestCard}
              >

                {/* --------------------------------
                    Applicant Information
                -------------------------------- */}

                <div className={styles.requestInfo}>
                  <div className={styles.avatar}>
                    {request.applicantName
                      .charAt(0)
                      .toUpperCase()}
                  </div>

                  <div>
                    <h3 className={styles.applicantName}>
                      {request.applicantName}
                    </h3>

                    <p className={styles.requestDate}>
                      Requested{" "}
                      {formatRequestDate(
                        request.requestedAt
                      )}
                    </p>
                  </div>
                </div>

                {/* --------------------------------
                    Request Actions
                -------------------------------- */}

                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.rejectButton}
                    disabled={processingID !== null}
                    onClick={() =>
                      void handleRequestAction(
                        request.requestID,
                        "reject"
                      )
                    }
                  >
                    {isProcessing
                      ? "Processing..."
                      : "Reject"}
                  </button>

                  <button
                    type="button"
                    className={styles.approveButton}
                    disabled={processingID !== null}
                    onClick={() =>
                      void handleRequestAction(
                        request.requestID,
                        "approve"
                      )
                    }
                  >
                    {isProcessing
                      ? "Processing..."
                      : "Approve"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
