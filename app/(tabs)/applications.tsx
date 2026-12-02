import { useState } from 'react'
import { Image, Pressable, ScrollView, SectionList, Text, TextInput, View } from 'react-native'
import {styled} from 'nativewind';
import { SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import { useRouter } from 'expo-router'
import clsx from 'clsx'
import dayjs from 'dayjs'
import { useApplications } from '@/lib/applications-store'
import { icons } from '@/constants/icons'
import { colors, spacing } from '@/constants/theme'
import {
  APPLICATION_FILTERS,
  groupApplications,
  matchesSearch,
  sortApplications,
  type ApplicationFilter,
} from '@/lib/applications'
import ApplicationCard from '@/components/ApplicationCard'

const SafeAreaView = styled(RNSafeAreaView);

const Applications = () => {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ApplicationFilter>('all')
  const router = useRouter()
  const { applications } = useApplications()

  const now = dayjs()
  const countFor = (key: ApplicationFilter) => {
    const searchapplications = query === '' ? applications : applications.filter((a) => (matchesSearch(a, query)))
    return key === 'all' ?  searchapplications.length  :  searchapplications.filter((a) => a.type === key).length
  }
  const searachedApplications = sortApplications(
    applications.filter((a) => (filter === 'all' || a.type === filter) && matchesSearch(a, query)),
    now,
  )

  // What to say when the list is empty, based on the search text and the selected filter:
  //   all,  no search  → No applications here yet
  //   all,  search     → Nothing matches "google"
  //   Jobs, no search  → No applications in Jobs
  //   Jobs, search     → Nothing matches "google" in Jobs
  const getEmptyMessage = () => {
    const search = query.trim()
    const filterLabel = APPLICATION_FILTERS.find((option) => option.key === filter)?.label

    if (filter === 'all') {
      if (search) return `Nothing matches "${search}"`
      return 'No applications here yet'
    }

    if (search) return `Nothing matches "${search}" in ${filterLabel}`
    return `No applications in ${filterLabel}`
  }

  const emptyMessage = getEmptyMessage()

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Text className="page-title">Applications</Text>
      {/* Search Box */}
      <View className="search-box">
        <Image source={icons.search} className="size-[18px]" tintColor={colors.inkMuted} />
        <TextInput
          className="search-input"
          value={query}
          onChangeText={setQuery}
          placeholder="Search applications"
          placeholderTextColor={colors.inkSubtle}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search applications"
        />
      </View>
      {/* Filter buttons; they scroll sideways when they don't all fit */}
      <ScrollView
        horizontal
        className="filter-row"
        contentContainerClassName="gap-[7px] px-5"
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        accessibilityRole="tablist"
      >
        {APPLICATION_FILTERS.map((option) => {
          const isActive = filter === option.key
          return (
            <Pressable
              key={option.key}
              className={clsx('filter-chip', isActive && 'filter-chip-active')}
              onPress={() => setFilter(option.key)}
              hitSlop={{ top: 6, bottom: 6 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <Text className={clsx('filter-chip-text', isActive && 'filter-chip-text-active')}>
                {option.label}{' '}
                <Text className={isActive ? 'filter-chip-count-active' : 'filter-chip-count'}>{countFor(option.key)}</Text>
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
      {/* Application List */}
      <SectionList
        sections={groupApplications(searachedApplications, now)}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/application/[id]', params: { id: item.id } })}
            accessibilityRole="button"
          >
            <ApplicationCard application={item} now={now} />
          </Pressable>
        )}
        renderSectionHeader={({ section }) => (
          <View className="app-group">
            <Text className="app-group-text">{section.title}</Text>
            <Text className="app-group-text">{section.data.length}</Text>
          </View>
        )}
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={() => <View className="h-[10px]" />}
        ListEmptyComponent={<Text className="home-empty-state">{emptyMessage}</Text>}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // NativeWind has no className for SectionList
        contentContainerStyle={{ paddingHorizontal: spacing[5], paddingBottom: spacing[30] }}
      />
    </SafeAreaView>
  )
}

export default Applications
