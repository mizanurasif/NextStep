import { View, Text, Pressable, Platform } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import clsx from 'clsx'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import dayjs from 'dayjs'
import { colors } from '@/constants/theme'

type Props = {
  // null shows "Pick a date"
  value: Date | null
  onChange: (date: Date) => void
  label: string
  withTime?: boolean
  hasError?: boolean
}

// The time a date gets when it's first picked
const endOfDay = () => dayjs().hour(23).minute(59).second(0).millisecond(0)

// iOS shows the native compact picker inline; Android opens the system date and time dialogs
const DateTimeField = ({ value, onChange, label, withTime = true, hasError }: Props) => {
  const fieldClass = clsx('date-field', hasError && 'form-input-error')

  if (Platform.OS === 'ios') {
    // The inline picker can't be empty, so the first tap starts it at today
    if (!value) {
      return (
        <Pressable className={fieldClass} onPress={() => onChange(endOfDay().toDate())} accessibilityRole="button" accessibilityLabel={label}>
          <Text className="date-field-text date-field-empty">Pick a date</Text>
        </Pressable>
      )
    }
    return (
      <View className="date-field-ios">
        <DateTimePicker
          value={value}
          mode={withTime ? 'datetime' : 'date'}
          display="compact"
          accentColor={colors.ink}
          themeVariant="light"
          onChange={(_, date) => date && onChange(date)}
          accessibilityLabel={label}
        />
      </View>
    )
  }

  const openDate = () =>
    DateTimePickerAndroid.open({
      value: value ?? new Date(),
      mode: 'date',
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return
        // Keep the chosen time when only the day changes
        onChange((value ? dayjs(value) : endOfDay()).year(date.getFullYear()).month(date.getMonth()).date(date.getDate()).toDate())
      },
    })

  const openTime = () =>
    DateTimePickerAndroid.open({
      value: value ?? new Date(),
      mode: 'time',
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return
        onChange(dayjs(value).hour(date.getHours()).minute(date.getMinutes()).toDate())
      },
    })

  return (
    <View className="flex-row gap-2.5">
      <Pressable className={clsx(fieldClass, 'flex-1')} onPress={openDate} accessibilityRole="button" accessibilityLabel={`${label} date`}>
        <Text className={clsx('date-field-text', !value && 'date-field-empty')} numberOfLines={1}>
          {value ? dayjs(value).format('ddd, D MMM YYYY') : 'Pick a date'}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.inkMuted} />
      </Pressable>
      {withTime && (
        // The date comes first, so without one this opens the date too
        <Pressable className={clsx(fieldClass, 'w-30')} onPress={value ? openTime : openDate} accessibilityRole="button" accessibilityLabel={`${label} time`}>
          <Text className={clsx('date-field-text', !value && 'date-field-empty')}>{value ? dayjs(value).format('h:mm A') : 'Time'}</Text>
        </Pressable>
      )}
    </View>
  )
}

export default DateTimeField
