import { useState } from 'react'
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Image } from 'react-native'
import { Link, useRouter } from 'expo-router'
import { styled } from 'nativewind'
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context'
import clsx from 'clsx'
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/lib/firebase";
import images from "@/constants/images";
import { colors } from "@/constants/theme";
import { getAuthErrorMessage } from "@/lib/auth-errors";
import { showToast } from "@/lib/toast";
import PasswordField from "@/components/PasswordField";
const SafeAreaView = styled(RNSafeAreaView)

const SignIn = () => {
  const router = useRouter()

  const [emailAddress, setEmailAddress] = useState('')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSignIn = async () => {
    const email = emailAddress.trim()
    setEmailError(email.includes('@') ? '' : 'Enter a valid email address')
    setPasswordError(password ? '' : 'Enter your password')
    if (!email.includes('@') || !password) return

    setIsSubmitting(true)
    try {
      await signInWithEmailAndPassword(auth, email, password)
      router.replace('/')
    } catch (error) {
      const { field, message } = getAuthErrorMessage(error)
      if (field === 'email') setEmailError(message)
      else setPasswordError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Firebase emails a link for choosing a new password to the address typed above
  const handleForgotPassword = async () => {
    const email = emailAddress.trim()
    setPasswordError('')
    if (!email.includes('@')) return setEmailError('Enter your email first, then tap “Forgot password?”')

    setEmailError('')
    try {
      await sendPasswordResetEmail(auth, email)
      // Firebase doesn't say whether the account exists, so this doesn't either
      showToast('If this email has an account, a reset link is on its way')
    } catch (error) {
      setEmailError(getAuthErrorMessage(error).message)
    }
  }

  return (
    <SafeAreaView className="auth-safe-area">
      <KeyboardAvoidingView className="auth-screen" behavior="padding">
        <ScrollView className="auth-scroll" contentContainerClassName="auth-content" keyboardShouldPersistTaps="handled">
          <Image source={images.logoMark} className="auth-logo-mark" accessible={false} />
          <Text className="auth-title" accessibilityRole="header">{'Welcome\nback.'}</Text>
          <Text className="auth-subtitle">Pick up where you left off.</Text>

          <View className="auth-form">
            <View className="form-field">
              <Text className="form-label">Email</Text>
              <TextInput
                className={clsx('form-input', emailError && 'form-input-error')}
                value={emailAddress}
                onChangeText={setEmailAddress}
                placeholder="you@example.com"
                placeholderTextColor={colors.inkSubtle}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                accessibilityLabel="Email"
              />
              {emailError ? <Text className="auth-error">{emailError}</Text> : null}
            </View>
            <PasswordField
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              autoComplete="password"
              error={passwordError}
            />
          </View>

          <Pressable className="auth-forgot" onPress={handleForgotPassword} hitSlop={12} accessibilityRole="button">
            <Text className="auth-forgot-text">Forgot password?</Text>
          </Pressable>

          <Pressable
            className={clsx('auth-submit', (isSubmitting || !emailAddress || !password) && 'auth-submit-disabled')}
            disabled={isSubmitting || !emailAddress || !password}
            onPress={handleSignIn}
            accessibilityRole="button"
          >
            <Text className="auth-submit-text">{isSubmitting ? 'Signing in…' : 'Sign in'}</Text>
          </Pressable>

          <View className="auth-link-row">
            <Text className="auth-link-copy">New here?</Text>
            <Link href="/sign-up" replace>
              <Text className="auth-link">Create an account</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export default SignIn
