import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, View } from 'react-native'
import {styled} from 'nativewind';
import { SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import { useRouter } from 'expo-router'
import clsx from 'clsx'
import dayjs from 'dayjs'
import { useApplications } from '@/lib/applications-store'
import { icons } from '@/constants/icons'
import { colors } from '@/constants/theme'
import { TYPE_META, formatDaysAway, getCalendarEvents, getMonthGrid, groupEventsByDay, type CalendarEvent } from '@/lib/applications'

const SafeAreaView = styled(RNSafeAreaView);

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const LEGEND: { type: ApplicationType; label: string }[] = [
  { type: 'job', label: 'Job' },
  { type: 'university', label: 'University' },
  { type: 'professor', label: 'Professor' },
]

const Calendar = () => {
  const router = useRouter()
  const { applications } = useApplications()
  const today = dayjs()
  const [month, setMonth] = useState(today.startOf('month'))
  const [selected, setSelected] = useState(today)

  const eventsByDay = groupEventsByDay(getCalendarEvents(applications))
  const agenda = eventsByDay[selected.format('YYYY-MM-DD')] ?? []
  const isSelectedToday = selected.isSame(today, 'day')

  // Deadlines and follow-ups are only on the calendar until you've done them, so a passed one was missed
  const isMissed = (event: CalendarEvent) =>
    (event.kind === 'deadline' || event.kind === 'follow_up') && !dayjs(event.date).isAfter(today)

  const changeMonth = (step: number) => setMonth((current) => current.add(step, 'month'))

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="px-5 pt-[18px] pb-30" showsVerticalScrollIndicator={false}>
        <View className="cal-header">
          {/* Shrinks to stay on one line on small phones */}
          <Text className="cal-month" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {month.format('MMMM YYYY')}
          </Text>
          <View className="cal-nav">
            <Pressable className="home-icon-button" onPress={() => changeMonth(-1)} accessibilityRole="button" accessibilityLabel="Previous month">
              <Image source={icons.back} className="size-[18px]" tintColor={colors.ink} />
            </Pressable>
            <Pressable className="home-icon-button" onPress={() => changeMonth(1)} accessibilityRole="button" accessibilityLabel="Next month">
              <Image source={icons.back} className="size-[18px]" tintColor={colors.ink} style={{ transform: [{ rotate: '180deg' }] }} />
            </Pressable>
          </View>
        </View>

        <View className="cal-card">
          <View className="cal-weekdays">
            {WEEKDAYS.map((day) => (
              <Text key={day} className="cal-weekday">{day}</Text>
            ))}
          </View>
          <View className="cal-grid">
            {getMonthGrid(month).map((day, index) => {
              if (!day) return <View key={`blank-${index}`} className="cal-cell" />

              const isSelected = day.isSame(selected, 'day')
              const isToday = day.isSame(today, 'day')
              const events = eventsByDay[day.format('YYYY-MM-DD')] ?? []
              // One dot per type on this day, so three jobs don't hide a university deadline
              const dotTypes = [...new Set(events.map((event) => event.type))]
              return (
                <View key={day.date()} className="cal-cell">
                  <Pressable
                    className={clsx('cal-day', isSelected ? 'cal-day-selected' : isToday && 'cal-day-today')}
                    onPress={() => setSelected(day)}
                    accessibilityRole="button"
                    accessibilityLabel={`${day.format('MMMM D')}${events.length ? `, ${events.length} ${events.length === 1 ? 'event' : 'events'}` : ''}`}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text className={clsx('cal-day-text', (isSelected || isToday) && 'cal-day-text-strong', isSelected && 'cal-day-text-selected')}>
                      {day.date()}
                    </Text>
                    <View className="cal-dots">
                      {/* The light type colors on the selected day; the strong ones are hard to see on its dark box */}
                      {dotTypes.map((type) => (
                        <View
                          key={type}
                          className={clsx('cal-dot', isSelected && TYPE_META[type].chipClass)}
                          style={isSelected ? undefined : { backgroundColor: TYPE_META[type].color }}
                        />
                      ))}
                    </View>
                  </Pressable>
                </View>
              )
            })}
          </View>
        </View>

        <View className="cal-legend">
          {LEGEND.map((item) => (
            <View key={item.type} className="cal-legend-item">
              <View className="cal-legend-dot" style={{ backgroundColor: TYPE_META[item.type].color }} />
              <Text className="cal-legend-text">{item.label}</Text>
            </View>
          ))}
        </View>

        <View className="list-head">
          <Text className="list-title">
            {selected.format('dddd, D MMM')}{isSelectedToday ? ' · Today' : ''}
          </Text>
          {agenda.length > 0 && (
            <Text className="list-action-text">{agenda.length} {agenda.length === 1 ? 'item' : 'items'}</Text>
          )}
        </View>
        {agenda.length > 0 ? (
          <View className="coming-card">
            {agenda.map((event, index) => (
              <Pressable
                key={event.id}
                className={clsx('coming-row', index > 0 && 'coming-row-divider')}
                onPress={() => router.push({ pathname: '/application/[id]', params: { id: event.applicationId } })}
                accessibilityRole="button"
              >
                <View className="coming-bar" style={{ backgroundColor: TYPE_META[event.type].color }} />
                <View className="coming-copy">
                  <Text className="coming-title" numberOfLines={1}>{event.title}</Text>
                  <Text className="coming-meta" numberOfLines={1}>{event.meta}</Text>
                </View>
                <View className="coming-when">
                  <Text className={clsx('coming-day', isMissed(event) && 'coming-missed')}>{dayjs(event.date).format('h:mm A')}</Text>
                  <Text className={clsx('coming-time', isMissed(event) && 'coming-missed')}>{formatDaysAway(event.date, today)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text className="home-empty-state">Nothing due. Tap a day with a dot.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

export default Calendar
