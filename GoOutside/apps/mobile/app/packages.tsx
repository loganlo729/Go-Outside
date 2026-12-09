import React, { useCallback, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase } from "../src/lib/supabase";

type Package = {
  packageID: string; packageName: string; monthlyPrice: number | null; yearlyPrice: number | null;
  eventMonthPostCount: number; serviceWeeklyPostCount: number; featuredPosts: number;
  aiAssistedCreation: boolean; certifiedProfile: boolean; communityCreationAccess: string;
};
const green = "#315c3a";
function formatPrice(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return "Unavailable";
  return Number(value) === 0 ? "Free" : `$${Number(value).toFixed(2)}`;
}
function savings(pkg: Package) {
  const m = Number(pkg.monthlyPrice), y = Number(pkg.yearlyPrice);
  return pkg.yearlyPrice != null && m > 0 && y >= 0 && y < m * 12 ? Math.round(100 * (1 - y / (m * 12))) : 0;
}
function message(err: unknown) {
  return err && typeof err === "object" && "message" in err ? String(err.message) : "Unable to complete request.";
}
export default function PackagesScreen() {
  const router = useRouter();
  const [plans, setPlans] = useState<Package[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [selected, setSelected] = useState<Package | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError("");
    void (async () => {
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!active) return;
        setSignedIn(!!user);
        if (!user) return;
        const [packages, subscription] = await Promise.all([
          supabase.from("Package").select("packageID, packageName, monthlyPrice, yearlyPrice, eventMonthPostCount, serviceWeeklyPostCount, featuredPosts, aiAssistedCreation, certifiedProfile, communityCreationAccess").order("eventMonthPostCount"),
          supabase.from("UserPackage").select("packageID").eq("userID", user.id).eq("active", true).maybeSingle(),
        ]);
        if (packages.error) throw packages.error;
        if (subscription.error) throw subscription.error;
        if (active) { setPlans((packages.data ?? []) as Package[]); setCurrent(subscription.data?.packageID ?? null); }
      } catch (err) { if (active) setError(message(err)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []));
  async function confirm() {
    if (!selected || saving || selected.packageID === current) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Sign in to continue.");
      const { error: rpcError } = await supabase.rpc("switch_user_package", { target_package_id: selected.packageID });
      if (rpcError) throw rpcError;
      const { data, error: readError } = await supabase.from("UserPackage").select("packageID").eq("userID", user.id).eq("active", true).single();
      if (readError) throw readError;
      setCurrent(data.packageID); setSelected(null); setSuccess("Your subscription has been updated.");
    } catch (err) { setError(message(err)); }
    finally { setSaving(false); }
  }
  const back = () => { if (router.canGoBack()) router.back(); else router.replace("/"); };
  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable style={styles.button} onPress={back}><Text style={styles.buttonText}>Back</Text></Pressable>
      <Text style={styles.heading}>Make the most of GoOutside</Text>
      <Text style={styles.muted}>Choose the membership that fits your needs.</Text>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!success && <Text style={styles.success}>{success}</Text>}
      {loading ? <ActivityIndicator color={green} /> : !signedIn ? <Text>Sign in to manage your subscription.</Text> : plans.map(pkg => {
        const isCurrent = current === pkg.packageID;
        const discount = savings(pkg);
        return <View key={pkg.packageID} style={[styles.card, pkg.packageName === "Pro" && styles.highlight]}>
          <Text style={styles.plan}>{pkg.packageName}{isCurrent ? " · Current plan" : ""}</Text>
          <Text style={styles.price}>{formatPrice(pkg.monthlyPrice)}{Number(pkg.monthlyPrice) > 0 ? " / month" : ""}</Text>
          <Text style={styles.muted}>{formatPrice(pkg.yearlyPrice)} / year{discount > 0 ? ` · Save ${discount}%` : ""}</Text>
          <Pressable disabled={isCurrent || saving} style={[styles.button, isCurrent && styles.disabled]} onPress={() => { setError(""); setSelected(pkg); }}><Text style={styles.buttonText}>{isCurrent ? "Current Plan" : "Select Plan"}</Text></Pressable>
          {[
            ["Event posts / month", String(pkg.eventMonthPostCount)], ["Featured posts / month", String(pkg.featuredPosts)], ["Service posts / week", String(pkg.serviceWeeklyPostCount)],
            ["AI-assisted creation", pkg.aiAssistedCreation ? "Included" : "Not included"], ["Certified profile", pkg.certifiedProfile ? "Included" : "Not included"], ["Community creation", pkg.communityCreationAccess],
          ].map(([label, value]) => <View key={label} style={styles.row}><Text style={styles.feature}>{label}</Text><Text style={styles.value}>{value}</Text></View>)}
        </View>;
      })}
    </ScrollView>
    <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => { if (!saving) setSelected(null); }}>
      <View style={styles.overlay}><View style={styles.dialog}>
        <Text style={styles.plan}>Confirm subscription change</Text>
        <Text style={styles.muted}>Switch from {plans.find(p => p.packageID === current)?.packageName ?? "your current plan"} to {selected?.packageName}.</Text>
        <View style={styles.summary}>
          <View style={styles.row}><Text>New membership</Text><Text style={styles.value}>{selected?.packageName}</Text></View>
          <View style={styles.row}><Text>Monthly price</Text><Text style={styles.value}>{formatPrice(selected?.monthlyPrice)}</Text></View>
          <View style={styles.row}><Text>Yearly price</Text><Text style={styles.value}>{formatPrice(selected?.yearlyPrice)}</Text></View>
        </View>
        <Text style={styles.muted}>Your new allowances take effect immediately. Existing monthly usage will not reset. No payment will be collected.</Text>
        {!!error && <Text style={styles.error}>{error}</Text>}
        <Pressable disabled={saving} style={styles.button} onPress={() => void confirm()}><Text style={styles.buttonText}>{saving ? "Updating..." : "Confirm Change"}</Text></Pressable>
        <Pressable disabled={saving} onPress={() => setSelected(null)}><Text style={styles.cancel}>Cancel</Text></Pressable>
      </View></View>
    </Modal>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f5f7f2" }, content: { padding: 20, gap: 16 }, heading: { fontSize: 28, fontWeight: "800", color: "#203326" }, muted: { color: "#657269", lineHeight: 21 },
  card: { padding: 20, borderRadius: 16, backgroundColor: "white", borderWidth: 1, borderColor: "#dce4da", gap: 12 }, highlight: { borderColor: green, borderWidth: 2 }, plan: { fontSize: 22, fontWeight: "800", color: "#203326" }, price: { fontSize: 27, fontWeight: "800", color: green },
  button: { backgroundColor: green, padding: 14, borderRadius: 8, alignItems: "center" }, buttonText: { color: "white", fontWeight: "700" }, disabled: { opacity: 0.55 }, row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }, feature: { color: "#44534a", flex: 1 }, value: { color: green, fontWeight: "700", textTransform: "capitalize" },
  error: { color: "#b42318" }, success: { color: green }, overlay: { flex: 1, backgroundColor: "#0007", justifyContent: "center", padding: 22 }, dialog: { backgroundColor: "white", borderRadius: 16, padding: 22, gap: 16 }, summary: { backgroundColor: "#f1f5ef", borderRadius: 10, padding: 14, gap: 14 }, cancel: { color: green, textAlign: "center", padding: 10, fontWeight: "700" },
});
