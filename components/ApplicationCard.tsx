import { View, Text, Image } from 'react-native'
import clsx from 'clsx'
import type { Dayjs } from 'dayjs'
import { colors } from '@/constants/theme'
import { STAGE_META, TYPE_META, getCardDate } from '@/lib/applications'
import { getStatus, type StepState } from '@/lib/status'

const ApplicationCard = ({ application, now }: { application: Application; now: Dayjs }) => {
  const type = TYPE_META[application.type]
  const date = getCardDate(application, now)

  // Steps reached are in the type's color, a rejection is red, and the rest stay gray
  const stepColor = (state: StepState) => {
    if (state === 'todo') return undefined
    return state === 'failed' ? colors.destructive : type.color
  }

  return (
    <View className="app-card">
      <View className={clsx('app-card-icon', type.chipClass)}>
        <Image source={type.icon} className="size-5" tintColor={colors.primary} />
      </View>
      <View className="app-card-body">
        <Text className="app-card-title" numberOfLines={1}>{application.title}</Text>
        <Text className="app-card-org" numberOfLines={1}>{application.organization}</Text>
        <View className="app-card-steps">
          {getStatus(application, now).steps.map((step) => (
            <View key={step.label} className="app-card-step" style={{ backgroundColor: stepColor(step.state) }} />
          ))}
        </View>
      </View>
      <View className="app-card-side">
        <Text className="app-card-stage">{STAGE_META[application.stage].label}</Text>
        {date && <Text className={clsx('app-card-date', date.missed && 'app-card-date-missed')}>{date.label}</Text>}
      </View>
    </View>
  )
}

export default ApplicationCard
