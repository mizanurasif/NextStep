import { useEffect } from 'react'
import { Image, Pressable, SectionList, Text, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { styled } from 'nativewind'
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context'
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import Ionicons from '@expo/vector-icons/Ionicons'
import clsx from 'clsx'
import dayjs, { type Dayjs } from 'dayjs'
import { icons } from '@/constants/icons'
import { colors, spacing } from '@/constants/theme'
import { useAuth } from '@/lib/auth-context'
import { useApplications } from '@/lib/applications-store'
import { TYPE_META, findApplication } from '@/lib/applications'
import { keyOf, useNotificationLog, type LoggedNotification } from '@/lib/notification-log'
import { useSettings } from '@/lib/settings'
import { showToast } from '@/lib/toast'

const SafeAreaView = styled(RNSafeAreaView)

// How far a row has to be swiped before letting go deletes it
const SWIPE_TO_DELETE = 100

const groupByDay = (items: LoggedNotification[], now: Dayjs) => {
  const groupOf = (item: LoggedNotification) => {
    const date = dayjs(item.date)
    if (date.isSame(now, 'day')) return 'Today'
    return date.isSame(now.subtract(1, 'day'), 'day') ? 'Yesterday' : 'Earlier'
  }
  return ['Today', 'Yesterday', 'Earlier']
    .map((title) => ({ title, data: items.filter((item) => groupOf(item) === title) }))
    .filter((group) => group.data.length > 0)
}

// What shows behind a row while it's swiped
const DeletePanel = ({ side }: { side: 'left' | 'right' }) => (
  <View className={clsx('notif-delete', side === 'left' ? 'items-start' : 'items-end')}>
    <Ionicons name="trash-outline" size={20} color="#ffffff" />
  </View>
)

// Opened from the bell on Home: the notifications and alarms that already came (see lib/notification-log).
// Tap one to open its application, swipe it left or right to delete it
const Notifications = () => {
  const router = useRouter()
  const { user, initializing } = useAuth()
  const { applications, loading: applicationsLoading } = useApplications()
  const { settings, loading: settingsLoading, permitted } = useSettings()
  const { items, hasUnseen, loading, remove, markSeen } = useNotificationLog()

  // Also for one that comes while the list is open
  useEffect(() => {
    if (hasUnseen) markSeen()
  }, [hasUnseen, markSeen])

  if (initializing || loading) return null
  if (!user) return <Redirect href="/sign-in" />

  const now = dayjs()
  const isOff = !settingsLoading && (!settings.notifications || !permitted)

  const open = (item: LoggedNotification) => {
    if (applicationsLoading || findApplication(applications, item.applicationId)) {
      router.push({ pathname: '/application/[id]', params: { id: item.applicationId } })
    } else showToast('This application was deleted')
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="ask-header">
        <Pressable
          className="home-icon-button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Image source={icons.back} className="size-[18px]" tintColor={colors.ink} />
        </Pressable>
        <Text className="ask-title" accessibilityRole="header">Notifications</Text>
        {/* The same size as the back button, so the title stays centred */}
        <View className="size-10" />
      </View>

      <SectionList
        sections={groupByDay(items, now)}
        keyExtractor={keyOf}
        ListHeaderComponent={
          isOff ? (
            <Pressable className="notif-off" onPress={() => router.navigate('/profile')} accessibilityRole="link">
              <Ionicons name="notifications-off-outline" size={18} color={colors.ink} />
              <Text className="notif-off-text">Notifications are off. Turn them on in Profile.</Text>
            </Pressable>
          ) : null
        }
        renderSectionHeader={({ section }) => (
          <View className="app-group">
            <Text className="app-group-text">{section.title}</Text>
          </View>
        )}
        renderItem={({ item, section }) => {
          const application = findApplication(applications, item.applicationId)
          const date = dayjs(item.date)
          return (
            <Swipeable
              renderLeftActions={() => <DeletePanel side="left" />}
              renderRightActions={() => <DeletePanel side="right" />}
              leftThreshold={SWIPE_TO_DELETE}
              rightThreshold={SWIPE_TO_DELETE}
              overshootLeft={false}
              overshootRight={false}
              onSwipeableOpen={() => remove(item)}
              containerStyle={{ borderRadius: 18 }}
            >
              <Pressable
                className="notif-row"
                onPress={() => open(item)}
                accessibilityRole="button"
                // Swiping is used by screen readers themselves, so they get Delete as an action
                accessibilityActions={[{ name: 'delete', label: 'Delete' }]}
                onAccessibilityAction={({ nativeEvent }) => nativeEvent.actionName === 'delete' && remove(item)}
              >
                {/* Gray when the application was deleted */}
                <View className="coming-bar" style={{ backgroundColor: application ? TYPE_META[application.type].color : colors.hairline }} />
                <View className="coming-copy">
                  <Text className="coming-title" numberOfLines={1}>{item.title}</Text>
                  <Text className="coming-meta" numberOfLines={2}>{item.body}</Text>
                </View>
                <View className="coming-when">
                  {section.title === 'Earlier' && <Text className="coming-day">{date.format('D MMM')}</Text>}
                  <Text className="coming-time">{date.format('h:mm A')}</Text>
                </View>
              </Pressable>
            </Swipeable>
          )
        }}
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={() => <View className="h-[10px]" />}
        ListEmptyComponent={
          <View className="notif-empty">
            <Text className="notif-empty-title">No notifications yet</Text>
            <Text className="notif-empty-text">Reminders and alarms show up here after they go off.</Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
        // NativeWind has no className for SectionList
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: spacing[5], paddingBottom: spacing[12] }}
      />
    </SafeAreaView>
  )
}

export default Notifications
