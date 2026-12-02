import { View, Text, TouchableOpacity } from 'react-native'
import React from 'react'

const ListHeading = ({title, action, onPress}: ListHeadingProps) => {
  return (
    <View className='list-head'>
      <Text className='list-title'>{title}</Text>
      {action && (
        <TouchableOpacity onPress={onPress} hitSlop={12} accessibilityRole='button'>
          <Text className='list-action-text'>{action}</Text>
        </TouchableOpacity>
      )}
    </View>
  )
}

export default ListHeading