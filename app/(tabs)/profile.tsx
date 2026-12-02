import { useState } from 'react'
import { View, Text, Pressable, ScrollView, Switch, Alert, Linking } from 'react-native'
import {styled} from 'nativewind';
import { SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { signOut } from "firebase/auth";
import clsx from 'clsx';
import { auth } from "@/lib/firebase";
import { colors } from '@/constants/theme';
import { useAuth } from "@/lib/auth-context";
import { useApplications } from '@/lib/applications-store';
import { useSettings } from '@/lib/settings';
import { ensureAlarmPermissions } from '@/lib/alarms';
import { getInitials, getProfileStats } from '@/lib/applications';
import { DEFAULT_REMINDER_OPTIONS } from '@/lib/reminders';
import AiKeySettings from '@/components/AiKeySettings';

const SafeAreaView = styled(RNSafeAreaView);
const StyledImage = styled(Image);

const SWITCHES = [
  { key: 'notifications', label: 'Notifications', icon: 'notifications-outline' },
  { key: 'alarms', label: 'Alarms', icon: 'alarm-outline' },
] as const;

const Profile = () => {
  const router = useRouter();
  const { user, name } = useAuth();
  const { applications } = useApplications();
  const { settings, loading, changeSettings, permitted, askPermission } = useSettings();
  const [reminderOpen, setReminderOpen] = useState(false);
  const stats = getProfileStats(applications);

  const statTiles = [
    { value: stats.active, label: 'Active' },
    { value: stats.submitted, label: 'Submitted' },
    { value: stats.offers, label: 'Offers', isGood: true },
  ];

  // Turning one on needs the phone's permission; once the user has refused it, only the phone's settings can change it
  const toggle = async (key: 'notifications' | 'alarms', on: boolean) => {
    if (on && !(await askPermission())) {
      Alert.alert('Notifications are blocked', "Allow notifications for this app in your phone's settings, then turn this on.", [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    changeSettings({ [key]: on });
    if (on && key === 'alarms') ensureAlarmPermissions();
  }

  const handleSignOut = async () => {
    await signOut(auth);
    router.replace('/sign-in');
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pb-30" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text className="profile-title" accessibilityRole="header">My profile</Text>

        <View className="profile-hero">
          <View className="profile-avatar">
            {user?.photoURL ? (
              <StyledImage source={{ uri: user.photoURL }} className="size-full" contentFit="cover" accessibilityLabel="Profile photo" />
            ) : (
              <Text className="profile-avatar-text">{getInitials(name)}</Text>
            )}
          </View>
          <View className="min-w-0 flex-1">
            <Text className="profile-name" numberOfLines={1}>{name}</Text>
            {!!user?.email && <Text className="profile-email" numberOfLines={1}>{user.email}</Text>}
          </View>
        </View>

        <View className="profile-stats">
          {statTiles.map((tile, index) => (
            <View key={tile.label} className={clsx('profile-stat', index > 0 && 'profile-stat-divider')}>
              <Text className="profile-stat-label">{tile.label}</Text>
              <Text className={clsx('profile-stat-value', tile.isGood && 'profile-stat-value-good')}>{tile.value}</Text>
            </View>
          ))}
        </View>

        <Text className="section-title" accessibilityRole="header">Settings</Text>
        <View className="settings-card">
          {SWITCHES.map((row, index) => (
            <View key={row.key} className={clsx('settings-row', index > 0 && 'settings-divider')}>
              <Ionicons name={row.icon} size={18} color={colors.ink} />
              <Text className="settings-label">{row.label}</Text>
              <Switch
                // Off while the phone blocks notifications, since nothing can go off then
                value={settings[row.key] && permitted}
                onValueChange={(on) => toggle(row.key, on)}
                disabled={loading}
                trackColor={{ true: colors.pineStrong, false: colors.hairline }}
                thumbColor="#ffffff"
                accessibilityLabel={row.label}
              />
            </View>
          ))}

          <View className="settings-divider">
            <Pressable
              className="settings-row"
              onPress={() => setReminderOpen(!reminderOpen)}
              disabled={loading}
              accessibilityRole="button"
              accessibilityState={{ expanded: reminderOpen }}
            >
              <Ionicons name="time-outline" size={18} color={colors.ink} />
              <Text className="settings-label">Default reminder</Text>
              <Text className="settings-value">
                {DEFAULT_REMINDER_OPTIONS.find((option) => option.key === settings.defaultReminder)?.label}
              </Text>
            </Pressable>
            {reminderOpen && (
              <View className="settings-panel">
                <Text className="form-helper">Picked for you when you add a deadline to a new application.</Text>
                <View className="reminder-row" accessibilityRole="radiogroup">
                  {DEFAULT_REMINDER_OPTIONS.map((option) => {
                    const isPicked = option.key === settings.defaultReminder;
                    return (
                      <Pressable
                        key={option.key}
                        className={clsx('filter-chip', isPicked && 'filter-chip-active')}
                        onPress={() => {
                          changeSettings({ defaultReminder: option.key });
                          setReminderOpen(false);
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isPicked }}
                      >
                        <Text className={clsx('filter-chip-text', isPicked && 'filter-chip-text-active')}>{option.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>

          <AiKeySettings />
        </View>

        <View className="settings-card mt-3">
          <Pressable className="settings-row" onPress={handleSignOut} accessibilityRole="button">
            <Ionicons name="log-out-outline" size={18} color={colors.urgentStrong} />
            <Text className="settings-sign-out">Sign out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

export default Profile
