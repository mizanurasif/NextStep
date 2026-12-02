import { View, Text, Pressable } from 'react-native'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import clsx from 'clsx'
import dayjs, { type Dayjs } from 'dayjs'
import { useApplications } from '@/lib/applications-store'
import { getLinkedProfessors } from '@/lib/applications'
import { formatCurrency } from '@/lib/utils'
import ApplicationCard from '@/components/ApplicationCard'
import { DetailTopBar, InfoRows, KeyDateCard, Notes, Reminders, SectionTitle, Timeline } from '@/components/detail/DetailParts'

const FULL_DATE = 'ddd, D MMM · h:mm A'

const formatFee = (fee?: Money) => {
  if (!fee) return null
  return fee.amount === 0 ? 'No fee' : formatCurrency(fee.amount, fee.currency)
}

const UniversityDetail = ({ university, now }: { university: UniversityApplication; now: Dayjs }) => {
  const router = useRouter()
  const { applications } = useApplications()
  const link = university.link
  const professors = getLinkedProfessors(applications, university.id)
  const readyCount = university.documents.filter((d) => d.done).length
  const subtitle = [university.organization, university.country, university.intake].filter(Boolean).join(' · ')

  return (
    <View>
      <DetailTopBar type="university" application={university} />
      <Text className="detail-title">{university.title}</Text>
      <Text className="detail-subtitle">{subtitle}</Text>

      <KeyDateCard
        application={university}
        now={now}
        action={link ? { label: 'Open program page', onPress: () => WebBrowser.openBrowserAsync(link) } : null}
      />

      <InfoRows
        rows={[
          { label: 'Deadline', value: university.deadline && dayjs(university.deadline).format(FULL_DATE) },
          { label: 'Intake', value: university.intake },
          { label: 'Country', value: university.country },
          { label: 'Application fee', value: formatFee(university.applicationFee) },
        ]}
      />

      {university.documents.length > 0 && (
        <>
          <SectionTitle>
            Documents · {readyCount} of {university.documents.length} ready
          </SectionTitle>
          <View className="info-card">
            {university.documents.map((doc, index) => (
              <View
                key={doc.name}
                className={clsx('doc-row', index < university.documents.length - 1 && 'info-row-divider')}
                accessibilityLabel={`${doc.name}, ${doc.done ? 'ready' : 'not ready'}`}
              >
                <View className={clsx('doc-check', doc.done && 'doc-check-done')}>
                  {doc.done && <Text className="doc-check-mark">✓</Text>}
                </View>
                <Text className={clsx('doc-name', doc.done && 'doc-name-done')}>{doc.name}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      {professors.length > 0 && (
        <>
          <SectionTitle>Professors you contacted</SectionTitle>
          <View className="gap-2.5">
            {professors.map((professor) => (
              <Pressable
                key={professor.id}
                onPress={() => router.push({ pathname: '/application/[id]', params: { id: professor.id } })}
                accessibilityRole="button"
              >
                <ApplicationCard application={professor} now={now} />
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Timeline application={university} />
      <Reminders application={university} />
      <Notes notes={university.notes} />
    </View>
  )
}

export default UniversityDetail
