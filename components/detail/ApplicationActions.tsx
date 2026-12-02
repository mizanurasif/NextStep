import { View, Text, Pressable, ScrollView, Alert } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import clsx from 'clsx'
import { router } from 'expo-router'
import { colors } from '@/constants/theme'
import { useApplications } from '@/lib/applications-store'
import { STAGE_META } from '@/lib/applications'
import { STAGES_BY_TYPE, changeStage } from '@/lib/stage-transition'
import { SectionTitle } from '@/components/detail/DetailParts'
import { useAiAccess, whenAllowed } from '@/lib/ai/access'

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Please try again')

// Stage picker and the AI chat button, shown under every application's details (edit and delete live in the top bar)
const ApplicationActions = ({ application }: { application: Application }) => {
  const { updateApplication } = useApplications()
  const { research } = useAiAccess()
  // The listener in ApplicationsProvider redraws the screen straight from the local cache, even offline.
  // changeStage also stamps the stage's date (e.g. sent → follow-up reminder) and the timeline
  const moveTo = (stage: ApplicationStage) => {
    if (stage === application.stage) return
    try {
      updateApplication(application.id, changeStage(application, stage))
    } catch (error) {
      Alert.alert('Update failed', errorMessage(error))
    }
  }

  return (
    <View>
      <SectionTitle>Stages</SectionTitle>
      {/* One row that scrolls sideways, all the way to the screen's edges */}
      <ScrollView
        horizontal
        className="-mx-5"
        contentContainerClassName="gap-[7px] px-5"
        showsHorizontalScrollIndicator={false}
        accessibilityRole="radiogroup"
      >
        {STAGES_BY_TYPE[application.type].map((stage) => {
          const isCurrent = application.stage === stage
          return (
            <Pressable
              key={stage}
              className={clsx('filter-chip', isCurrent && 'filter-chip-active')}
              onPress={() => moveTo(stage)}
              hitSlop={{ top: 6, bottom: 6 }}
              accessibilityRole="radio"
              accessibilityState={{ selected: isCurrent }}
            >
              <Text className={clsx('filter-chip-text', isCurrent && 'filter-chip-text-active')}>{STAGE_META[stage].label}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
      {/* The research chat, starting from this application. Needs the user's own AI key: without
          one the button looks disabled and a tap explains where to add it */}
      <Pressable
        className={clsx('circular-card mt-6', !research.allowed && 'opacity-50')}
        onPress={whenAllowed(research, () => router.push({ pathname: '/ask', params: { applicationId: application.id } }))}
        accessibilityRole="button"
        accessibilityState={{ disabled: !research.allowed }}
      >
        <Ionicons name="sparkles-outline" size={18} color={colors.pineStrong} />
        <Text className="circular-title flex-1">Ask about this application</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.ink} />
      </Pressable>
    </View>
  )
}

export default ApplicationActions
