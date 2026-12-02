import { View, Text } from 'react-native'
import clsx from 'clsx'
import dayjs, { type Dayjs } from 'dayjs'
import { TYPE_META, formatTimeDistance, type CalendarEvent } from '@/lib/applications'

// One dated item on Home. The bar's color says which type it is, as on the calendar
const ComingUpRow = ({ event, now }: { event: CalendarEvent; now: Dayjs }) => {
  const date = dayjs(event.date)
  // A deadline still ahead counts down ("2 days"); everything else shows its time
  const isUpcomingDeadline = event.kind === 'deadline' && date.isAfter(now)

  return (
    <>
      <View className="coming-bar" style={{ backgroundColor: TYPE_META[event.type].color }} />
      <View className="coming-copy">
        <Text className="coming-title" numberOfLines={1}>{event.title}</Text>
        <Text className="coming-meta" numberOfLines={1}>{event.meta}</Text>
      </View>
      <View className="coming-when">
        <Text className={clsx('coming-day', isUpcomingDeadline && 'coming-day-urgent')}>{date.format('ddd')}</Text>
        <Text className="coming-time">
          {isUpcomingDeadline ? formatTimeDistance(event.date, now) : date.format('h:mm A')}
        </Text>
      </View>
    </>
  )
}

export default ComingUpRow
