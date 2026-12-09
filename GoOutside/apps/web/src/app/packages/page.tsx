
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getSupabaseClient } from "../../lib/supabase/client";
import styles from "./packages.module.css";

type Package = {
  packageID: string;
  packageName: string;
  monthlyPrice: number | null;
  yearlyPrice: number | null;
  eventMonthPostCount: number;
  serviceWeeklyPostCount: number;
  featuredPosts: number;
  aiAssistedCreation: boolean;
  certifiedProfile: boolean;
  communityCreationAccess: string;
};

const descriptions: Record<string, string> = {
  Basic: "For everyday adventurers.",
  Pro: "For active creators and community organizers.",
  Business: "For businesses and organizations looking to grow.",
};

function formatPrice(price: number | null) {
  if (price === null) return "Coming soon";
  if (price === 0) return "Free";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(price);
}

function getErrorMessage(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "message" in error
  ) {
    return String(error.message);
  }

  return "An unexpected error occurred.";
}

function Feature({
  included,
  children,
}: {
  included: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className={!included ? styles.unavailable : ""}>
      <span
        className={included ? styles.check : styles.cross}
        aria-label={included ? "Included" : "Not included"}
      >
        {included ? "✓" : "×"}
      </span>

      <span>{children}</span>
    </li>
  );
}

