import { useEffect, useRef, useState } from 'react'
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Keyboard, Switch, Alert, ActivityIndicator } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { styled } from 'nativewind'
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import clsx from 'clsx'
import dayjs from 'dayjs'
import { colors } from '@/constants/theme'
import { STAGE_META, TYPE_META } from '@/lib/applications'
import {
  canAddCustomTime,
  choicesToReminders,
  customKey,
  getCustomTimeError,
  getCustomTimesError,
  getReminderPresets,
  remindersToChoices,
  suggestCustomTime,
} from '@/lib/reminders'
import { FOLLOW_UP_DAYS, STAGES_BY_TYPE, changeStage } from '@/lib/stage-transition'
import DateTimeField from '@/components/DateTimeField'
import { ensureAlarmPermissions } from '@/lib/alarms'
import { useAiAccess, whenAllowed } from '@/lib/ai/access'
import { useSettings } from '@/lib/settings'
import { MAX_CIRCULAR_CHARS, type CircularFields } from '@/lib/ai/circular'
import { FREE_FILLS_PER_DAY } from '@/lib/ai/gemini'

const SafeAreaView = styled(RNSafeAreaView)

const TYPES: ApplicationType[] = ['job', 'university', 'professor']

// The stages that make sense when adding something new; editing offers every stage
const START_STAGES: Record<ApplicationType, ApplicationStage[]> = {
  job: ['saved', 'applied'],
  university: ['preparing', 'submitted'],
  professor: ['draft', 'sent'],
}

// Field labels change with the type, so one form fits all three
const COPY: Record<ApplicationType, { title: string; titlePlaceholder: string; org: string; orgPlaceholder: string; link: string }> = {
  job: { title: 'Role', titlePlaceholder: 'Frontend Developer', org: 'Company', orgPlaceholder: 'TechNova Ltd', link: 'Circular link' },
  university: { title: 'Program', titlePlaceholder: 'MSc Computer Science', org: 'University', orgPlaceholder: 'University of Alberta', link: 'Program page' },
  professor: { title: 'Professor', titlePlaceholder: 'Dr. Sarah Lin', org: 'Lab · University', orgPlaceholder: 'ML Lab · University of Alberta', link: 'Profile page' },
}

