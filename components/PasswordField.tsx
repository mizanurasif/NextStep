import { useState } from 'react'
import { View, Text, TextInput, Pressable } from 'react-native'
import clsx from 'clsx'
import { colors } from '@/constants/theme'

type Props = {
  label: string
  value: string
  onChangeText: (text: string) => void
  placeholder: string
  // Tells the phone whether to fill in a saved password or suggest a new one
  autoComplete: 'password' | 'new-password'
  error: string
}

// A password box with Show / Hide, for sign in and create account
const PasswordField = ({ label, value, onChangeText, placeholder, autoComplete, error }: Props) => {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <View className="form-field">
      <Text className="form-label">{label}</Text>
      <View>
        <TextInput
          className={clsx('form-input auth-password-input', error && 'form-input-error')}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.inkSubtle}
          secureTextEntry={!isVisible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          accessibilityLabel={label}
        />
        <Pressable
          className="auth-show"
          onPress={() => setIsVisible(!isVisible)}
          accessibilityRole="button"
          accessibilityLabel={`${isVisible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        >
          <Text className="auth-show-text">{isVisible ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>
      {error ? <Text className="auth-error">{error}</Text> : null}
    </View>
  )
}

export default PasswordField
