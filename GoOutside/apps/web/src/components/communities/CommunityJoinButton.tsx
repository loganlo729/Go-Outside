
"use client";

// ==================================================
// Imports
// ==================================================

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";

import { createPortal } from "react-dom";

import { useRouter } from "next/navigation";

import { getSupabaseClient } from "../../lib/supabase/client";

import type {
  CommunityRecord,
} from "../../types/community";

import styles from "./CommunityJoinButton.module.css";

// ==================================================
// Types
// ==================================================

type MembershipStatus =
  | "loading"
  | "loggedOut"
  | "owner"
  | "notJoined"
  | "pending"
  | "joined";

type ModalType = "invite" | "leave" | null;

type Props = {
  community: CommunityRecord;
};

// ==================================================
// Community Join Button
// ==================================================

export default function CommunityJoinButton({
  community,
}: Props) {
  const router = useRouter();

  // --------------------------------------------------
  // State
  // --------------------------------------------------

  const [status, setStatus] =
    useState<MembershipStatus>("loading");

  const [viewerID, setViewerID] =
    useState<string | null>(null);

  const [modal, setModal] =
    useState<ModalType>(null);

  const [inviteCode, setInviteCode] =
    useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // --------------------------------------------------
  // Community Settings
  // --------------------------------------------------

  const isPublic =
    community.accessType === "public";

  const isRequestOnly =
    !isPublic && community.allowJoinRequests;

  const isInviteOnly =
    !isPublic && community.allowInviteCodes;

  // ==================================================
  // Stop Card Navigation
  // ==================================================

  function stopCardNavigation(
    event: MouseEvent<HTMLElement>
  ) {
    event.preventDefault();
    event.stopPropagation();
  }

  // ==================================================
  // Load Membership Status
  // ==================================================

  const loadMembership = useCallback(
    async (userID: string | null) => {
      if (!userID) {
        setStatus("loggedOut");
        return;
      }

      if (userID === community.ownerID) {
        setStatus("owner");
        return;
      }

      const supabase = getSupabaseClient();

      try {
        // ----------------------------------------
        // Check Existing Membership
        // ----------------------------------------

        const {
          data: membership,
          error: membershipError,
        } = await supabase
          .from("CommunityMember")
          .select("userID")
          .eq("communityID", community.communityID)
          .eq("userID", userID)
          .maybeSingle();

        if (membershipError) {
          throw membershipError;
        }

        if (membership) {
          setStatus("joined");
          return;
        }

        // ----------------------------------------
        // Check Pending Join Request
        // ----------------------------------------

        const {
          data: request,
          error: requestError,
        } = await supabase
          .from("CommunityJoinRequest")
          .select("requestID")
          .eq("communityID", community.communityID)
          .eq("userID", userID)
          .eq("status", "pending")
          .limit(1)
          .maybeSingle();

        if (requestError) {
          throw requestError;
        }

        setStatus(
          request ? "pending" : "notJoined"
        );
      } catch (loadError) {
        console.error(
          "Unable to load membership:",
          loadError
        );

        setError("Unable to load membership status.");
        setStatus("notJoined");
      }
    },
    [community.communityID, community.ownerID]
  );

  // ==================================================
  // Authentication
  // ==================================================

  useEffect(() => {
    let active = true;

    const supabase = getSupabaseClient();

    async function initialize() {
      setStatus("loading");

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (!active) return;

      if (sessionError || !session) {
        setViewerID(null);
        setStatus("loggedOut");
        return;
      }

      const userID = session.user.id;

      setViewerID(userID);
      await loadMembership(userID);
    }

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;

        const userID =
          session?.user?.id ?? null;

        setViewerID(userID);
        void loadMembership(userID);
      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadMembership]);

  // ==================================================
  // Close Modal
  // ==================================================

  function closeModal() {
    if (busy) return;

    setModal(null);
    setInviteCode("");
    setError("");
  }

  // ==================================================
  // Join Public Community
  // ==================================================

  async function joinPublicCommunity() {
    if (!viewerID || busy) return;

    setBusy(true);
    setError("");

    try {
      const supabase = getSupabaseClient();

      const {
        error: joinError,
      } = await supabase
        .from("CommunityMember")
        .insert({
          communityID: community.communityID,
          userID: viewerID,
        });

      if (joinError) {
        // A duplicate membership means the user
        // is already joined.
        if (joinError.code !== "23505") {
          throw joinError;
        }
      }

      await loadMembership(viewerID);
    } catch (joinError) {
      console.error(
        "Unable to join community:",
        joinError
      );

      setError(
        joinError instanceof Error
          ? joinError.message
          : "Unable to join community."
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Request to Join Private Community
  // ==================================================

  async function requestToJoin() {
    if (!viewerID || busy) return;

    setBusy(true);
    setError("");

    try {
      const supabase = getSupabaseClient();

      const {
        error: requestError,
      } = await supabase
        .from("CommunityJoinRequest")
        .insert({
          communityID: community.communityID,
          userID: viewerID,
          status: "pending",
        });

      if (requestError) {
        // If the existing request is already
        // pending, re-read the current status.
        if (requestError.code !== "23505") {
          throw requestError;
        }
      }

      await loadMembership(viewerID);
    } catch (requestError) {
      console.error(
        "Unable to request membership:",
        requestError
      );

      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to request membership."
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Redeem Invitation Code
  // ==================================================

  async function redeemInvite(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!viewerID || busy) return;

    const code = inviteCode.trim();

    if (!code) {
      setError("Please enter an invitation code.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const supabase = getSupabaseClient();

      // Calls the secure database function
      // defined in Step 5 below.

      const {
        error: redeemError,
      } = await supabase.rpc(
        "redeem_community_invite",
        {
          p_community_id: community.communityID,
          p_code: code,
        }
      );

      if (redeemError) {
        throw redeemError;
      }

      setModal(null);
      setInviteCode("");

      await loadMembership(viewerID);
    } catch (redeemError) {
      console.error(
        "Unable to redeem invitation:",
        redeemError
      );

      setError(
        redeemError instanceof Error
          ? redeemError.message
          : "Invalid or expired invitation code."
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Leave Community
  // ==================================================

  async function leaveCommunity() {
    if (!viewerID || busy) return;

    setBusy(true);
    setError("");

    try {
      const supabase = getSupabaseClient();

      const {
        error: leaveError,
      } = await supabase
        .from("CommunityMember")
        .delete()
        .eq("communityID", community.communityID)
        .eq("userID", viewerID);

      if (leaveError) {
        throw leaveError;
      }

      setModal(null);
      await loadMembership(viewerID);
    } catch (leaveError) {
      console.error(
        "Unable to leave community:",
        leaveError
      );

      setError(
        leaveError instanceof Error
          ? leaveError.message
          : "Unable to leave community."
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Main Button Handler
  // ==================================================

  function handleAction(
    event: MouseEvent<HTMLButtonElement>
  ) {
    stopCardNavigation(event);
    setError("");

    if (busy || status === "loading") {
      return;
    }

    if (status === "loggedOut") {
      router.push("/login");
      return;
    }

    if (status === "joined") {
      setModal("leave");
      return;
    }

    if (
      status === "owner" ||
      status === "pending"
    ) {
      return;
    }

    if (isPublic) {
      void joinPublicCommunity();
      return;
    }

    if (isRequestOnly) {
      void requestToJoin();
      return;
    }

    if (isInviteOnly) {
      setModal("invite");
    }
  }

  // ==================================================
  // Button Label
  // ==================================================

  function getButtonLabel(): string {
    if (busy) return "Processing...";

    switch (status) {
      case "loading":
        return "Loading...";

      case "owner":
        return "Owner";

      case "joined":
        return "Joined";

      case "pending":
        return "Pending";

      case "loggedOut":
        return isPublic
          ? "Join"
          : isRequestOnly
            ? "Request to Join"
            : "Enter Code";

      case "notJoined":
        if (isPublic) return "Join";

        if (isRequestOnly) {
          return "Request to Join";
        }

        return isInviteOnly
          ? "Enter Code"
          : "Unavailable";
    }
  }

  const buttonDisabled =
    busy ||
    status === "loading" ||
    status === "owner" ||
    status === "pending" ||
    (
      status === "notJoined" &&
      !isPublic &&
      !isRequestOnly &&
      !isInviteOnly
    );

  // ==================================================
  // Render
  // ==================================================

  return (
    <div
      className={styles.wrapper}
      onClick={(event) => {
        event.stopPropagation();
      }}
    >
      {/* ----------------------------------------
          Main Membership Button
      ---------------------------------------- */}

      <button
        type="button"
        className={`${styles.joinButton} ${
          status === "joined" || status === "owner"
            ? styles.joinedButton
            : ""
        }`}
        onClick={handleAction}
        disabled={buttonDisabled}
      >
        {getButtonLabel()}
      </button>

      {/* ----------------------------------------
          Inline Error
      ---------------------------------------- */}

      {error && !modal && (
        <p
          role="alert"
          className={styles.error}
        >
          {error}
        </p>
      )}

      {/* ========================================
          Dialogs
      ======================================== */}

      {modal &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className={styles.modalOverlay}
            onClick={(event) => {
              event.stopPropagation();

              if (
                event.target === event.currentTarget
              ) {
                closeModal();
              }
            }}
          >
            <div
              className={styles.modal}
              role="dialog"
              aria-modal="true"
              aria-labelledby="communityActionTitle"
            >
              {/* Close */}

              <button
                type="button"
                className={styles.closeButton}
                onClick={closeModal}
                disabled={busy}
                aria-label="Close dialog"
              >
                ×
              </button>

              {/* --------------------------------
                  Invitation Code
              -------------------------------- */}

              {modal === "invite" && (
                <form onSubmit={redeemInvite}>
                  <h2
                    id="communityActionTitle"
                    className={styles.modalTitle}
                  >
                    Enter the Code
                  </h2>

                  <p className={styles.modalDescription}>
                    Enter your invitation code to join{" "}
                    <strong>
                      {community.communityTitle}
                    </strong>
                    .
                  </p>

                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(event) =>
                      setInviteCode(
                        event.target.value
                      )
                    }
                    placeholder="Invitation code"
                    className={styles.codeInput}
                    autoFocus
                    autoComplete="off"
                    disabled={busy}
                  />

                  {error && (
                    <p
                      className={styles.modalError}
                      role="alert"
                    >
                      {error}
                    </p>
                  )}

                  <div className={styles.modalActions}>
                    <button
                      type="button"
                      className={styles.cancelButton}
                      onClick={closeModal}
                      disabled={busy}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className={styles.confirmButton}
                      disabled={busy}
                    >
                      {busy
                        ? "Joining..."
                        : "Join Community"}
                    </button>
                  </div>
                </form>
              )}

              {/* --------------------------------
                  Leave Confirmation
              -------------------------------- */}

              {modal === "leave" && (
                <>
                  <h2
                    id="communityActionTitle"
                    className={styles.modalTitle}
                  >
                    Leave Community?
                  </h2>

                  <p className={styles.modalDescription}>
                    Are you sure you want to leave{" "}
                    <strong>
                      {community.communityTitle}
                    </strong>
                    ?
                  </p>

                  {error && (
                    <p
                      className={styles.modalError}
                      role="alert"
                    >
                      {error}
                    </p>
                  )}

                  <div className={styles.modalActions}>
                    <button
                      type="button"
                      className={styles.cancelButton}
                      onClick={closeModal}
                      disabled={busy}
                    >
                      No, Stay
                    </button>

                    <button
                      type="button"
                      className={styles.leaveButton}
                      onClick={() =>
                        void leaveCommunity()
                      }
                      disabled={busy}
                    >
                      {busy
                        ? "Leaving..."
                        : "Yes, Leave"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
