import { useState } from 'react'
import { View, Text, Pressable } from 'react-native'
import clsx from 'clsx'
import type { Dayjs } from 'dayjs'
import { TYPE_META, formatTimeDistance, type AttentionItem } from '@/lib/applications'

// How many rows to show before "See all"
const PREVIEW_COUNT = 3

type Props = { items: AttentionItem[]; now: Dayjs; onOpen: (applicationId: string) => void }

// The green card on Home: everything already late, one row per application
const NeedsAttentionCard = ({ items, now, onOpen }: Props) => {
  const [showAll, setShowAll] = useState(false)
  const visibleItems = showAll ? items : items.slice(0, PREVIEW_COUNT)

  return (
    <View className="attention-card">
      <View className="attention-head">
        <Text className="attention-label">Needs attention</Text>
        {items.length > PREVIEW_COUNT && (
          <Pressable onPress={() => setShowAll(!showAll)} hitSlop={12} accessibilityRole="button">
            <Text className="attention-action">{showAll ? 'Show less' : `See all ${items.length}`}</Text>
          </Pressable>
        )}
      </View>
      {visibleItems.map((item) => (
        <Pressable key={item.applicationId} className="attention-row" onPress={() => onOpen(item.applicationId)} accessibilityRole="button">
          {/* The light type colors; the strong ones are hard to see on dark green */}
          <View className={clsx('attention-bar', TYPE_META[item.type].chipClass)} />
          <View className="attention-copy">
            <Text className="attention-title" numberOfLines={1}>{item.title}</Text>
            <Text className="attention-meta" numberOfLines={1}>{item.meta}</Text>
          </View>
          <Text className="attention-late">
            {item.lateSince ? `${formatTimeDistance(item.lateSince, now)} late` : 'Due now'}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

export default NeedsAttentionCard