// Adds https:// when someone types "example.com/jobs"
const normalizeLink = (link: string) => {
  const trimmed = link.trim()
  if (!trimmed) return undefined
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

const Field = ({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) => (
  <View className="form-field">
    <Text className="form-label">{label}</Text>
    {children}
    {error ? <Text className="auth-error">{error}</Text> : null}
  </View>
)

type Props = {
  // Editing when given: every field starts from it and the type can't change
  application?: Application
  // Gets the full application for a new one, or only the edited fields for an existing one
  onSave: (input: ApplicationInput) => Promise<void>
}

// The add / edit form for every type of application
const ApplicationForm = ({ application, onSave }: Props) => {
  const router = useRouter()
  const isEditing = !!application
  const { settings } = useSettings()
  // The saved reminders as chips, worked out once when the form opens (see lib/reminders)
  const [initialReminders] = useState(() =>
    remindersToChoices(application?.reminders ?? [], application?.deadline ?? null, dayjs()),
  )

  const [type, setType] = useState<ApplicationType>(application?.type ?? 'job')
  const [stage, setStage] = useState<ApplicationStage>(application?.stage ?? 'saved')
  const [title, setTitle] = useState(application?.title ?? '')
  const [organization, setOrganization] = useState(application?.organization ?? '')
  const [link, setLink] = useState(application?.link ?? '')
  // Empty until the user picks one, so nobody saves a date they didn't choose
  const [deadline, setDeadline] = useState<Date | null>(() => (application?.deadline ? new Date(application.deadline) : null))
  // The "Remind me" switch. Off saves no reminders, but keeps the choices in case it's turned back on
  const [remindersOn, setRemindersOn] = useState(
    initialReminders.presetKeys.length > 0 || initialReminders.customTimes.length > 0,
  )
  // The user chooses presets (by key) and adds custom times. A new application starts with none;
  // the default reminder from Profile is picked when it gets a deadline (see changeDeadline)
  const [presetKeys, setPresetKeys] = useState<string[]>(initialReminders.presetKeys)
  const [customTimes, setCustomTimes] = useState<Date[]>(initialReminders.customTimes)
  // Picked at most once, so it doesn't come back after the user removes it
  const [defaultPicked, setDefaultPicked] = useState(isEditing)
  // The custom time being picked, before it's added
  const [customDraft, setCustomDraft] = useState<Date | null>(null)
  // Reminders (by preset key or custom key) that should also ring an alarm
  const [alarmKeys, setAlarmKeys] = useState<string[]>(initialReminders.alarmKeys)
  const [location, setLocation] = useState(application?.type === 'job' ? (application.location ?? '') : '')
  const [country, setCountry] = useState(application?.type === 'university' ? (application.country ?? '') : '')
  const [intake, setIntake] = useState(application?.type === 'university' ? (application.intake ?? '') : '')
  const [contactEmail, setContactEmail] = useState(application?.type === 'professor' ? application.contactEmail : '')
  const [emailSubject, setEmailSubject] = useState(application?.type === 'professor' ? (application.emailSubject ?? '') : '')
  const [researchArea, setResearchArea] = useState(application?.type === 'professor' ? (application.researchArea ?? '') : '')
  const [sentAt, setSentAt] = useState(() =>
    application?.type === 'professor' && application.sentAt ? new Date(application.sentAt) : new Date(),
  )
  const [notes, setNotes] = useState(application?.notes ?? '')
  const [showErrors, setShowErrors] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  // "Fill from a circular": the pasted text, and whether the AI is reading it or has filled the form
  const [circularOpen, setCircularOpen] = useState(false)
  const [circularText, setCircularText] = useState('')
  const [isReadingCircular, setIsReadingCircular] = useState(false)
  const [circularError, setCircularError] = useState('')
  // The circular the form was filled from, saved with a new application so the research agent can read it
  const [circular, setCircular] = useState<CircularSource | null>(null)
  // Whether the circular reader can be used (own key, or free fills left) and the reader itself
  const { circular: circularAccess, freeFillsLeft, readCircular } = useAiAccess()

  // Notes is the last field, so showing it while typing means scrolling to the end
  const scrollRef = useRef<ScrollView>(null)
  const notesFocused = useRef(false)
  const scrollToNotes = () => scrollRef.current?.scrollToEnd({ animated: true })

  // The keyboard finishes opening after the focus event, so scroll again once it's up
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      if (notesFocused.current) scrollToNotes()
    })
    return () => subscription.remove()
  }, [])

  const copy = COPY[type]
  const isProfessor = type === 'professor'
  const stageOptions = isEditing ? STAGES_BY_TYPE[type] : START_STAGES[type]
  // Any stage past "draft" means the email went out, so it has a sent date
  const emailSent = isProfessor && stage !== 'draft'
  // Required until it's sent (saved, preparing, draft). After that the app no longer shows the deadline
  const needsDeadline = stage === START_STAGES[type][0]
  const now = dayjs()
  // Without a deadline, reminders are only limited by the current time
  const deadlineDay = deadline ? dayjs(deadline) : null
  // The reminder rows, all ruled by lib/reminders. The presets follow the deadline: a far one offers
  // 1 week / 3 days / 1 day / on the day, a close one just 1 hour. Without a deadline there's nothing to count
  // back from, so only custom times are offered
  const reminderChoices = remindersOn ? { presetKeys, customTimes, alarmKeys } : { presetKeys: [], customTimes: [], alarmKeys: [] }
  const presets = deadlineDay ? getReminderPresets(deadlineDay, now) : []
  const reminderRows = [
    ...presets.map((preset) => ({
      key: preset.key,
      label: preset.label,
      time: dayjs(deadline).subtract(preset.minutesBefore, 'minute'),
      isOn: presetKeys.includes(preset.key),
      isCustom: false,
      onPress: () => togglePreset(preset.key),
    })),
    // Always on; a tap removes it
    ...customTimes.map((time) => ({
      key: customKey(time),
      label: 'Your own time',
      time: dayjs(time),
      isOn: true,
      isCustom: true,
      onPress: () => setCustomTimes((current) => current.filter((t) => t !== time)),
    })),
  ]
  const pickedCount = reminderRows.filter((row) => row.isOn).length
  const canAddTime = canAddCustomTime(deadlineDay, now)
  const draftError = customDraft ? getCustomTimeError(customDraft, deadlineDay, now) : ''

  const errors = {
    title: title.trim() ? '' : `Enter the ${copy.title.toLowerCase()}`,
    organization: organization.trim() ? '' : `Enter the ${copy.org.split(' ')[0].toLowerCase()}`,
    contactEmail: !isProfessor || contactEmail.trim().includes('@') ? '' : 'Enter a valid email address',
    deadline: needsDeadline && !deadline ? 'Pick a deadline' : '',
    reminders: getCustomTimesError(reminderChoices.customTimes, deadlineDay, now),
  }
  // Also shown above the save button, as the field itself may be scrolled out of sight
  const firstError = errors.title || errors.organization || errors.contactEmail || errors.deadline || errors.reminders
  const isValid = !firstError

  const changeType = (next: ApplicationType) => {
    setType(next)
    setStage(START_STAGES[next][0])
    setShowErrors(false)
  }

  // Also picks the default reminder from Profile, the first time the deadline is far enough away for it.
  // Reminders the user already chose are left alone
  const changeDeadline = (next: Date) => {
    setDeadline(next)
    const { defaultReminder } = settings
    if (defaultPicked || presetKeys.length > 0 || customTimes.length > 0) return
    if (!getReminderPresets(next, dayjs()).some((preset) => preset.key === defaultReminder)) return
    setPresetKeys([defaultReminder])
    setRemindersOn(true)
    setDefaultPicked(true)
  }

  // Only fills what the circular states, so anything already typed stays unless the AI found a value;
  // the summary is added to the notes rather than replacing them
  const applyCircular = (fields: CircularFields) => {
    changeType(fields.type)
    if (fields.title) setTitle(fields.title)
    if (fields.organization) setOrganization(fields.organization)
    if (fields.link) setLink(fields.link)
    if (fields.location) setLocation(fields.location)
    if (fields.country) setCountry(fields.country)
    if (fields.intake) setIntake(fields.intake)
    if (fields.contactEmail) setContactEmail(fields.contactEmail)
    if (fields.researchArea) setResearchArea(fields.researchArea)
    if (fields.deadline) changeDeadline(new Date(fields.deadline))
    const summary = fields.summary
    if (summary) setNotes((current) => (current.trim() ? `${current.trim()}\n\n${summary}` : summary))
  }

  const fillFromCircular = async () => {
    if (isReadingCircular) return
    setIsReadingCircular(true)
    setCircularError('')
    try {
      // The user's own key when they have one, otherwise a free Gemini fill (see lib/ai/access)
      const { fields, headings } = await readCircular(circularText)
      applyCircular(fields)
      setCircular({ text: circularText.trim(), headings })
      setCircularOpen(false)
    } catch (error) {
      setCircularError(error instanceof Error ? error.message : 'Could not read the circular')
    } finally {
      setIsReadingCircular(false)
    }
  }

  const togglePreset = (key: string) =>
    setPresetKeys((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]))

  const setAlarm = (key: string, on: boolean) => {
    // The first alarm is when exact-alarm / full-screen access matters, so ask then
    if (on && alarmKeys.length === 0) ensureAlarmPermissions()
    setAlarmKeys((current) => (on ? [...current.filter((k) => k !== key), key] : current.filter((k) => k !== key)))
  }

  // The gray line under "Remind me"
  const getReminderSummary = () => {
    if (!remindersOn) return 'Get notified before the deadline'
    if (pickedCount > 0) return pickedCount === 1 ? '1 reminder' : `${pickedCount} reminders`
    return canAddTime ? 'Pick one or more below' : 'No time left before the deadline'
  }

  // Opens the time picker at a sensible starting time
  const startCustom = () => setCustomDraft(suggestCustomTime(deadlineDay, now))

  const addCustom = () => {
    if (!customDraft || draftError) return
    setCustomTimes((current) => [...current, customDraft].sort((a, b) => a.getTime() - b.getTime()))
    setCustomDraft(null)
  }

  // A new application gets every field; an edit only the ones this form changes, so the rest
  // (interview, documents, salary…) stays as it is
  const buildInput = (): ApplicationInput => {
    const common = {
      title: title.trim(),
      organization: organization.trim(),
      link: normalizeLink(link),
      notes: notes.trim() || undefined,
      deadline: deadline ? deadline.toISOString() : null,
      reminders: choicesToReminders(reminderChoices, deadlineDay, now),
    }
    // The stage's dates and timeline, worked out the same way as the stage chips on the detail screen.
    // The follow-up nudge is automatic (see lib/notifications), so the reminders are only the user's own
    const moved = changeStage(application ?? { type }, stage, { sentAt: emailSent ? sentAt : undefined })

    if (moved.type === 'job') {
      const fields = { ...common, ...moved, location: location.trim() || undefined }
      return isEditing ? fields : { ...fields, interviewAt: null }
    }

    if (moved.type === 'university') {
      const fields = { ...common, ...moved, country: country.trim() || undefined, intake: intake.trim() || undefined }
      if (isEditing) return fields as ApplicationInput
      return { ...fields, documents: [] }
    }

    return {
      ...common,
      ...moved,
      contactEmail: contactEmail.trim(),
      emailSubject: emailSubject.trim() || undefined,
      researchArea: researchArea.trim() || undefined,
    }
  }

  const handleSave = async () => {
    if (isSaving) return
    if (!isValid) {
      setShowErrors(true)
      return
    }
    setIsSaving(true)
    try {
      // Only a new application gets the circular; an edit would otherwise clear the one already saved
      const input = buildInput()
      await onSave(!isEditing && circular ? { ...input, circular } : input)
    } catch (error) {
      Alert.alert('Could not save', error instanceof Error ? error.message : 'Please try again')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <Stack.Screen options={{ presentation: 'modal' }} />
      {/* Android draws edge-to-edge, so the window no longer shrinks for the keyboard on its own;
          padding the form on both platforms keeps the fields above it */}
      <KeyboardAvoidingView className="flex-1" behavior="padding">
        <View className="form-header">
          <Pressable className="form-header-side" onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
            <Text className="form-cancel">Cancel</Text>
          </Pressable>
          <Text className="form-title" accessibilityRole="header">{isEditing ? `Edit ${application?.type}` : 'New application'}</Text>
          {/* As wide as Cancel, so the title stays in the middle */}
          <View className="form-header-side" />
        </View>

        <ScrollView ref={scrollRef} contentContainerClassName="gap-4 px-5 py-4" keyboardShouldPersistTaps="handled">
          {/* AI fills the form from a pasted circular; the user still checks everything and saves.
              Out of free fills and no key of their own: dimmed, and a tap says why */}
          {!isEditing && !circularOpen && (
            <Pressable
              className={clsx('circular-card', !circularAccess.allowed && 'opacity-50')}
              onPress={whenAllowed(circularAccess, () => setCircularOpen(true))}
              accessibilityRole="button"
              accessibilityState={{ disabled: !circularAccess.allowed }}
            >
              <Ionicons name="sparkles-outline" size={18} color={colors.pineStrong} />
              <View className="flex-1">
                <Text className="circular-title">Fill from a circular</Text>
                <Text className="circular-text">Paste a job post and we fill the form</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.ink} />
            </Pressable>
          )}
          {circularOpen && (
            <Field label="Paste the circular" error={circularError}>
              <TextInput
                className="form-input max-h-60"
                value={circularText}
                onChangeText={setCircularText}
                placeholder="Copy the whole job post, program page or professor profile and paste it here"
                placeholderTextColor={colors.inkSubtle}
                multiline
                textAlignVertical="top"
                maxLength={MAX_CIRCULAR_CHARS}
                editable={!isReadingCircular}
                autoFocus
              />
              <View className="flex-row gap-2">
                <Pressable
                  className="filter-chip"
                  onPress={() => {
                    setCircularOpen(false)
                    setCircularError('')
                  }}
                  disabled={isReadingCircular}
                  hitSlop={{ top: 6, bottom: 6 }}
                  accessibilityRole="button"
                >
                  <Text className="filter-chip-text">Cancel</Text>
                </Pressable>
                <Pressable
                  className={clsx('filter-chip filter-chip-active flex-row items-center gap-2', (!circularText.trim() || isReadingCircular) && 'opacity-50')}
                  onPress={fillFromCircular}
                  disabled={!circularText.trim() || isReadingCircular}
                  hitSlop={{ top: 6, bottom: 6 }}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !circularText.trim() || isReadingCircular, busy: isReadingCircular }}
                >
                  {isReadingCircular && <ActivityIndicator size="small" color={colors.onInk} />}
                  <Text className="filter-chip-text filter-chip-text-active">{isReadingCircular ? 'Reading…' : 'Fill form'}</Text>
                </Pressable>
              </View>
              {freeFillsLeft !== null && (
                <Text className="form-helper">
                  Free AI: {freeFillsLeft} of {FREE_FILLS_PER_DAY} fills left today. Add your own key in Profile for unlimited.
                </Text>
              )}
            </Field>
          )}
          {circular && !circularOpen && (
            <Text className="form-helper">Filled from the circular by AI. Check every field, especially the deadline, before saving.</Text>
          )}

          {/* The type decides which fields exist, so it's only picked when creating;
              while editing it can't change, so the picker is hidden */}
          {!isEditing && (
            <Field label="Type">
              <View className="type-picker" accessibilityRole="radiogroup">
                {TYPES.map((option) => {
                  const isActive = type === option
                  return (
                    <Pressable
                      key={option}
                      className={clsx('type-option', isActive && 'type-option-active')}
                      onPress={() => changeType(option)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isActive }}
                    >
                      <Text className={clsx('type-option-text', isActive && 'type-option-text-active')}>{TYPE_META[option].label}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </Field>
          )}

          <Field label={copy.title} error={showErrors ? errors.title : ''}>
            <TextInput
              className={clsx('form-input', showErrors && errors.title && 'form-input-error')}
              value={title}
              onChangeText={setTitle}
              placeholder={copy.titlePlaceholder}
              placeholderTextColor={colors.inkSubtle}
              autoCapitalize="words"
            />
          </Field>

          <Field label={copy.org} error={showErrors ? errors.organization : ''}>
            <TextInput
              className={clsx('form-input', showErrors && errors.organization && 'form-input-error')}
              value={organization}
              onChangeText={setOrganization}
              placeholder={copy.orgPlaceholder}
              placeholderTextColor={colors.inkSubtle}
              autoCapitalize="words"
            />
          </Field>

          {isProfessor && (
            <>
              <Field label="Email address" error={showErrors ? errors.contactEmail : ''}>
                <TextInput
                  className={clsx('form-input', showErrors && errors.contactEmail && 'form-input-error')}
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  placeholder="name@university.edu"
                  placeholderTextColor={colors.inkSubtle}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </Field>
              <Field label="Email subject">
                <TextInput
                  className="form-input"
                  value={emailSubject}
                  onChangeText={setEmailSubject}
                  placeholder="Prospective MSc student – interest in your lab"
                  placeholderTextColor={colors.inkSubtle}
                />
              </Field>
              <Field label="Research area">
                <TextInput
                  className="form-input"
                  value={researchArea}
                  onChangeText={setResearchArea}
                  placeholder="Machine learning, NLP"
                  placeholderTextColor={colors.inkSubtle}
                />
              </Field>
            </>
          )}

          <Field label={copy.link}>
            <TextInput
              className="form-input"
              value={link}
              onChangeText={setLink}
              placeholder="https://…"
              placeholderTextColor={colors.inkSubtle}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
          </Field>

          {type === 'job' && (
            <Field label="Location">
              <TextInput
                className="form-input"
                value={location}
                onChangeText={setLocation}
                placeholder="Dhaka, Remote"
                placeholderTextColor={colors.inkSubtle}
              />
            </Field>
          )}

          {type === 'university' && (
            <View className="flex-row gap-2.5">
              <View className="flex-1">
                <Field label="Country">
                  <TextInput className="form-input" value={country} onChangeText={setCountry} placeholder="Canada" placeholderTextColor={colors.inkSubtle} />
                </Field>
              </View>
              <View className="flex-1">
                <Field label="Intake">
                  <TextInput className="form-input" value={intake} onChangeText={setIntake} placeholder="Fall 2027" placeholderTextColor={colors.inkSubtle} />
                </Field>
              </View>
            </View>
          )}

          <Field label="Stage">
            <View className="reminder-row">
              {stageOptions.map((option) => (
                <Pressable
                  key={option}
                  className={clsx('filter-chip', stage === option && 'filter-chip-active')}
                  onPress={() => setStage(option)}
                  hitSlop={{ top: 4, bottom: 4 }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: stage === option }}
                >
                  <Text className={clsx('filter-chip-text', stage === option && 'filter-chip-text-active')}>{STAGE_META[option].label === 'Waiting' ? 'Sent' : STAGE_META[option].label}</Text>
                </Pressable>
              ))}
            </View>
          </Field>

          {emailSent && (
            <Field label="Email sent on">
              <DateTimeField label="Email sent on" value={sentAt} onChange={setSentAt} withTime={false} />
              <Text className="form-helper">You&apos;ll be reminded to follow up after {FOLLOW_UP_DAYS} days.</Text>
            </Field>
          )}

          <Field label={needsDeadline ? 'Deadline' : 'Deadline (optional)'} error={showErrors ? errors.deadline : ''}>
            <DateTimeField label="Deadline" value={deadline} onChange={changeDeadline} hasError={showErrors && !!errors.deadline} />
          </Field>

          <View className="gap-[10px]">
            <View className="remind-head">
              <View className="flex-1">
                <Text className="remind-title">Remind me</Text>
                <Text className="form-helper">{getReminderSummary()}</Text>
              </View>
              <Switch
                value={remindersOn}
                onValueChange={setRemindersOn}
                trackColor={{ true: colors.pineStrong, false: colors.hairline }}
                thumbColor="#ffffff"
                accessibilityLabel="Remind me"
              />
            </View>

            {/* One row per reminder: tap it to pick it, tap its bell to ring an alarm too */}
            {remindersOn && (reminderRows.length > 0 || canAddTime) && (
              <View className="remind-card">
                {reminderRows.map((row, index) => {
                  const isAlarm = alarmKeys.includes(row.key)
                  const when = row.time.format('ddd, D MMM, h:mm A')
                  return (
                    <View key={row.key} className={clsx('remind-row', index > 0 && 'remind-row-divider')}>
                      <Pressable
                        className="remind-pick"
                        onPress={row.onPress}
                        accessibilityRole={row.isCustom ? 'button' : 'checkbox'}
                        accessibilityState={row.isCustom ? undefined : { checked: row.isOn }}
                        accessibilityLabel={row.isCustom ? `Remove reminder at ${when}` : `${row.label}, ${when}`}
                      >
                        <Ionicons
                          name={row.isCustom ? 'close-circle' : row.isOn ? 'checkmark-circle' : 'ellipse-outline'}
                          size={22}
                          color={row.isOn ? colors.ink : colors.inkSubtle}
                        />
                        <View className="flex-1">
                          <Text className="remind-label">{row.label}</Text>
                          <Text className="form-helper">{when}</Text>
                        </View>
                      </Pressable>
                      {row.isOn && (
                        <Pressable
                          className={clsx('remind-bell', isAlarm && 'remind-bell-on')}
                          onPress={() => setAlarm(row.key, !isAlarm)}
                          hitSlop={4}
                          accessibilityRole="switch"
                          accessibilityState={{ checked: isAlarm }}
                          accessibilityLabel={`Ring an alarm too, ${when}`}
                        >
                          <Ionicons name={isAlarm ? 'alarm' : 'notifications-outline'} size={18} color={isAlarm ? colors.onInk : colors.inkMuted} />
                        </Pressable>
                      )}
                    </View>
                  )
                })}
                {customDraft ? (
                  <View className={clsx('remind-draft', reminderRows.length > 0 && 'remind-row-divider')}>
                    <DateTimeField label="Your own time" value={customDraft} onChange={setCustomDraft} />
                    {draftError ? <Text className="auth-error">{draftError}</Text> : null}
                    <View className="flex-row gap-2">
                      <Pressable className="filter-chip" onPress={() => setCustomDraft(null)} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="button">
                        <Text className="filter-chip-text">Cancel</Text>
                      </Pressable>
                      <Pressable
                        className={clsx('filter-chip filter-chip-active', draftError && 'opacity-50')}
                        onPress={addCustom}
                        disabled={!!draftError}
                        hitSlop={{ top: 6, bottom: 6 }}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !!draftError }}
                      >
                        <Text className="filter-chip-text filter-chip-text-active">Add reminder</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  canAddTime && (
                    <View className={clsx('remind-row', reminderRows.length > 0 && 'remind-row-divider')}>
                      <Pressable className="remind-pick" onPress={startCustom} accessibilityRole="button">
                        <Ionicons name="add" size={22} color={colors.inkMuted} />
                        <Text className="remind-add">Add your own time</Text>
                      </Pressable>
                    </View>
                  )
                )}
              </View>
            )}

            {showErrors && errors.reminders ? <Text className="auth-error">{errors.reminders}</Text> : null}
            {remindersOn && pickedCount > 0 && (
              <Text className="form-helper">
                {settings.alarms ? 'Tap the bell to ring an alarm too.' : 'Alarms are off in Profile, so an alarm shows without sound.'}
              </Text>
            )}
            {remindersOn && !deadline && <Text className="form-helper">Pick a deadline to see more choices.</Text>}
            {!settings.notifications ? (
              <Text className="form-helper">
                {settings.alarms ? 'Notifications are off in Profile, so only alarms go off.' : 'Notifications are off in Profile, so nothing goes off.'}
              </Text>
            ) : (
              deadline && needsDeadline && <Text className="form-helper">You&apos;ll always be notified when the deadline passes.</Text>
            )}
          </View>

          <Field label="Notes">
            <TextInput
              // As tall as its text (one line when empty), up to about 10 lines, then it scrolls
              className="form-input max-h-60"
              value={notes}
              onChangeText={setNotes}
              onFocus={() => {
                notesFocused.current = true
                scrollToNotes()
              }}
              onBlur={() => {
                notesFocused.current = false
              }}
              // Keeps the line being typed above the keyboard as the box grows
              onContentSizeChange={() => notesFocused.current && scrollToNotes()}
              placeholder="Anything to remember"
              placeholderTextColor={colors.inkSubtle}
              multiline
              textAlignVertical="top"
            />
          </Field>
        </ScrollView>

        <View className="form-footer">
          {showErrors && firstError ? <Text className="auth-error mb-2 text-center">{firstError}</Text> : null}
          <Pressable
            className={clsx('form-save', (!isValid || isSaving) && 'form-save-disabled')}
            onPress={handleSave}
            disabled={isSaving}
            accessibilityRole="button"
            accessibilityState={{ disabled: isSaving, busy: isSaving }}
          >
            <Text className="form-save-text">{isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Save application'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export default ApplicationForm
