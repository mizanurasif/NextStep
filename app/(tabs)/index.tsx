import "@/global.css"
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {styled} from 'nativewind';
import { SafeAreaView as RNSafeAreaView} from "react-native-safe-area-context";
import dayjs, { type Dayjs } from "dayjs";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import clsx from "clsx";
import { useAiAccess, whenAllowed } from "@/lib/ai/access";
import { useAuth } from "@/lib/auth-context";
import { useApplications } from "@/lib/applications-store";
import { useNotificationLog } from "@/lib/notification-log";
import { colors } from "@/constants/theme";
import { TYPE_META, getCalendarEvents, getGreeting, getNeedsAttention, getWeekDays, groupEventsByDay } from "@/lib/applications";
import ListHeading from "@/components/ListHeading";
import ComingUpRow from "@/components/ComingUpRow";
import NeedsAttentionCard from "@/components/NeedsAttentionCard";

const SafeAreaView = styled(RNSafeAreaView);

// How many items "Coming up" shows before "See all"
const PREVIEW_COUNT = 3;

// The key groupEventsByDay uses
const dayKey = (day: Dayjs) => day.format("YYYY-MM-DD");

export default function App() {
  const { name } = useAuth();
  const { applications, loading, error } = useApplications();
  const { research } = useAiAccess();
  const { hasUnseen } = useNotificationLog();
  const now = dayjs();
  const needsAttention = getNeedsAttention(applications, now);
  // The list is also empty while loading or after an error, which doesn't mean there are none
  const hasNoApplications = !loading && !error && applications.length === 0;
  const router = useRouter();
  const openApplication = (id: string) => router.push({ pathname: "/application/[id]", params: { id } });

  // The tapped day ("2026-12-03"), or null for the whole week
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const week = getWeekDays(now);
  const eventsByDay = groupEventsByDay(getCalendarEvents(applications));
  const eventsOn = (day: Dayjs) => eventsByDay[dayKey(day)] ?? [];
  const selectedDay = week.find((day) => dayKey(day) === selectedKey);
  // A tapped day shows everything on it; the week shows only what's still ahead
  const comingUp = selectedDay
    ? eventsOn(selectedDay)
    : week.flatMap(eventsOn).filter((event) => dayjs(event.date).isAfter(now));
  const visibleEvents = showAll ? comingUp : comingUp.slice(0, PREVIEW_COUNT);

  // Tapping the selected day again goes back to the whole week
  const selectDay = (day: Dayjs) => {
    setSelectedKey(selectedDay?.isSame(day, "day") ? null : dayKey(day));
    setShowAll(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      {/* stickyHeaderIndices keeps child number 2 (counting from 0: greeting, card slot, home-sticky) at the
          top while the list scrolls under it. Update it if a section is added or removed above */}
      <ScrollView contentContainerClassName="px-5 pt-[14px] pb-30" showsVerticalScrollIndicator={false} stickyHeaderIndices={[2]}>
        <View className="home-header">
          <View className="flex-1">
            <Text className="home-date">{now.format("ddd, D MMM")}</Text>
            {/* Shrinks to stay on one line when the greeting or name is long */}
            <Text className="home-greeting" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {getGreeting(now)} {name.split(" ")[0]}
            </Text>
          </View>
          <View className="home-actions">
            {/* Ask NextStep needs the user's own AI key; without one it's dimmed and a tap says why */}
            <Pressable
              className={clsx("home-icon-button", !research.allowed && "opacity-50")}
              onPress={whenAllowed(research, () => router.push("/ask"))}
              accessibilityRole="button"
              accessibilityLabel="Ask NextStep"
              accessibilityState={{ disabled: !research.allowed }}
            >
              <Ionicons name="sparkles-outline" size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              className="home-icon-button"
              onPress={() => router.push("/notifications")}
              accessibilityRole="button"
              accessibilityLabel={hasUnseen ? "Notifications, new ones" : "Notifications"}
            >
              <Ionicons name="notifications-outline" size={18} color={colors.ink} />
              {hasUnseen && <View className="home-bell-dot" />}
            </Pressable>
          </View>
        </View>

        {/* Always here, even when empty, so home-sticky stays child number 2 */}
        <View>
          {needsAttention.length > 0 && <NeedsAttentionCard items={needsAttention} now={now} onOpen={openApplication} />}
          {hasNoApplications && (
            <View className="attention-card">
              <Text className="welcome-title">Add your first application</Text>
              <Text className="welcome-text">Save a job, university or professor, and its dates show up here.</Text>
              <Pressable className="welcome-button" onPress={() => router.push("/application/new")} accessibilityRole="button">
                <Text className="welcome-button-text">Add application</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View className="home-sticky">
          <ListHeading title="This week" action="Calendar" onPress={() => router.navigate("/calendar")} />
          <View className="week-row">
            {week.map((day) => {
              const isSelected = !!selectedDay?.isSame(day, "day");
              const isToday = day.isSame(now, "day");
              const events = eventsOn(day);
              // One dot per type on this day, as on the calendar
              const dotTypes = [...new Set(events.map((event) => event.type))];
              return (
                <Pressable
                  key={dayKey(day)}
                  className={clsx("week-day", isSelected ? "week-day-selected" : isToday && "week-day-today")}
                  onPress={() => selectDay(day)}
                  accessibilityRole="button"
                  accessibilityLabel={`${day.format("dddd, MMMM D")}${events.length ? `, ${events.length} ${events.length === 1 ? "event" : "events"}` : ""}`}
                  accessibilityState={{ selected: isSelected }}
                >
                  <Text className={clsx("week-day-name", isSelected && "week-day-text-selected")}>{day.format("ddd")}</Text>
                  <Text className={clsx("week-day-number", isSelected && "week-day-text-selected")}>{day.date()}</Text>
                  <View className="week-dots">
                    {dotTypes.map((type) => (
                      <View key={type} className="week-dot" style={{ backgroundColor: TYPE_META[type].color }} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <ListHeading
            title="Coming up"
            action={comingUp.length > PREVIEW_COUNT ? (showAll ? "Show less" : `See all ${comingUp.length}`) : undefined}
            onPress={() => setShowAll(!showAll)}
          />
        </View>

        {visibleEvents.length > 0 ? (
          <View className="coming-card">
            {visibleEvents.map((event, index) => (
              <Pressable
                key={event.id}
                className={clsx("coming-row", index > 0 && "coming-row-divider")}
                onPress={() => openApplication(event.applicationId)}
                accessibilityRole="button"
              >
                <ComingUpRow event={event} now={now} />
              </Pressable>
            ))}
          </View>
        ) : (
          <Text className="home-empty-state">{selectedDay ? "Nothing on this day" : "Nothing else this week"}</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