export default function PackagesPage() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [activePackageID, setActivePackageID] =
    useState<string | null>(null);

  const [userID, setUserID] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);

  const [selectedPackage, setSelectedPackage] =
    useState<Package | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const activePackage = packages.find(
    (pkg) => pkg.packageID === activePackageID
  );

  // Load available packages and current subscription.
  const loadPackages = useCallback(async () => {
    const supabase = getSupabaseClient();

    setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setUserID(null);
        return;
      }

      setUserID(authData.user.id);

      const [packageResult, subscriptionResult] =
        await Promise.all([
          supabase
            .from("Package")
            .select(`
              packageID,
              packageName,
              monthlyPrice,
              yearlyPrice,
              eventMonthPostCount,
              serviceWeeklyPostCount,
              featuredPosts,
              aiAssistedCreation,
              certifiedProfile,
              communityCreationAccess
            `)
            .order("eventMonthPostCount", {
              ascending: true,
            }),

          supabase
            .from("UserPackage")
            .select("packageID")
            .eq("userID", authData.user.id)
            .eq("active", true)
            .maybeSingle(),
        ]);

      if (packageResult.error) throw packageResult.error;

      if (subscriptionResult.error) {
        throw subscriptionResult.error;
      }

      setPackages((packageResult.data ?? []) as Package[]);

      setActivePackageID(
        subscriptionResult.data?.packageID ?? null
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  // Switch the user's active package.
  async function handleSwitchPackage() {
    if (
      !userID ||
      !selectedPackage ||
      switching ||
      selectedPackage.packageID === activePackageID
    ) {
      return;
    }

    setSwitching(true);
    setError("");
    setSuccess("");

    try {
      const supabase = getSupabaseClient();

      const { error } = await supabase.rpc(
        "switch_user_package",
        {
          target_package_id: selectedPackage.packageID,
        }
      );

      if (error) throw error;

      setActivePackageID(selectedPackage.packageID);

      setSuccess(
        `Your subscription has been changed to ${selectedPackage.packageName}.`
      );

      setSelectedPackage(null);

      await loadPackages();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSwitching(false);
    }
  }

  function getButtonLabel(pkg: Package) {
    if (pkg.packageID === activePackageID) {
      return "Current Plan";
    }

    if (!activePackage) {
      return `Choose ${pkg.packageName}`;
    }

    return pkg.eventMonthPostCount >
      activePackage.eventMonthPostCount
      ? `Upgrade to ${pkg.packageName}`
      : `Switch to ${pkg.packageName}`;
  }

  if (loading) {
    return (
      <div className={styles.page}>
        <p className={styles.loading}>
          Loading subscription packages...
        </p>
      </div>
    );
  }

  if (!userID) {
    return (
      <div className={styles.page}>
        <div className={styles.guest}>
          <h1>Log in to manage your subscription</h1>

          <p>
            Sign in to view and manage your GoOutside membership.
          </p>

          <Link href="/login" className="button button-primary">
            Log In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Link href="/profile" className={styles.backLink}>
        ← Back to Account Settings
      </Link>

      {/* Page heading */}
      <header className={styles.header}>
        <p className={styles.eyebrow}>
          GOOUTSIDE MEMBERSHIPS
        </p>

        <h1>More possibilities. More adventures.</h1>

        <p className={styles.subtitle}>
          Choose the membership that fits your events,
          services, and community.
        </p>

        {activePackage && (
          <div className={styles.currentPlan}>
            Your current plan:
            <strong>{activePackage.packageName}</strong>
          </div>
        )}
      </header>

      {error && !selectedPackage && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      {success && (
        <p className={styles.success} role="status">
          {success}
        </p>
      )}

      {/* Package cards */}
      <section className={styles.packageGrid}>
        {packages.map((pkg) => {
          const isCurrent =
            pkg.packageID === activePackageID;

          const isPro = pkg.packageName === "Pro";

          return (
            <article
              key={pkg.packageID}
              className={[
                styles.packageCard,
                isPro ? styles.highlighted : "",
                isCurrent ? styles.currentCard : "",
              ].join(" ")}
            >
              <div className={styles.cardTop}>
                <span className={styles.planLabel}>
                  {pkg.packageName === "Basic"
                    ? "ESSENTIALS"
                    : pkg.packageName === "Pro"
                    ? "FOR CREATORS"
                    : "FOR ORGANIZATIONS"}
                </span>

                {isCurrent && (
                  <span className={styles.currentBadge}>
                    Current
                  </span>
                )}
              </div>

              <h2>{pkg.packageName}</h2>

              <p className={styles.description}>
                {descriptions[pkg.packageName] ??
                  "GoOutside membership"}
              </p>

            <div className={styles.price}>
            <strong>
                {formatPrice(pkg.monthlyPrice)}
            </strong>

            {pkg.monthlyPrice !== null &&
                pkg.monthlyPrice > 0 && (
                <span>/ month</span>
                )}
            </div>

            <div className={styles.yearlyPrice}>
            {pkg.yearlyPrice !== null && pkg.yearlyPrice > 0 ? (
                <>
                <strong>{formatPrice(pkg.yearlyPrice)}</strong>
                {" / year"}

                {pkg.monthlyPrice !== null &&
                    pkg.monthlyPrice * 12 > pkg.yearlyPrice && (
                    <span className={styles.savings}>
                        Save {Math.round(
                        (1 - pkg.yearlyPrice / (pkg.monthlyPrice * 12)) * 100
                        )}%
                    </span>
                    )}
                </>
            ) : pkg.yearlyPrice === 0 ? (
                "Free annually"
            ) : (
                "Annual pricing unavailable"
            )}
            </div>

              <button
                type="button"
                className={styles.planButton}
                disabled={isCurrent || switching}
                onClick={() => {
                  setError("");
                  setSelectedPackage(pkg);
                }}
              >
                {getButtonLabel(pkg)}
              </button>

              <div className={styles.featureDivider} />

              <h3>Membership features</h3>

              <ul className={styles.featureList}>
                <Feature included={pkg.eventMonthPostCount > 0}>
                  <strong>{pkg.eventMonthPostCount}</strong>
                  {" "}event posts per month
                </Feature>

                <Feature included={pkg.serviceWeeklyPostCount > 0}>
                  <strong>{pkg.serviceWeeklyPostCount}</strong>
                  {" "}service posts per week
                </Feature>

                <Feature included={pkg.featuredPosts > 0}>
                  <strong>{pkg.featuredPosts ?? 0}</strong>
                  {" "}featured posts per month
                </Feature>

                <Feature included={pkg.aiAssistedCreation}>
                  AI-assisted event creation
                </Feature>

                <Feature included={pkg.certifiedProfile}>
                  Certified profile
                </Feature>

                <Feature
                  included={
                    Boolean(pkg.communityCreationAccess) &&
                    pkg.communityCreationAccess !== "none"
                  }
                >
                  {pkg.communityCreationAccess === "private"
                    ? "Private community creation"
                    : pkg.communityCreationAccess === "public"
                    ? "Public community creation"
                    : "Community creation"}
                </Feature>
              </ul>
            </article>
          );
        })}
      </section>

      {/* Feature comparison */}
      <section className={styles.comparison}>
        <h2>Compare memberships</h2>

        <p>
          Explore the features and allowances included
          with each package.
        </p>

        <div className={styles.tableWrapper}>
          <table className={styles.comparisonTable}>
            <thead>
              <tr>
                <th scope="col">Features</th>

                {packages.map((pkg) => (
                  <th scope="col" key={pkg.packageID}>
                    {pkg.packageName}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {[
                {
                  label: "Monthly price",
                  value: (pkg: Package) =>
                    formatPrice(pkg.monthlyPrice),
                },
                {
                    label: "Yearly price",
                    value: (pkg: Package) => formatPrice(pkg.yearlyPrice),
                },
                {
                  label: "Monthly event posts",
                  value: (pkg: Package) =>
                    pkg.eventMonthPostCount,
                },
                {
                  label: "Weekly service posts",
                  value: (pkg: Package) =>
                    pkg.serviceWeeklyPostCount,
                },
                {
                  label: "Monthly featured posts",
                  value: (pkg: Package) =>
                    pkg.featuredPosts ?? 0,
                },
                {
                  label: "AI-assisted creation",
                  value: (pkg: Package) =>
                    pkg.aiAssistedCreation ? "✓" : "×",
                },
                {
                  label: "Certified profile",
                  value: (pkg: Package) =>
                    pkg.certifiedProfile ? "✓" : "×",
                },
                {
                  label: "Community creation",
                  value: (pkg: Package) =>
                    pkg.communityCreationAccess ?? "None",
                },
              ].map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>

                  {packages.map((pkg) => {
                    const value = row.value(pkg);

                    return (
                      <td
                        key={pkg.packageID}
                        className={
                          value === "✓"
                            ? styles.check
                            : value === "×"
                            ? styles.cross
                            : ""
                        }
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className={styles.disclaimer}>
        Subscription changes are currently available
        for demonstration purposes. No payment is collected.
      </p>

      {/* Confirmation dialog */}
      {selectedPackage && (
        <div className={styles.modalOverlay}>
          <section
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
            onKeyDown={(event) => {
              if (event.key === "Escape" && !switching) {
                setSelectedPackage(null);
                setError("");
              }
            }}
          >
            <h2 id="confirmation-title">
              Confirm subscription change
            </h2>

            <p>
              You are switching from{" "}
              <strong>
                {activePackage?.packageName ?? "No Plan"}
              </strong>
              {" "}to{" "}
              <strong>{selectedPackage.packageName}</strong>.
            </p>

            <div className={styles.modalSummary}>
                <span>New membership</span>
                <strong>{selectedPackage.packageName}</strong>

                <span>Monthly price</span>
                <strong>{formatPrice(selectedPackage.monthlyPrice)}</strong>

                <span>Yearly price</span>
                <strong>{formatPrice(selectedPackage.yearlyPrice)}</strong>
            </div>

            <p className={styles.modalNote}>
              Your new subscription allowances will take
              effect immediately. Existing monthly usage
              will not be reset. No payment will be collected.
            </p>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <div className={styles.modalActions}>
              <button
                type="button"
                className="button button-secondary"
                disabled={switching}
                autoFocus
                onClick={() => {
                  setSelectedPackage(null);
                  setError("");
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                className="button button-primary"
                disabled={switching}
                onClick={() => void handleSwitchPackage()}
              >
                {switching
                  ? "Updating..."
                  : "Confirm Change"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
