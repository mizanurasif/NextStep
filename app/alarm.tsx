import { useEffect, useState } from 'react'
import { View, Text, Pressable } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { styled } from 'nativewind'
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context'
import dayjs from 'dayjs'
import type { Notification } from 'react-native-notify-kit'
import { SNOOZE_MINUTES, getAlarm, getAlarmTitle, snoozeAlarm, stopAlarm } from '@/lib/alarms'
import { TYPE_META, findApplication } from '@/lib/applications'
import { useApplications } from '@/lib/applications-store'
import { getStatus } from '@/lib/status'
import { ProgressDots } from '@/components/detail/DetailParts'

const SafeAreaView = styled(RNSafeAreaView)

// The full-screen ringing alarm (Android): shows what it's about, with Open, Stop and Snooze
const AlarmScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { applications } = useApplications()
  const [alarm, setAlarm] = useState<Notification | null>(null)
  const [now, setNow] = useState(() => dayjs())

  useEffect(() => {
    getAlarm(id).then((found) => {
      // Already stopped (from the notification, or it timed out): nothing to show
      if (!found) router.back()
      else setAlarm(found)
    })
  }, [id, router])

  useEffect(() => {
    const timer = setInterval(() => setNow(dayjs()), 1000)
    return () => clearInterval(timer)
  }, [])

  const applicationId = alarm?.data?.applicationId
  // Missing while the list is still loading, or when the application was deleted
  const application = typeof applicationId === 'string' ? findApplication(applications, applicationId) : undefined

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'))

  const stop = async () => {
    await stopAlarm(id)
    close()
  }

  const snooze = async () => {
    if (alarm) await snoozeAlarm(alarm)
    close()
  }

  const openApplication = async () => {
    await stopAlarm(id)
    if (typeof applicationId === 'string' && applicationId) {
      router.replace({ pathname: '/application/[id]', params: { id: applicationId } })
    } else close()
  }

  return (
    <SafeAreaView className="flex-1 items-center bg-pine px-6 pb-6 pt-[30px]">
      <Stack.Screen options={{ presentation: 'fullScreenModal', gestureEnabled: false, animation: 'fade' }} />
      <StatusBar style="light" />

      <Text className="attention-label">Reminder · {now.format('ddd D MMM')}</Text>
      <Text className="alarm-time" numberOfLines={1} adjustsFontSizeToFit>{now.format('h:mm')}</Text>

      {alarm && (
        <View className="alarm-card">
          <View className="alarm-chips">
            {application && (
              <View className="alarm-chip">
                <Text className="alarm-chip-text">{TYPE_META[application.type].label}</Text>
              </View>
            )}
            {/* Why it's ringing: "Due in 3 days", "Due today at 11:59 PM" */}
            <View className="alarm-chip-due">
              <Text className="alarm-chip-due-text">{getAlarmTitle(alarm) || 'Alarm'}</Text>
            </View>
          </View>
          {/* Without the application, the alarm's own text still says which one it is */}
          <Text className="alarm-title" numberOfLines={2} accessibilityRole="header">{application?.title ?? alarm.body}</Text>
          {application && (
            <>
              <Text className="alarm-subtitle" numberOfLines={1}>{application.organization}</Text>
              <ProgressDots steps={getStatus(application, now).steps} />
            </>
          )}
        </View>
      )}

      <View className="alarm-actions">
        <Pressable className="alarm-open" onPress={openApplication} accessibilityRole="button">
          <Text className="alarm-open-text">Open application</Text>
        </Pressable>
        <Pressable className="alarm-stop" onPress={stop} accessibilityRole="button">
          <Text className="alarm-stop-text">Stop</Text>
        </Pressable>
        <Pressable className="alarm-snooze" onPress={snooze} hitSlop={12} accessibilityRole="button">
          <Text className="alarm-snooze-text">Snooze {SNOOZE_MINUTES} min</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  )
}

export default AlarmScreen
