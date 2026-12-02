import { tabs } from '@/constants/data'
import { icons } from '@/constants/icons'
import { Redirect, router, Tabs } from 'expo-router'
import { useAuth } from '@/lib/auth-context'
import { Image, Pressable, Text } from 'react-native'

import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, components } from '@/constants/theme'

const tabBar = components.tabBar;

const TabIcon = ({focused, icon}: TabIconProps) => (
  <Image
    source={icon} resizeMode='contain' className='tabs-glyph'
    tintColor={focused ? colors.ink : colors.inkSubtle} />
)

// The dark + button in the middle of the bar. It opens a screen outside the tabs
const AddButton = () => (
  <Pressable className='tabs-add' onPress={() => router.push('/application/new')}
             accessibilityRole='button' accessibilityLabel='Add application'>
    <Image source={icons.tabAdd} resizeMode='contain' className='tabs-glyph' tintColor={colors.onInk} />
  </Pressable>
)

const renderTab = (tab: AppTab) => (
  <Tabs.Screen  key={tab.name}
                name={tab.name}
                options={{
                  title: tab.title,
                  tabBarIcon: ({focused}) => (
                      <TabIcon focused={focused} icon={tab.icon} />
                  ),
                  // The bar has a fixed height, so the label doesn't grow with the phone's font size
                  tabBarLabel: ({focused}) => (
                      <Text className={focused ? 'tabs-label-active' : 'tabs-label'}
                            numberOfLines={1} allowFontScaling={false}>{tab.title}</Text>
                  )
                }} />
)

const TabLayout = () => {
  const insets = useSafeAreaInsets();
  const { user, initializing } = useAuth();

  if (initializing) return null;
  if (!user) return <Redirect href="/sign-in" />;

  return (
    <Tabs screenOptions = {{headerShown: false,
                            tabBarLabelPosition: 'below-icon',
                            tabBarStyle: {
                              position: 'absolute',
                              bottom: Math.max(insets.bottom,tabBar.horizontalInset),
                              height: tabBar.height,
                              marginHorizontal: tabBar.horizontalInset,
                              paddingHorizontal: tabBar.paddingHorizontal,
                              // `bottom` already clears the phone's navigation area
                              paddingBottom: 0,
                              borderRadius: tabBar.radius,
                              backgroundColor: 'white',
                              borderWidth: 1,
                              borderTopWidth: 1,
                              borderColor: colors.hairline,
                              elevation:0
                            },
                            tabBarItemStyle: {
                                paddingVertical: tabBar.itemPaddingVertical
                            },
                            tabBarIconStyle: {
                              width: tabBar.iconFrame,
                              height: tabBar.iconSize,
                            },
    }}>
        {tabs.slice(0, 2).map(renderTab)}
        <Tabs.Screen  name="add"
                      options={{
                        tabBarButton: () => <AddButton />,
                        tabBarItemStyle: { flex: 0, width: tabBar.addSize, justifyContent: 'center' }
                      }} />
        {tabs.slice(2).map(renderTab)}
    </Tabs>
  )
}

export default TabLayout
