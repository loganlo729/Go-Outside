import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";

import Screen from "../../src/components/Screen";
import AppButton from "../../src/components/ui/AppButton";
import { supabase } from "../../src/lib/supabase";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const url = Linking.useURL();
  const handledURL = useRef<string | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!url || handledURL.current === url) return;

    handledURL.current = url;

    async function initializeSession() {
      setReady(false);
      setError("");

      try {
        const callback = new URL(url!);
        const params = new URLSearchParams(
          callback.hash.substring(1)
        );

        const accessToken = params.get("access_token");
        const refreshToken = params.get("refresh_token");
        const type = params.get("type");

        if (!accessToken || !refreshToken || type !== "recovery") {
          throw new Error(
            "Invalid or expired password reset link."
          );
        }

        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) throw error;

        setReady(true);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to verify reset link."
        );
      }
    }

    void initializeSession();
  }, [url]);

  async function resetPassword() {
    if (loading || !ready) return;

    if (password.length < 8) {
      Alert.alert(
        "Invalid Password",
        "Use at least 8 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(
        "Password Mismatch",
        "Passwords must match."
      );
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) throw error;

      setReady(false);

      const { error: signOutError } = await supabase.auth.signOut({
        scope: "local",
      });

      Alert.alert(
        "Password Updated",
        signOutError
          ? "Your password was updated, but automatic sign-out failed."
          : "You can now sign in with your new password."
      );

      if (!signOutError) {
        router.replace("/login_sign_up/login");
      }
    } catch (err) {
      Alert.alert(
        "Reset Failed",
        err instanceof Error
          ? err.message
          : "Unable to update password."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.title}>Reset Password</Text>

      {!ready ? (
        <Text style={styles.message}>
          {error || "Open a valid password reset link from your email."}
        </Text>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="New password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            editable={!loading}
          />

          <TextInput
            style={styles.input}
            placeholder="Confirm password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            editable={!loading}
          />

          <AppButton
            title={loading ? "Updating..." : "Reset Password"}
            onPress={resetPassword}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 30,
    fontWeight: "800",
    color: "#1D2B20",
    marginTop: 40,
    marginBottom: 24,
  },
  input: {
    backgroundColor: "#F2F4F0",
    color: "#1D2B20",
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginBottom: 20,
  },
  message: {
    color: "#687269",
    marginBottom: 20,
  },
});