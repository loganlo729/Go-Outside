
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

import styles from "./CommunityInviteCodes.module.css";

// ==================================================
// Types
// ==================================================

type CommunityInvite = {
  inviteID: string;
  communityID: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  isActive: boolean;
};

type Props = {
  communityID: string;
  ownerID: string;
};

// ==================================================
// Utilities
// ==================================================

function formatDate(
  value: string | null
): string {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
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

function getInviteStatus(
  invite: CommunityInvite
): "active" | "expired" | "used" | "revoked" {
  if (!invite.isActive) {
    return "revoked";
  }

  if (
    invite.expiresAt &&
    new Date(invite.expiresAt).getTime() <= Date.now()
  ) {
    return "expired";
  }

  if (
    invite.maxUses !== null &&
    invite.useCount >= invite.maxUses
  ) {
    return "used";
  }

  return "active";
}

// ==================================================
// Community Invite Codes
// ==================================================

export default function CommunityInviteCodes({
  communityID,
  ownerID,
}: Props) {
  // ==================================================
  // State
  // ==================================================

  const [invites, setInvites] =
    useState<CommunityInvite[]>([]);

  const [generatedCode, setGeneratedCode] =
    useState<string | null>(null);

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [revokingID, setRevokingID] =
    useState<string | null>(null);

  const [isOwner, setIsOwner] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  // ==================================================
  // Load Invitations
  // ==================================================

  const loadInvites = useCallback(async () => {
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
        invites: [] as CommunityInvite[],
      };
    }

    // ----------------------------------------
    // Retrieve Invitation Metadata
    // ----------------------------------------

    const {
      data,
      error: inviteError,
    } = await supabase
      .from("CommunityInvite")
      .select(`
        inviteID,
        communityID,
        createdAt,
        expiresAt,
        maxUses,
        useCount,
        isActive
      `)
      .eq("communityID", communityID)
      .order("createdAt", {
        ascending: false,
      });

    if (inviteError) {
      throw inviteError;
    }

    return {
      isOwner: true,
      invites: (data ?? []) as CommunityInvite[],
    };
  }, [communityID, ownerID]);

  // ==================================================
  // Refresh Invitations
  // ==================================================

  const refreshInvites = useCallback(async () => {
    setError("");

    try {
      const result = await loadInvites();

      setIsOwner(result.isOwner);
      setInvites(result.invites);
    } catch (loadError) {
      console.error(
        "Unable to load invitations:",
        loadError
      );

      setError(
        getErrorMessage(
          loadError,
          "Unable to load invitation codes."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [loadInvites]);

  // ==================================================
  // Initial Load
  // ==================================================

  useEffect(() => {
    let active = true;

    async function initialize() {
      setLoading(true);
      setError("");
      setIsOwner(false);
      setGeneratedCode(null);

      try {
        const result = await loadInvites();

        if (!active) {
          return;
        }

        setIsOwner(result.isOwner);
        setInvites(result.invites);
      } catch (loadError) {
        if (!active) {
          return;
        }

        setError(
          getErrorMessage(
            loadError,
            "Unable to load invitation codes."
          )
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [loadInvites]);

  // ==================================================
  // Generate Invitation Code
  // ==================================================

  async function handleGenerateCode() {
    if (!isOwner || busy || revokingID) {
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    setGeneratedCode(null);

    try {
      const supabase = getSupabaseClient();

      // ----------------------------------------
      // Secure Supabase Function
      // ----------------------------------------

      const {
        data,
        error: generateError,
      } = await supabase.rpc(
        "create_community_invite",
        {
          p_community_id: communityID,
        }
      );

      if (generateError) {
        throw generateError;
      }

      if (typeof data !== "string" || !data) {
        throw new Error(
          "The database did not return an invitation code."
        );
      }

      // ----------------------------------------
      // Show Newly Generated Code
      // ----------------------------------------

      setGeneratedCode(data);

      setSuccess(
        "Invitation code created. Copy it before closing this section."
      );

      // ----------------------------------------
      // Refresh Invitation List
      // ----------------------------------------

      await refreshInvites();
    } catch (generateError) {
      console.error(
        "Unable to generate invitation:",
        generateError
      );

      setError(
        getErrorMessage(
          generateError,
          "Unable to generate invitation code."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  // ==================================================
  // Copy Invitation Code
  // ==================================================

  async function handleCopyCode() {
    if (!generatedCode) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      await navigator.clipboard.writeText(
        generatedCode
      );

      setSuccess(
        "Invitation code copied to clipboard."
      );
    } catch (copyError) {
      console.error(
        "Unable to copy invitation code:",
        copyError
      );

      setError(
        "Unable to copy automatically. Select the code and copy it manually."
      );
    }
  }

  // ==================================================
  // Revoke Invitation Code
  // ==================================================

  async function handleRevokeCode(
    inviteID: string
  ) {
    if (!isOwner || busy || revokingID) {
      return;
    }

    const confirmed = window.confirm(
      "Deactivate this invitation code? Anyone who has not used it will no longer be able to join with it."
    );

    if (!confirmed) {
      return;
    }

    setRevokingID(inviteID);
    setError("");
    setSuccess("");

    try {
      const supabase = getSupabaseClient();

      // ----------------------------------------
      // Secure Owner-Only Database Function
      // ----------------------------------------

      const {
        error: revokeError,
      } = await supabase.rpc(
        "revoke_community_invite",
        {
          p_invite_id: inviteID,
        }
      );

      if (revokeError) {
        throw revokeError;
      }

      // ----------------------------------------
      // Update Local State
      // ----------------------------------------

      setInvites((previous) =>
        previous.map((invite) =>
          invite.inviteID === inviteID
            ? {
                ...invite,
                isActive: false,
              }
            : invite
        )
      );

      setSuccess(
        "Invitation code deactivated."
      );
    } catch (revokeError) {
      console.error(
        "Unable to deactivate invitation:",
        revokeError
      );

      setError(
        getErrorMessage(
          revokeError,
          "Unable to deactivate invitation code."
        )
      );
    } finally {
      setRevokingID(null);
    }
  }

  // ==================================================
  // Render
  // ==================================================

  if (loading) {
    return (
      <section className={styles.container}>
        <h2 className={styles.heading}>
          Invitation Codes
        </h2>

        <p className={styles.message}>
          Loading invitation codes...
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
          Header
      ======================================== */}

      <div className={styles.header}>
        <div>
          <h2 className={styles.heading}>
            Invitation Codes
          </h2>

          <p className={styles.subtitle}>
            Generate and manage codes for people
            you want to invite.
          </p>
        </div>

        <button
          type="button"
          className={styles.generateButton}
          onClick={() => void handleGenerateCode()}
          disabled={busy || revokingID !== null}
        >
          {busy
            ? "Generating..."
            : "+ Generate Code"}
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
          Newly Generated Code
      ======================================== */}

      {generatedCode && (
        <div className={styles.newCodePanel}>
          <div>
            <h3 className={styles.newCodeTitle}>
              New Invitation Code
            </h3>

            <p className={styles.newCodeDescription}>
              Copy this code now. It cannot be
              displayed again after you leave
              this page.
            </p>
          </div>

          <div className={styles.codeRow}>
            <input
              className={styles.codeInput}
              type="text"
              value={generatedCode}
              readOnly
              aria-label="Generated invitation code"
              onFocus={(event) =>
                event.currentTarget.select()
              }
            />

            <button
              type="button"
              className={styles.copyButton}
              onClick={() => void handleCopyCode()}
            >
              Copy Code
            </button>
          </div>
        </div>
      )}

      {/* ========================================
          Invitations Header
      ======================================== */}

      <div className={styles.listHeader}>
        <h3 className={styles.listTitle}>
          Existing Invitations
        </h3>

        <button
          type="button"
          className={styles.refreshButton}
          onClick={() => void refreshInvites()}
          disabled={busy || revokingID !== null}
        >
          Refresh
        </button>
      </div>

      {/* ========================================
          Invitation List
      ======================================== */}

      {invites.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>
            No Invitations Yet
          </p>

          <p className={styles.emptyDescription}>
            Generate an invitation code to
            start inviting members.
          </p>
        </div>
      ) : (
        <div className={styles.inviteList}>
          {invites.map((invite) => {
            const status =
              getInviteStatus(invite);

            const canRevoke =
              status === "active";

            const useLabel =
              invite.maxUses === null
                ? `${invite.useCount} uses`
                : `${invite.useCount} / ${invite.maxUses} uses`;

            return (
              <div
                key={invite.inviteID}
                className={styles.inviteCard}
              >
                <div className={styles.inviteInfo}>
                  <div className={styles.inviteTopRow}>
                    <h4 className={styles.inviteName}>
                      Invitation
                    </h4>

                    <span
                      className={`${styles.statusBadge} ${
                        status === "active"
                          ? styles.statusActive
                          : styles.statusInactive
                      }`}
                    >
                      {status === "active"
                        ? "Active"
                        : status === "expired"
                          ? "Expired"
                          : status === "used"
                            ? "Fully Used"
                            : "Deactivated"}
                    </span>
                  </div>

                  <p className={styles.inviteDetails}>
                    Created{" "}
                    {formatDate(invite.createdAt)}
                  </p>

                  <p className={styles.inviteDetails}>
                    Expires{" "}
                    {formatDate(invite.expiresAt)}
                  </p>

                  <p className={styles.inviteDetails}>
                    {useLabel}
                  </p>
                </div>

                {canRevoke && (
                  <button
                    type="button"
                    className={styles.revokeButton}
                    disabled={
                      busy || revokingID !== null
                    }
                    onClick={() =>
                      void handleRevokeCode(
                        invite.inviteID
                      )
                    }
                  >
                    {revokingID === invite.inviteID
                      ? "Deactivating..."
                      : "Deactivate"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
