import { Fragment, useState, type ReactNode } from 'react'
import { View, Text, Image, Pressable, Alert, Platform } from 'react-native'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useApplications } from '@/lib/applications-store'
import clsx from 'clsx'
import dayjs, { type Dayjs } from 'dayjs'
import { colors } from '@/constants/theme'
import { icons } from '@/constants/icons'
import { STAGE_META, TYPE_META, getTimeDistance } from '@/lib/applications'
import { formatReminder, getFireTime } from '@/lib/reminders'
import { getStatus } from '@/lib/status'

// Alert buttons do nothing on web, so fall back to the browser's confirm dialog there
const confirmDelete = (title: string, onConfirm: () => void) => {
  const message = `“${title}” will be deleted, with its reminders. This can't be undone.`
  if (Platform.OS === 'web') {
    if (window.confirm(`Delete application?\n\n${message}`)) onConfirm()
    return
  }
  Alert.alert('Delete application?', message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ])
}

// Back on the left, the type in the middle, and Edit / Delete on the right when there's an application
export const DetailTopBar = ({ type, application }: { type: ApplicationType; application?: Application }) => {
  const router = useRouter()
  const { deleteApplication } = useApplications()
  const [isDeleting, setIsDeleting] = useState(false)
  const meta = TYPE_META[type]

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))

  const handleDelete = () => {
    if (!application) return
    confirmDelete(application.title, () => {
      setIsDeleting(true)
      try {
        deleteApplication(application.id)
        goBack()
      } catch (error) {
        Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again')
        setIsDeleting(false)
      }
    })
  }

  return (
    <View className="detail-topbar">
      {/* Equal-width sides keep the type chip centred */}
      <View className="flex-1 flex-row">
        <Pressable className="home-icon-button" onPress={goBack} accessibilityRole="button" accessibilityLabel="Back">
          <Image source={icons.back} className="size-[18px]" tintColor={colors.ink} />
        </Pressable>
      </View>
      <View className={clsx('type-chip', meta.chipClass)}>
        <Text className="type-chip-text">{meta.label}</Text>
      </View>
      <View className="flex-1 flex-row justify-end gap-2">
        {application && (
          <>
            <Pressable
              className="home-icon-button"
              onPress={() => router.push({ pathname: '/application/edit/[id]', params: { id: application.id } })}
              disabled={isDeleting}
              accessibilityRole="button"
              accessibilityLabel="Edit application"
            >
              <Ionicons name="create-outline" size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              className="home-icon-button"
              onPress={handleDelete}
              disabled={isDeleting}
              accessibilityRole="button"
              accessibilityLabel="Delete application"
              accessibilityState={{ disabled: isDeleting, busy: isDeleting }}
            >
              <Ionicons name="trash-outline" size={18} color={colors.destructive} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  )
}

export const SectionTitle = ({ children }: { children: ReactNode }) => (
  <Text className="section-title" accessibilityRole="header">{children}</Text>
)

const DAY = 'ddd, D MMM'

// What the green card says: a label, the date (or outcome), its time, and a countdown.
// Which date (or outcome) it is comes from lib/status; this only words it:
//   deadline  → "Deadline" · "Fri, 11 Dec" · "11:59 PM" + "3 days left"
//   applied   → "Applied on" · "Wed, 2 Dec" · "9:30 AM" + "2 days ago"
//   follow_up → "No reply yet" · "Time to follow up" + "2 days ago"
//   outcome   → "Decision" · "Admitted"
export const getKeyDateCard = (
  application: Application,
  now: Dayjs,
): { label: string; value: string; time?: string; countdown?: ReturnType<typeof getTimeDistance> } => {
  const { keyDate: key, phase } = getStatus(application, now)
  // Nothing to show a date for yet
  if (!key) return { label: STAGE_META[application.stage].label, value: phase === 'waiting' ? 'Waiting to hear' : 'No deadline yet' }

  const onDay = (label: string, date: string) => ({ label, value: dayjs(date).format(DAY), countdown: getTimeDistance(date, now) })
  const atTime = (label: string, date: string) => ({ ...onDay(label, date), time: dayjs(date).format('h:mm A') })

  switch (key.kind) {
    case 'interview':
      return atTime('Interview', key.date)
    case 'applied':
      return atTime('Applied on', key.date)
    case 'submitted':
      return atTime('Submitted on', key.date)
    case 'deadline':
      if (key.live && !dayjs(key.date).isAfter(now)) return atTime('Deadline passed', key.date)
      return atTime(key.forOffer ? 'Reply to the offer by' : 'Deadline', key.date)
    case 'follow_up':
      if (key.due) {
        // The stage can be set before the follow-up date; "5 days left" would be confusing then
        const isLate = !!key.date && !dayjs(key.date).isAfter(now)
        return { label: 'No reply yet', value: 'Time to follow up', countdown: isLate ? getTimeDistance(key.date!, now) : undefined }
      }
      return key.date ? onDay('Follow up on', key.date) : { label: 'Email sent', value: 'Waiting to hear' }
    case 'replied':
      return key.date ? onDay('Replied on', key.date) : { label: 'Email', value: 'They replied' }
    case 'outcome':
      if (key.outcome === 'not_selected') return { label: 'Outcome', value: 'Not selected this time' }
      if (key.outcome === 'admitted') return { label: 'Decision', value: 'Admitted' }
      if (key.outcome === 'not_admitted') return { label: 'Decision', value: 'Not admitted this time' }
      return { label: 'Decision', value: 'Declined' }
  }
}

// The progress dots on dark green, here and on the ringing alarm.
// A line runs from each dot to the next, light up to the step you've reached
export const ProgressDots = ({ steps }: { steps: ReturnType<typeof getStatus>['steps'] }) => (
  <View className="key-card-steps" accessibilityLabel="Progress">
    {steps.map((step, index) => (
      <Fragment key={step.label}>
        {index > 0 && <View className={clsx('key-card-line', (step.state === 'done' || step.state === 'current') && 'key-card-line-done')} />}
        {step.state === 'current' ? (
          <View className="key-card-dot-ring">
            <View className="key-card-dot-current" />
          </View>
        ) : step.state === 'failed' ? (
          <Ionicons name="close-circle" size={16} color={colors.onPine} />
        ) : (
          <View className={clsx('key-card-dot', step.state === 'done' && 'key-card-dot-done')} />
        )}
      </Fragment>
    ))}
  </View>
)

type CardAction = { label: string; onPress: () => void }

// The green card: the date that matters most, the progress, and the main button (open the link, write the email…)
export const KeyDateCard = ({ application, now, action }: { application: Application; now: Dayjs; action?: CardAction | null }) => {
  const { label, value, time, countdown } = getKeyDateCard(application, now)
  const { steps } = getStatus(application, now)

  return (
    <View className="key-card">
      <Text className="attention-label">{label}</Text>
      <View className="key-card-main">
        <View className="min-w-0 flex-1">
          <Text className="key-card-value">{value}</Text>
          {time && <Text className="key-card-time">{time}</Text>}
        </View>
        {countdown && (
          <View className="items-end">
            {/* "5h 20m" is too long for the big number */}
            <Text className={clsx('key-card-number', countdown.value.length > 3 && 'key-card-number-long')}>{countdown.value}</Text>
            <Text className="key-card-unit">{[countdown.unit, countdown.inPast ? 'ago' : 'left'].filter(Boolean).join(' ')}</Text>
          </View>
        )}
      </View>

      <ProgressDots steps={steps} />
      <View className="key-card-labels">
        {steps.map((step) => (
          <Text key={step.label} className="key-card-label" numberOfLines={1}>{step.label}</Text>
        ))}
      </View>

      {action && (
        <Pressable className="key-card-action" onPress={action.onPress} accessibilityRole="button">
          <Text className="key-card-action-text">{action.label}</Text>
        </Pressable>
      )}
    </View>
  )
}

type InfoRow = { label: string; value?: string | null; onPress?: () => void }

// The "Additional details" list. Rows without a value are left out; a row with onPress can be tapped
export const InfoRows = ({ rows }: { rows: InfoRow[] }) => {
  const visible = rows.filter((row) => row.value)
  if (visible.length === 0) return null

  return (
    <>
      <SectionTitle>Additional details</SectionTitle>
      <View className="info-card">
        {visible.map((row, index) => (
          <Pressable
            key={row.label}
            className={clsx('info-row', index < visible.length - 1 && 'info-row-divider')}
            onPress={row.onPress}
            disabled={!row.onPress}
            accessibilityRole={row.onPress ? 'link' : undefined}
          >
            <Text className="info-label">{row.label}</Text>
            <Text className={clsx('info-value', row.onPress && 'info-value-link')} numberOfLines={2}>{row.value}</Text>
          </Pressable>
        ))}
      </View>
    </>
  )
}

// One row per reminder: what it is, the exact time it goes off, and a bell or an alarm clock.
// They're changed in the edit form
export const Reminders = ({ application }: { application: Application }) => {
  if (application.reminders.length === 0) return null
  // The same rule as lib/reminder-plan: none go off once it's finished, or once the deadline no longer matters
  const { phase, liveDeadline } = getStatus(application)
  const isSilent = phase === 'closed' || (!!application.deadline && !liveDeadline)

  return (
    <>
      <SectionTitle>Reminders</SectionTitle>
      <View className="info-card">
        {application.reminders.map((reminder, index) => {
          const time = getFireTime(reminder, application.deadline)
          return (
            <View key={reminder.id} className={clsx('info-row', index < application.reminders.length - 1 && 'info-row-divider')}>
              <View className="flex-1">
                <Text className="remind-label">{formatReminder(reminder)}</Text>
                {time && <Text className="form-helper">{dayjs(time).format(`${DAY}, h:mm A`)}</Text>}
              </View>
              {!reminder.enabled && <Text className="form-helper">Off</Text>}
              <Ionicons
                name={reminder.alarm ? 'alarm' : 'notifications-outline'}
                size={18}
                color={reminder.alarm ? colors.ink : colors.inkMuted}
                accessibilityLabel={reminder.alarm ? 'Notification and alarm' : 'Notification'}
              />
            </View>
          )
        })}
      </View>
      {isSilent && <Text className="form-helper mt-2">These no longer go off at this stage.</Text>}
    </>
  )
}

// Newest event first, so the latest news is at the top. The dots are in the type's color
export const Timeline = ({ application }: { application: Application }) => {
  if (application.timeline.length === 0) return null
  const sorted = [...application.timeline].sort((a, b) => dayjs(b.date).valueOf() - dayjs(a.date).valueOf())
  const color = { backgroundColor: TYPE_META[application.type].color }

  return (
    <>
      <SectionTitle>Timeline</SectionTitle>
      {sorted.map((event, index) => (
        <View key={event.id} className="timeline-item">
          <View className="timeline-rail">
            <View className="timeline-dot" style={color}>
              <Ionicons name="checkmark" size={12} color="#ffffff" />
            </View>
            {index < sorted.length - 1 && <View className="timeline-line" style={color} />}
          </View>
          <View className={clsx('timeline-body', index < sorted.length - 1 && 'pb-[18px]')}>
            <Text className="timeline-title">{event.title}</Text>
            {event.detail ? <Text className="form-helper">{event.detail}</Text> : null}
          </View>
          <Text className="timeline-date">{dayjs(event.date).format('D MMM YYYY')}</Text>
        </View>
      ))}
    </>
  )
}

const NOTES_PREVIEW_LINES = 4
// 21px lines for 14px text, set directly because the `leading-5` class came out as a huge gap
const NOTES_LINE = { lineHeight: 21 }

// Takes only the room the text needs: runs of blank lines shrink to one, and long notes show
// the first few lines with "Show more"
export const Notes = ({ notes }: { notes?: string }) => {
  const [expanded, setExpanded] = useState(false)
  const [isLong, setIsLong] = useState(false)
  const text = notes?.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!text) return null

  return (
    <>
      <SectionTitle>Notes</SectionTitle>
      <View className="notes-card">
        <View>
          {/* An invisible full-length copy counts the lines; the visible one may be cut short,
              and a cut-short Text only reports its visible lines on iOS */}
          <Text
            className="notes-text absolute left-0 right-0 opacity-0"
            style={NOTES_LINE}
            onTextLayout={(event) => setIsLong(event.nativeEvent.lines.length > NOTES_PREVIEW_LINES)}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
          >
            {text}
          </Text>
          <Text className="notes-text" style={NOTES_LINE} numberOfLines={expanded ? undefined : NOTES_PREVIEW_LINES}>
            {text}
          </Text>
        </View>
        {isLong && (
          <Pressable onPress={() => setExpanded((value) => !value)} accessibilityRole="button" hitSlop={8} className="mt-2 self-start">
            <Text className="notes-more">{expanded ? 'Show less' : 'Show more'}</Text>
          </Pressable>
        )}
      </View>
    </>
  )
}
