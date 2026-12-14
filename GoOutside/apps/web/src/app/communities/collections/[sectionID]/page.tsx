
"use client";

// ==================================================
// Imports
// ==================================================

// React
import {
  useCallback,
  useEffect,
  useState,
} from "react";

// Next.js
import Link from "next/link";
import { useParams } from "next/navigation";

// Supabase
import { getSupabaseClient } from "../../../../lib/supabase/client";

// Components
import CommunityCard from "../../../../components/communities/CommunityCard";


// Types
import type {
  CommunityRecord,
} from "../../../../types/community";

// Styles
import styles from "../../../../components/communities/CommunityDashboard.module.css";
import collectionStyles from "./CommunityCollection.module.css";

// ==================================================
// Types
// ==================================================

type SectionID = "joined" | "owned" | "drafted";

// ==================================================
// Constants
// ==================================================

const SECTION_TITLES: Record<SectionID, string> = {
  joined: "Joined Communities",
  owned: "Owned Communities",
  drafted: "Drafted Communities",
};

// ==================================================
// My Communities - View All
// ==================================================

export default function CommunityCollectionPage() {
  // --------------------------------------------------
  // Route
  // --------------------------------------------------

  const { sectionID } = useParams<{
    sectionID: string;
  }>();

  const isValidSection = (
    ["joined", "owned", "drafted"] as string[]
  ).includes(sectionID);

  const section = isValidSection
    ? (sectionID as SectionID)
    : null;

  const title = section
    ? SECTION_TITLES[section]
    : "Communities";

  // ==================================================
  // State
  // ==================================================

  const [communities, setCommunities] =
    useState<CommunityRecord[]>([]);

  const [loading, setLoading] = useState(true);

  const [signedIn, setSignedIn] = useState(false);

  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  // ==================================================
  // Load Communities
  // ==================================================

  const loadCommunities = useCallback(async () => {
    if (!section) {
      throw new Error("Invalid community collection.");
    }

    const supabase = getSupabaseClient();

    // --------------------------------------------------
    // Authenticate User
    // --------------------------------------------------

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) {
      throw sessionError;
    }

    if (!session) {
      return {
        signedIn: false,
        communities: [] as CommunityRecord[],
      };
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      throw authError;
    }

    if (!user) {
      return {
        signedIn: false,
        communities: [] as CommunityRecord[],
      };
    }

    // ==================================================
    // Joined Communities
    // ==================================================

    if (section === "joined") {
      // ----------------------------------------
      // Retrieve Memberships
      // ----------------------------------------

      const {
        data: memberships,
        error: membershipError,
      } = await supabase
        .from("CommunityMember")
        .select("communityID")
        .eq("userID", user.id);

      if (membershipError) {
        throw membershipError;
      }

      const joinedIDs = [
        ...new Set(
          (memberships ?? []).map(
            (membership) => membership.communityID
          )
        ),
      ];

      if (joinedIDs.length === 0) {
        return {
          signedIn: true,
          communities: [] as CommunityRecord[],
        };
      }

      // ----------------------------------------
      // Retrieve Published Joined Communities
      // ----------------------------------------

      const {
        data,
        error: communityError,
      } = await supabase
        .from("Community")
        .select("*")
        .in("communityID", joinedIDs)
        .eq("status", "publicActive")
        .order("createdAt", {
          ascending: false,
        });

      if (communityError) {
        throw communityError;
      }

      return {
        signedIn: true,
        communities: (data ?? []) as CommunityRecord[],
      };
    }

    // ==================================================
    // Owned and Drafted Communities
    // ==================================================

    const status =
      section === "owned"
        ? "publicActive"
        : "drafted";

    const {
      data,
      error: communityError,
    } = await supabase
      .from("Community")
      .select("*")
      .eq("ownerID", user.id)
      .eq("status", status)
      .order("createdAt", {
        ascending: false,
      });

    if (communityError) {
      throw communityError;
    }

    return {
      signedIn: true,
      communities: (data ?? []) as CommunityRecord[],
    };
  }, [section]);

  // ==================================================
  // Initial Load and Retry
  // ==================================================

  useEffect(() => {
    let active = true;

    async function fetchCommunities() {
      setLoading(true);
      setError("");
      setCommunities([]);

      try {
        const result = await loadCommunities();

        if (!active) {
          return;
        }

        setSignedIn(result.signedIn);
        setCommunities(result.communities);
      } catch (loadError) {
        if (!active) {
          return;
        }

        console.error(
          "Unable to load community collection:",
          loadError
        );

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load communities."
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (section) {
      void fetchCommunities();
    } else {
      setLoading(false);
      setError("Invalid community collection.");
    }

    return () => {
      active = false;
    };
  }, [loadCommunities, reloadKey, section]);

  // ==================================================
  // Retry
  // ==================================================

  function retry() {
    setReloadKey((previous) => previous + 1);
  }

  // ==================================================
  // Render
  // ==================================================

  return (
    <main className={collectionStyles.page}>

      {/* ========================================
          Back Navigation
      ======================================== */}

      <Link
        href="/communities/my_communities"
        style={{
          display: "inline-block",
          marginBottom: 24,
          color: "#3f6d3f",
          fontSize: 14,
          fontWeight: 700,
          textDecoration: "none",
        }}
      >
        ← Back to My Communities
      </Link>

      {/* ========================================
          Header
      ======================================== */}

      <header className={styles.header}>
        <h1 className={styles.heading}>
          {title}
        </h1>
      </header>

      {/* ========================================
          Loading
      ======================================== */}

      {loading ? (
        <p className={styles.message}>
          Loading communities...
        </p>

      ) : error ? (
        /* ========================================
            Error
        ======================================== */

        <div className={styles.emptyState}>
          <p
            className={styles.error}
            role="alert"
          >
            {error}
          </p>

          <button
            type="button"
            className={styles.retry}
            onClick={retry}
          >
            Retry
          </button>
        </div>

      ) : !signedIn ? (
        /* ========================================
            Logged-Out State
        ======================================== */

        <div className={styles.loginPrompt}>
          <h2 className={styles.loginTitle}>
            Log in to see your communities
          </h2>

          <p className={styles.loginDescription}>
            View communities you've joined, created,
            and saved as drafts.
          </p>

          <Link
            href="/login"
            className={styles.loginButton}
          >
            Log In
          </Link>
        </div>

      ) : communities.length === 0 ? (
        /* ========================================
            Empty State
        ======================================== */

        <div className={styles.emptyState}>
          <h2 className={styles.emptyTitle}>
            No communities found
          </h2>

          <p className={styles.emptyDescription}>
            {section === "joined"
              ? "You haven't joined any communities yet."
              : section === "owned"
                ? "You don't have any published communities yet."
                : "You don't have any drafted communities yet."}
          </p>
        </div>

      ) : (
        /* ========================================
            Community Grid
        ======================================== */

        <div className={collectionStyles.communityGrid}>
            {communities.map((community) => (
                <div
                key={community.communityID}
                className={collectionStyles.communityGridItem}
                >
                <CommunityCard
                    community={community}
                    from="my_communities"
                />
                </div>
            ))}
        </div>
      )}
    </main>
  );
}
