
"use client";

// ==================================================
// Imports
// ==================================================

import { useEffect, useState } from "react";


import Link from "next/link";

import {
  useParams,
} from "next/navigation";

import { getSupabaseClient } from
  "../../../../lib/supabase/client";

import type {
  CommunityRecord,
} from "../../../../types/community";

import styles from "./CommunityCategory.module.css";

import CommunityCard from "../../../../components/communities/CommunityCard";

// ==================================================
// Types
// ==================================================

type CommunityWithOwner = CommunityRecord & {
  ownerName?: string;
};

// ==================================================
// Component
// ==================================================

export default function CommunityCategoryPage() {
  const { categoryID } = useParams<{
    categoryID: string;
  }>();

  // ==================================================
  // State
  // ==================================================

  const [communities, setCommunities] = useState<
    CommunityWithOwner[]
  >([]);

  const [categoryName, setCategoryName] =
    useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  // ==================================================
  // Load Category and Communities
  // ==================================================

  useEffect(() => {
    let active = true;

    async function loadCommunities() {
      const supabase = getSupabaseClient();

      setLoading(true);
      setError("");

      try {
        // ----------------------------------------
        // Load Category
        // ----------------------------------------

        const {
          data: category,
          error: categoryError,
        } = await supabase
          .from("Category")
          .select("categoryName")
          .eq("categoryID", categoryID)
          .maybeSingle();

        if (categoryError) {
          throw categoryError;
        }

        if (!category) {
          throw new Error("Category not found.");
        }

        // ----------------------------------------
        // Load Published Communities
        // ----------------------------------------

        const {
          data: communityData,
          error: communityError,
        } = await supabase
          .from("Community")
          .select("*")
          .eq("categoryID", categoryID)
          .eq("status", "publicActive")
          .order("createdAt", {
            ascending: false,
          });

        if (communityError) {
          throw communityError;
        }

        const records =
          (communityData ?? []) as CommunityRecord[];

        // ----------------------------------------
        // Load Community Owner Names
        // ----------------------------------------

        const ownerIDs = Array.from(
          new Set(
            records
              .map((community) => community.ownerID)
              .filter(
                (id): id is string =>
                  typeof id === "string" && id.length > 0
              )
          )
        );

        const ownerNames = new Map<string, string>();

        if (ownerIDs.length > 0) {
          const {
            data: profiles,
            error: profileError,
          } = await supabase
            .from("Profile")
            .select("userID, displayName")
            .in("userID", ownerIDs);

          if (profileError) {
            console.error(
              "Unable to load community owners:",
              profileError
            );
          } else {
            for (const profile of profiles ?? []) {
              ownerNames.set(
                profile.userID,
                profile.displayName || "Unknown"
              );
            }
          }
        }

        if (!active) {
          return;
        }

        setCategoryName(category.categoryName);

        setCommunities(
          records.map((community) => ({
            ...community,
            ownerName:
              ownerNames.get(community.ownerID) ??
              "Unknown",
          }))
        );
      } catch (loadError) {
        if (!active) {
          return;
        }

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

    if (categoryID) {
      void loadCommunities();
    } else {
      setError("Invalid category ID.");
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [categoryID]);

  // ==================================================
  // Render
  // ==================================================

  return (
    <main className={styles.page}>
      <div className={styles.container}>

        {/* ----------------------------------------
            Back Navigation
        ---------------------------------------- */}

        <Link
          href="/communities/all_communities"
          className={styles.backLink}
        >
          ← Back to All Communities
        </Link>

        {/* ----------------------------------------
            Header
        ---------------------------------------- */}

        <header className={styles.header}>
          <h1 className={styles.heading}>
            {categoryName
              ? `${categoryName} Communities`
              : "Communities"}
          </h1>
        </header>

        {/* ----------------------------------------
            Loading
        ---------------------------------------- */}

        {loading && (
          <p className={styles.message}>
            Loading communities...
          </p>
        )}

        {/* ----------------------------------------
            Error
        ---------------------------------------- */}

        {!loading && error && (
          <p
            className={styles.error}
            role="alert"
          >
            {error}
          </p>
        )}

        {/* ----------------------------------------
            Empty State
        ---------------------------------------- */}

       {!loading && !error && communities.length === 0 && (
          <p className={styles.message}>
            No communities are available in this category yet.
          </p>
        )}

        
        {/* ========================================
            Community Grid
        ======================================== */}

        {!loading && !error && communities.length > 0 && (
          <div className={styles.communityGrid}>
            {communities.map((community) => (
              <div
                key={community.communityID}
                className={styles.communityGridItem}
              >
                <CommunityCard
                  community={community}
                  from="all_communities"
                />
              </div>
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
