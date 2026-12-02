import { useState } from 'react'
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Image } from 'react-native'
import { Link, useRouter } from 'expo-router'
import { styled } from 'nativewind'
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context'
import clsx from 'clsx'
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { colors } from "@/constants/theme";
import { icons } from "@/constants/icons";
import { getAuthErrorMessage } from "@/lib/auth-errors";
import { saveUserProfile } from "@/lib/database";
import PasswordField from "@/components/PasswordField";
const SafeAreaView = styled(RNSafeAreaView)

const MIN_PASSWORD_LENGTH = 8

// A password needs all three of these
const PASSWORD_RULES = [
  (password: string) => password.length >= MIN_PASSWORD_LENGTH,
  (password: string) => /[a-z]/i.test(password),
  (password: string) => /\d/.test(password),
]

const SignUp = () => {
  const router = useRouter()

  const [fullName, setFullName] = useState('')
  const [emailAddress, setEmailAddress] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [nameError, setNameError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [confirmError, setConfirmError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isFilled = !!fullName && !!emailAddress && !!password && !!confirmPassword

  const handleSignUp = async () => {
    const name = fullName.trim()
    const email = emailAddress.trim()
    const isEmailValid = email.includes('@')
    const isPasswordValid = PASSWORD_RULES.every((passes) => passes(password))
    const isConfirmed = confirmPassword === password
    setNameError(name ? '' : 'Enter your name')
    setEmailError(isEmailValid ? '' : 'Enter a valid email address')
    setPasswordError(isPasswordValid ? '' : `Use at least ${MIN_PASSWORD_LENGTH} characters, with a letter and a number`)
    setConfirmError(isConfirmed ? '' : "Passwords don't match")
    if (!name || !isEmailValid || !isPasswordValid || !isConfirmed) return

    setIsSubmitting(true)
    try {
      const { user } = await createUserWithEmailAndPassword(auth, email, password)
      // Creating an account only takes an email and password, so the name is added right after.
      // It goes first because saveUserProfile copies it from the account
      await updateProfile(user, { displayName: name })
      await saveUserProfile(user)
      router.replace('/')
    } catch (error) {
      const { field, message } = getAuthErrorMessage(error)
      if (field === 'email') setEmailError(message)
      else setPasswordError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <SafeAreaView className="auth-safe-area">
      <KeyboardAvoidingView className="auth-screen" behavior="padding">
        <ScrollView className="auth-scroll" contentContainerClassName="auth-content" keyboardShouldPersistTaps="handled">
          <Pressable
            className="home-icon-button"
            onPress={() => router.replace('/sign-in')}
            accessibilityRole="button"
            accessibilityLabel="Back to sign in"
          >
            <Image source={icons.back} className="size-[18px]" tintColor={colors.ink} />
          </Pressable>
          <Text className="auth-title" accessibilityRole="header">{'Create your\naccount.'}</Text>
          <Text className="auth-subtitle">Track every job, program and professor in one place.</Text>

          <View className="auth-form">
            <View className="form-field">
              <Text className="form-label">Name</Text>
              <TextInput
                className={clsx('form-input', nameError && 'form-input-error')}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Your full name"
                placeholderTextColor={colors.inkSubtle}
                autoCapitalize="words"
                autoComplete="name"
                maxLength={60}
                accessibilityLabel="Name"
              />
              {nameError ? <Text className="auth-error">{nameError}</Text> : null}
            </View>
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
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              autoComplete="new-password"
              error={passwordError}
            />
            <PasswordField
              label="Confirm password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Enter it again"
              autoComplete="new-password"
              error={confirmError}
            />
          </View>

          <Pressable
            className={clsx('auth-submit', (isSubmitting || !isFilled) && 'auth-submit-disabled')}
            disabled={isSubmitting || !isFilled}
            onPress={handleSignUp}
            accessibilityRole="button"
          >
            <Text className="auth-submit-text">{isSubmitting ? 'Creating account…' : 'Create account'}</Text>
          </Pressable>
          <Text className="auth-terms">By continuing you agree to the Terms and Privacy Policy.</Text>

          <View className="auth-link-row">
            <Text className="auth-link-copy">Already have an account?</Text>
            <Link href="/sign-in" replace>
              <Text className="auth-link">Sign in</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export default SignUp
